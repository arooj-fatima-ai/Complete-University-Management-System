import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();
router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim().slice(0, 100);
    if (q.length < 2) return res.json({ data: [] });
    const role = req.authUser!.role;
    const admin = ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'].includes(role);
    const departmentId = req.authUser!.departmentId;
    const facultyId = req.authUser!.facultyId;
    const facultyCourseScope = { OR: [{ assignments: { some: { facultyId } } }, { allocations: { some: { facultyId } } }] };
    const studentScope: Record<string, unknown> = admin ? {} : role === 'DEPARTMENT_HEAD' ? { departmentId } : { registrations: { some: { course: facultyCourseScope } } };
    const hits: Array<{ type: string; label: string; detail: string; to: string }> = [];
    const [courses, departments, programs, students, faculty, applications, examinations, results] = await Promise.all([
      prisma.course.findMany({ where: { OR: [{ title: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }], ...(!admin && role === 'DEPARTMENT_HEAD' ? { departmentId } : {}), ...(!admin && role === 'FACULTY' ? facultyCourseScope : {}) }, select: { id: true, title: true, code: true }, take: 5 }),
      (admin || ['DEPARTMENT_HEAD','FACULTY','STUDENT','APPLICANT'].includes(role)) ? prisma.department.findMany({ where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] }, select: { id: true, name: true, code: true }, take: 4 }) : [],
      (admin || ['DEPARTMENT_HEAD','FACULTY','STUDENT','APPLICANT'].includes(role)) ? prisma.program.findMany({ where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }] }, select: { id: true, name: true, code: true }, take: 4 }) : [],
      (admin || role === 'DEPARTMENT_HEAD' || role === 'FACULTY') ? prisma.student.findMany({ where: { OR: [{ studentNo: { contains: q, mode: 'insensitive' } }, { registrationNo: { contains: q, mode: 'insensitive' } }, { user: { fullName: { contains: q, mode: 'insensitive' } } }], ...studentScope }, select: { id: true, studentNo: true, registrationNo: true, user: { select: { fullName: true } } }, take: 5 }) : [],
      (admin || role === 'DEPARTMENT_HEAD') ? prisma.faculty.findMany({ where: { OR: [{ employeeNo: { contains: q, mode: 'insensitive' } }, { user: { fullName: { contains: q, mode: 'insensitive' } } }], ...(admin ? {} : { departments: { some: { departmentId } } }) }, select: { id: true, employeeNo: true, user: { select: { fullName: true } } }, take: 5 }) : [],
      (admin || role === 'ADMISSION_OFFICER') ? prisma.admissionApplication.findMany({ where: { OR: [{ applicationNo: { contains: q, mode: 'insensitive' } }, { applicant: { user: { fullName: { contains: q, mode: 'insensitive' } } } }] }, select: { id: true, applicationNo: true }, take: 5 }) : []
      ,
      (admin || role === 'DEPARTMENT_HEAD' || role === 'FACULTY' || role === 'STUDENT') ? prisma.examination.findMany({ where: { OR: [{ title: { contains: q, mode: 'insensitive' } }, { type: { contains: q, mode: 'insensitive' } }], ...(role === 'DEPARTMENT_HEAD' ? { course: { departmentId } } : role === 'FACULTY' ? { course: { allocations: { some: { facultyId } } } } : role === 'STUDENT' ? { course: { registrations: { some: { studentId: req.authUser!.studentId } } } } : {}) }, select: { id: true, title: true, type: true, course: { select: { code: true, title: true } } }, take: 5 }) : [],
      (admin || role === 'DEPARTMENT_HEAD' || role === 'STUDENT') ? prisma.result.findMany({ where: { OR: [{ student: { user: { fullName: { contains: q, mode: 'insensitive' } } } }, { student: { registrationNo: { contains: q, mode: 'insensitive' } } }], ...(role === 'DEPARTMENT_HEAD' ? { student: { departmentId } } : role === 'STUDENT' ? { studentId: req.authUser!.studentId } : {}) }, select: { id: true, semester: { select: { name: true, session: { select: { title: true } } } }, student: { select: { user: { select: { fullName: true } }, registrationNo: true } }, gpa: true, cgpa: true }, take: 5 }) : []
    ]);
    courses.forEach(x => hits.push({ type: 'Course', label: `${x.code} · ${x.title}`, detail: 'Course', to: '/portal/courses' }));
    departments.forEach(x => hits.push({ type: 'Department', label: x.name, detail: x.code, to: '/portal/departments' }));
    programs.forEach(x => hits.push({ type: 'Programme', label: x.name, detail: x.code, to: '/portal/programs' }));
    students.forEach(x => hits.push({ type: 'Student', label: x.user.fullName, detail: x.registrationNo || x.studentNo, to: '/portal/students' }));
    faculty.forEach(x => hits.push({ type: 'Faculty', label: x.user.fullName, detail: x.employeeNo, to: '/portal/faculty' }));
    applications.forEach(x => hits.push({ type: 'Application', label: x.applicationNo, detail: 'Admission application', to: '/portal/admissions' }));
    examinations.forEach(x => hits.push({ type: 'Examination', label: x.title, detail: `${x.course.code} · ${x.course.title}`, to: '/portal/examinations' }));
    results.forEach(x => hits.push({ type: 'Academic record', label: x.student.user.fullName, detail: `${x.student.registrationNo} · ${x.semester.name} ${x.semester.session.title}`, to: role === 'STUDENT' ? '/portal/my-results' : '/portal/results' }));
    return res.json({ data: hits.slice(0, 20) });
  } catch (error) { next(error); }
});

router.get('/summary', async (req, res, next) => {
  try {
    const role = req.authUser!.role;
    if (role === 'STUDENT' && req.authUser!.studentId) {
      const studentId = req.authUser!.studentId;
      const [student, registrations, results, challans, announcements] = await Promise.all([
        prisma.student.findUnique({ where: { id: studentId }, include: { program: true, department: true } }),
        prisma.courseRegistration.count({ where: { studentId } }),
        prisma.result.findMany({ where: { studentId, isPublished: true }, orderBy: { semester: { number: 'desc' } }, take: 1 }),
        prisma.feeChallan.findMany({ where: { studentId }, orderBy: { issuedAt: 'desc' }, take: 5 }),
        prisma.announcement.findMany({ where: { isPublished: true, audience: { in: ['ALL', 'STUDENT'] } }, orderBy: { publishedAt: 'desc' }, take: 4 })
      ]);
      return res.json({ student, metrics: { courses: registrations, gpa: results[0]?.gpa ?? null, cgpa: results[0]?.cgpa ?? null, outstanding: challans.filter(item => item.status !== 'PAID').length }, challans, announcements });
    }
    if (role === 'APPLICANT' && req.authUser!.applicantId) {
      const applications = await prisma.admissionApplication.findMany({ where: { applicantId: req.authUser!.applicantId }, include: { program: true, academicSession: true }, orderBy: { createdAt: 'desc' } });
      return res.json({ applications, metrics: { applications: applications.length } });
    }
    if (['FACULTY', 'DEPARTMENT_HEAD'].includes(role) && req.authUser!.facultyId) {
      const courseWhere = role === 'DEPARTMENT_HEAD'
        ? { departmentId: req.authUser!.departmentId ?? '__none__' }
        : { OR: [{ assignments: { some: { facultyId: req.authUser!.facultyId } } }, { allocations: { some: { facultyId: req.authUser!.facultyId } } }] };
      const courses = await prisma.course.findMany({
        where: courseWhere,
        include: {
          department: { select: { name: true } },
          registrations: { include: { student: { include: { user: { select: { fullName: true } } } }, semester: { select: { name: true } } } },
          assignments: { include: { faculty: { include: { user: { select: { fullName: true } } } } } },
          examinations: { orderBy: { startsAt: 'asc' }, take: 3 }
        },
        orderBy: { code: 'asc' }
      });
      const studentIds = new Set(courses.flatMap(course => course.registrations.map(registration => registration.studentId)));
      const departmentFaculty = role === 'DEPARTMENT_HEAD' && req.authUser!.departmentId
        ? await prisma.faculty.count({ where: { departmentId: req.authUser!.departmentId } })
        : 1;
      const attendanceWhere = role === 'DEPARTMENT_HEAD'
        ? { registration: { course: { departmentId: req.authUser!.departmentId ?? '__none__' } } }
        : { registration: { course: { OR: [{ assignments: { some: { facultyId: req.authUser!.facultyId } } }, { allocations: { some: { facultyId: req.authUser!.facultyId } } }] } } };
      const attendanceRecords = await prisma.attendance.count({ where: attendanceWhere });
      return res.json({ courses, metrics: { courses: courses.length, students: studentIds.size, faculty: departmentFaculty, attendanceRecords } });
    }
    if (role === 'ACCOUNTANT') {
      const [challans, payments] = await Promise.all([
        prisma.feeChallan.findMany({ include: { payments: true } }),
        prisma.payment.aggregate({ _sum: { amount: true }, _count: { id: true } })
      ]);
      const outstanding = challans.reduce((sum, challan) => {
        const paid = challan.payments.reduce((total, payment) => total + Number(payment.amount), 0);
        return sum + Math.max(0, Number(challan.amount) - paid);
      }, 0);
      return res.json({ metrics: { challans: challans.length, unpaidChallans: challans.filter(item => item.status !== 'PAID').length, outstanding, collected: Number(payments._sum.amount ?? 0), payments: payments._count.id } });
    }
    if (role === 'ADMISSION_OFFICER') {
      const [applicants, applications, underReview, admitted, recentApplications] = await Promise.all([
        prisma.applicant.count(), prisma.admissionApplication.count(),
        prisma.admissionApplication.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'TEST_SCHEDULED', 'INTERVIEW_SCHEDULED'] } } }),
        prisma.admissionApplication.count({ where: { status: 'ADMITTED' } }),
        prisma.admissionApplication.findMany({ take: 6, orderBy: { createdAt: 'desc' }, include: { applicant: { include: { user: { select: { fullName: true } } } }, program: { select: { name: true } } } })
      ]);
      return res.json({ metrics: { applicants, applications, underReview, admitted }, recentApplications });
    }
    const [students, faculty, applicants, applications, departments, unpaidChallans, recentApplications] = await Promise.all([
      prisma.student.count(), prisma.faculty.count(), prisma.applicant.count(),
      prisma.admissionApplication.count(), prisma.department.count(),
      prisma.feeChallan.count({ where: { status: { not: 'PAID' } } }),
      prisma.admissionApplication.findMany({ take: 5, orderBy: { createdAt: 'desc' }, include: { applicant: { include: { user: { select: { fullName: true } } } }, program: { select: { name: true } } } })
    ]);
    const admissionStatus = await prisma.admissionApplication.groupBy({ by: ['status'], _count: { status: true } });
    const departmentCounts = await prisma.student.groupBy({ by: ['departmentId'], _count: { departmentId: true } });
    return res.json({ metrics: { students, faculty, applicants, applications, departments, unpaidChallans }, admissionStatus, departmentCounts, recentApplications });
  } catch (error) { next(error); }
});

router.get('/notifications', async (req, res, next) => {
  try {
    const data = await prisma.notification.findMany({ where: { userId: req.authUser!.id }, orderBy: { createdAt: 'desc' }, take: 100 });
    return res.json({ data });
  } catch (error) { next(error); }
});

router.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    const result = await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.authUser!.id }, data: { isRead: true } });
    if (!result.count) return res.status(404).json({ message: 'Notification not found.' });
    return res.json({ message: 'Notification marked as read.' });
  } catch (error) { next(error); }
});


router.get('/student-records', async (req, res, next) => {
  try {
    if (req.authUser!.role !== 'STUDENT' || !req.authUser!.studentId) return res.status(403).json({ message: 'Student portal access only.' });
    const studentId = req.authUser!.studentId;
    const [registrations, results, challans, complaints, documents] = await Promise.all([
      prisma.courseRegistration.findMany({ where: { studentId }, include: { course: true, semester: { include: { session: true } }, attendance: { orderBy: { date: 'desc' } } } }),
      prisma.result.findMany({ where: { studentId }, include: { semester: { include: { session: true } } }, orderBy: { semester: { number: 'desc' } } }),
      prisma.feeChallan.findMany({ where: { studentId }, include: { payments: true, feeStructure: true }, orderBy: { issuedAt: 'desc' } }),
      prisma.complaint.findMany({ where: { studentId }, orderBy: { createdAt: 'desc' } }),
      prisma.document.findMany({ where: { ownerUserId: req.authUser!.id }, orderBy: { createdAt: 'desc' } })
    ]);
    return res.json({ registrations, results, challans, complaints, documents });
  } catch (error) { next(error); }
});

router.get('/faculty-records', async (req, res, next) => {
  try {
    if (!['FACULTY', 'DEPARTMENT_HEAD'].includes(req.authUser!.role) || !req.authUser!.facultyId) return res.status(403).json({ message: 'Faculty portal access only.' });
    const faculty = await prisma.faculty.findUnique({
      where: { id: req.authUser!.facultyId },
      include: {
        departments: { include: { department: true } },
        allocations: { include: { course: true, semester: true, section: true } },
        assignments: {
          include: {
            course: {
              include: {
                registrations: {
                  include: { student: { include: { user: { select: { fullName: true } } } } }
                }
              }
            }
          }
        }
      }
    });
    return res.json({ faculty });
  } catch (error) { next(error); }
});

export default router;
