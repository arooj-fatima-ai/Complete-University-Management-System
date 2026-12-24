import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { writeAudit } from '../lib/audit.js';
import { requireRoles } from '../middleware/auth.js';
import { hasRole } from '../lib/permissions.js';

const ADMIN = ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'];
const ACADEMIC_ADMIN = [...ADMIN, 'DEPARTMENT_HEAD'];
const ADMISSIONS = [...ADMIN, 'ADMISSION_OFFICER'];
const ACCOUNTING = [...ADMIN, 'ACCOUNTANT'];
const FACULTY_TEAM = [...ACADEMIC_ADMIN, 'FACULTY'];

const resources: Record<string, {
  delegate: string;
  read: string[];
  create: string[];
  update: string[];
  remove: string[];
  fields: string[];
  search: string[];
  include?: Record<string, unknown>;
}> = {
  departments: { delegate: 'department', read: [...ACADEMIC_ADMIN, 'FACULTY', 'STUDENT', 'APPLICANT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['name', 'code', 'description'], search: ['name', 'code'] },
  programs: { delegate: 'program', read: [...ACADEMIC_ADMIN, 'FACULTY', 'STUDENT', 'APPLICANT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['name', 'code', 'level', 'durationSemesters', 'departmentId'], search: ['name', 'code'], include: { department: { select: { name: true, code: true } } } },
  sessions: { delegate: 'academicSession', read: [...ACADEMIC_ADMIN, 'FACULTY', 'STUDENT', 'APPLICANT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['title', 'startsAt', 'endsAt', 'isActive'], search: ['title'] },
  semesters: { delegate: 'semester', read: [...ACADEMIC_ADMIN, 'FACULTY', 'STUDENT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['sessionId', 'number', 'name', 'startsAt', 'endsAt'], search: ['name'], include: { session: { select: { title: true } } } },
  sections: { delegate: 'section', read: [...ACADEMIC_ADMIN, 'FACULTY', 'STUDENT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['programId', 'batchStartYear', 'batchEndYear', 'name'], search: ['name'], include: { program: { include: { department: { select: { name: true, code: true } } } }, students: { select: { id: true } } } },
  students: { delegate: 'student', read: [...ACADEMIC_ADMIN, 'FACULTY', ...ACCOUNTING], create: [], update: [], remove: [], fields: ['studentNo', 'registrationNo', 'departmentId', 'programId', 'sectionId', 'currentSemester', 'admissionDate', 'status', 'guardianName', 'guardianPhone'], search: ['studentNo', 'registrationNo'], include: { user: { select: { fullName: true, email: true } }, department: { select: { name: true } }, program: { select: { name: true, code: true } }, section: { include: { program: { select: { code: true } } } } } },
  faculty: { delegate: 'faculty', read: [...ACADEMIC_ADMIN, 'FACULTY'], create: [], update: [], remove: [], fields: ['employeeNo', 'departmentId', 'designation', 'qualifications', 'phone', 'address', 'specialization', 'experienceYears'], search: ['employeeNo', 'designation'], include: { user: { select: { fullName: true, email: true } }, department: { select: { name: true } }, departments: { include: { department: true } } } },
  courses: { delegate: 'course', read: [...ACADEMIC_ADMIN, 'FACULTY', 'STUDENT'], create: ACADEMIC_ADMIN, update: ACADEMIC_ADMIN, remove: ['SUPER_ADMIN'], fields: ['code', 'title', 'creditHours', 'departmentId', 'description'], search: ['code', 'title'], include: { department: { select: { name: true } } } },
  applications: { delegate: 'admissionApplication', read: ADMISSIONS, create: [], update: ADMISSIONS, remove: ['SUPER_ADMIN'], fields: ['status', 'remarks', 'programId', 'academicSessionId', 'personalDetails', 'academicDetails'], search: ['applicationNo'], include: { applicant: { include: { user: { select: { fullName: true, email: true } } } }, program: { select: { name: true, code: true } }, academicSession: { select: { title: true } }, documents: true } },
  courseAssignments: { delegate: 'courseFaculty', read: ACADEMIC_ADMIN, create: ACADEMIC_ADMIN, update: ACADEMIC_ADMIN, remove: ADMIN, fields: ['courseId', 'facultyId'], search: [], include: { course: { select: { code: true, title: true } }, faculty: { include: { user: { select: { fullName: true, email: true } }, department: { select: { name: true } } } } } },
  courseAllocations: { delegate: 'courseAllocation', read: [...ACADEMIC_ADMIN, 'FACULTY'], create: ACADEMIC_ADMIN, update: ACADEMIC_ADMIN, remove: ADMIN, fields: ['courseId', 'semesterId', 'sectionId', 'facultyId'], search: [], include: { course: { select: { id: true, code: true, title: true, departmentId: true } }, semester: { include: { session: { select: { title: true } } } }, section: { include: { program: { select: { id: true, code: true, departmentId: true } } } }, faculty: { include: { user: { select: { fullName: true, email: true } } } } } },
  courseRegistrations: { delegate: 'courseRegistration', read: FACULTY_TEAM, create: ACADEMIC_ADMIN, update: ACADEMIC_ADMIN, remove: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'], fields: ['studentId', 'courseId', 'semesterId', 'section', 'sectionId'], search: [], include: { student: { include: { user: { select: { fullName: true } }, section: true } }, course: { select: { id: true, title: true, code: true } }, semester: { include: { session: { select: { title: true } } } }, sectionRecord: true } },
  attendance: { delegate: 'attendance', read: FACULTY_TEAM, create: ['FACULTY', ...ACADEMIC_ADMIN], update: ['FACULTY', ...ACADEMIC_ADMIN], remove: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'], fields: ['courseRegistrationId', 'date', 'status', 'markedById'], search: ['status'], include: { registration: { include: { student: { include: { user: { select: { fullName: true } } } }, course: { select: { title: true, code: true } } } } } },
  examinations: { delegate: 'examination', read: FACULTY_TEAM, create: ACADEMIC_ADMIN, update: ACADEMIC_ADMIN, remove: ['SUPER_ADMIN'], fields: ['courseId', 'semesterId', 'title', 'type', 'startsAt', 'maxMarks'], search: ['title', 'type'], include: { course: { select: { title: true, code: true } }, semester: { include: { session: { select: { title: true } } } } } },
  marks: { delegate: 'mark', read: FACULTY_TEAM, create: FACULTY_TEAM, update: FACULTY_TEAM, remove: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'], fields: ['examinationId', 'courseRegistrationId', 'score', 'remarks'], search: [], include: { examination: { select: { title: true, maxMarks: true } }, registration: { include: { student: { include: { user: { select: { fullName: true } } } }, course: { select: { title: true, code: true } } } } } },
  timetables: { delegate: 'timetable', read: FACULTY_TEAM, create: ACADEMIC_ADMIN, update: ACADEMIC_ADMIN, remove: ['SUPER_ADMIN'], fields: ['courseId', 'semesterId', 'facultyId', 'dayOfWeek', 'startTime', 'endTime', 'room'], search: ['dayOfWeek', 'room'], include: { course: { select: { title: true, code: true } }, semester: { select: { name: true } }, faculty: { include: { user: { select: { fullName: true } } } } } },
  results: { delegate: 'result', read: ACADEMIC_ADMIN, create: ACADEMIC_ADMIN, update: ACADEMIC_ADMIN, remove: ['SUPER_ADMIN'], fields: ['studentId', 'semesterId', 'gpa', 'cgpa', 'totalCreditHours', 'isPublished', 'publishedAt'], search: [], include: { student: { include: { user: { select: { fullName: true } } } }, semester: { select: { name: true } } } },
  feeStructures: { delegate: 'feeStructure', read: ACCOUNTING, create: ACCOUNTING, update: ACCOUNTING, remove: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'], fields: ['programId', 'title', 'semesterNumber', 'amount', 'dueDays'], search: ['title'], include: { program: { select: { name: true, code: true } } } },
  payments: { delegate: 'payment', read: ACCOUNTING, create: ACCOUNTING, update: [], remove: ['SUPER_ADMIN'], fields: ['challanId', 'amount', 'paidAt', 'referenceNo', 'method'], search: ['referenceNo'], include: { challan: { select: { challanNo: true, status: true, amount: true, student: { include: { user: { select: { fullName: true } } } } } } } },
  challans: { delegate: 'feeChallan', read: ACCOUNTING, create: ACCOUNTING, update: ACCOUNTING, remove: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'], fields: ['challanNo', 'studentId', 'feeStructureId', 'amount', 'dueDate', 'status'], search: ['challanNo'], include: { student: { include: { user: { select: { fullName: true } } } }, payments: true } },
  announcements: { delegate: 'announcement', read: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'ADMISSION_OFFICER', 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT', 'APPLICANT', 'ACCOUNTANT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['title', 'body', 'audience', 'isPublished', 'publishedAt'], search: ['title', 'body'] },
  bookIssues: { delegate: 'bookIssue', read: ADMIN, create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['bookId', 'studentId', 'dueAt', 'returnedAt', 'fineAmount'], search: [], include: { book: { select: { title: true, author: true } }, student: { include: { user: { select: { fullName: true } } } } } },
  libraryBooks: { delegate: 'libraryBook', read: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['isbn', 'title', 'author', 'category', 'totalCopies', 'availableCopies'], search: ['title', 'author', 'isbn'] },
  hostelRooms: { delegate: 'hostelRoom', read: ADMIN, create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['hostelId', 'roomNumber', 'capacity'], search: ['roomNumber'], include: { hostel: { select: { name: true } }, allocations: true } },
  hostelAllocations: { delegate: 'hostelAllocation', read: ADMIN, create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['roomId', 'studentId', 'startsAt', 'endsAt'], search: [], include: { room: { include: { hostel: { select: { name: true } } } }, student: { include: { user: { select: { fullName: true } } } } } },
  hostels: { delegate: 'hostel', read: ADMIN, create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['name', 'address'], search: ['name'], include: { rooms: true } },
  vehicles: { delegate: 'vehicle', read: ADMIN, create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['registrationNo', 'name', 'capacity', 'routeId'], search: ['registrationNo', 'name'], include: { route: { select: { name: true, routeCode: true } } } },
  transportRegistrations: { delegate: 'transportRegistration', read: ADMIN, create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['routeId', 'studentId'], search: [], include: { route: { select: { name: true, routeCode: true } }, student: { include: { user: { select: { fullName: true } } } } } },
  transportRoutes: { delegate: 'transportRoute', read: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'STUDENT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['name', 'routeCode', 'description'], search: ['name', 'routeCode'] },
  scholarships: { delegate: 'scholarship', read: ACCOUNTING, create: ACCOUNTING, update: ACCOUNTING, remove: ['SUPER_ADMIN'], fields: ['studentId', 'title', 'amount', 'percentage', 'startsAt', 'endsAt', 'isActive'], search: ['title'], include: { student: { include: { user: { select: { fullName: true } } } } } },
  academicEvents: { delegate: 'academicEvent', read: ['SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'ADMISSION_OFFICER', 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT', 'APPLICANT', 'ACCOUNTANT'], create: ADMIN, update: ADMIN, remove: ['SUPER_ADMIN'], fields: ['sessionId', 'title', 'details', 'eventType', 'startsAt', 'endsAt'], search: ['title', 'eventType'], include: { session: { select: { title: true } } } },
  gradingScales: { delegate: 'gradingScale', read: ACADEMIC_ADMIN, create: ['SUPER_ADMIN'], update: ['SUPER_ADMIN'], remove: ['SUPER_ADMIN'], fields: ['grade', 'minPercentage', 'maxPercentage', 'gradePoints', 'isActive'], search: ['grade'] },
  admissionAssessments: { delegate: 'admissionAssessment', read: ADMISSIONS, create: ADMISSIONS, update: ADMISSIONS, remove: ['SUPER_ADMIN'], fields: ['applicationId', 'assessmentType', 'scheduledAt', 'score', 'maxScore', 'outcome', 'remarks'], search: ['assessmentType', 'outcome'], include: { application: { select: { applicationNo: true, applicant: { include: { user: { select: { fullName: true } } } } } } } },
  meritLists: { delegate: 'meritList', read: ADMISSIONS, create: ADMISSIONS, update: ADMISSIONS, remove: ['SUPER_ADMIN'], fields: ['title', 'programId', 'academicSessionId', 'publishedAt', 'isPublished'], search: ['title'], include: { program: { select: { name: true } }, academicSession: { select: { title: true } } } },
  meritListEntries: { delegate: 'meritListEntry', read: ADMISSIONS, create: ADMISSIONS, update: ADMISSIONS, remove: ['SUPER_ADMIN'], fields: ['meritListId', 'applicationId', 'rank', 'aggregateScore', 'isOffered'], search: [], include: { meritList: { select: { title: true } }, application: { select: { applicationNo: true, applicant: { include: { user: { select: { fullName: true } } } } } } } },
  complaints: { delegate: 'complaint', read: [...ADMIN, 'DEPARTMENT_HEAD', 'STUDENT'], create: ['STUDENT'], update: [...ADMIN, 'DEPARTMENT_HEAD'], remove: ['SUPER_ADMIN'], fields: ['studentId', 'subject', 'details', 'status', 'response'], search: ['subject', 'details'], include: { student: { include: { user: { select: { fullName: true } } } } } },
  assignments: { delegate: 'assignment', read: FACULTY_TEAM, create: [], update: [], remove: [], fields: ['courseId', 'title', 'description', 'dueAt'], search: ['title'], include: { course: { select: { title: true, code: true } } } },
  auditLogs: { delegate: 'auditLog', read: ADMIN, create: [], update: [], remove: [], fields: [], search: ['action', 'entity'], include: { actor: { select: { fullName: true, email: true } } } }
};

function allowedData(body: unknown, allowedFields: string[]) {
  const parsed = z.record(z.unknown()).parse(body);
  const unknownFields = Object.keys(parsed).filter(key => !allowedFields.includes(key));
  if (unknownFields.length) throw new Error(`Unsupported field(s): ${unknownFields.join(', ')}`);
  return parsed;
}

type CourseActor = { role: string; departmentId?: string; facultyId?: string };

async function canMutateRecord(actor: CourseActor, resource: string, id: string, readRoles: readonly string[]) {
  if (actor.role === 'STUDENT' || !hasRole(actor.role, readRoles)) return false;
  const config = resources[resource];
  const row = await (prisma as any)[config.delegate].findUnique({ where: { id }, select: resource === 'courseAllocations' ? { facultyId: true, course: { select: { departmentId: true } } } : resource === 'courseRegistrations' ? { courseId: true } : resource === 'attendance' ? { registration: { select: { courseId: true, course: { select: { departmentId: true } } } } } : resource === 'marks' ? { registration: { select: { courseId: true, course: { select: { departmentId: true } } } } } : ['courseAssignments','examinations','timetables','assignments'].includes(resource) ? { courseId: true, course: { select: { departmentId: true } } } : resource === 'sections' ? { program: { select: { departmentId: true } } } : resource === 'results' ? { student: { select: { departmentId: true } } } : resource === 'students' ? { departmentId: true } : resource === 'faculty' ? { departments: { select: { departmentId: true } } } : resource === 'courses' ? { id: true, departmentId: true } : { id: true } });
  if (!row) return false;
  if (actor.role === 'DEPARTMENT_HEAD' && actor.departmentId) {
    if (['students','courses'].includes(resource)) return row.departmentId === actor.departmentId;
    if (resource === 'faculty') return row.departments.some((link: any) => link.departmentId === actor.departmentId);
    if (resource === 'sections') return row.program.departmentId === actor.departmentId;
    if (resource === 'courseAllocations' || ['courseAssignments','courseRegistrations','examinations','timetables','assignments'].includes(resource)) return (row.course?.departmentId ?? (row.courseId ? await prisma.course.findUnique({ where: { id: row.courseId }, select: { departmentId: true } }).then((course: any) => course?.departmentId) : null)) === actor.departmentId;
    if (resource === 'attendance' || resource === 'marks') return row.registration.course.departmentId === actor.departmentId;
    if (resource === 'results') return row.student.departmentId === actor.departmentId;
  }
  if (actor.role === 'FACULTY' && actor.facultyId) {
    if (resource === 'courseAllocations') return row.facultyId === actor.facultyId;
    if (resource === 'students') return Boolean(await prisma.courseRegistration.findFirst({ where: { studentId: id, course: { OR: [{ assignments: { some: { facultyId: actor.facultyId } } }, { allocations: { some: { facultyId: actor.facultyId } } }] } }, select: { id: true } }));
    const courseId = ['attendance','marks'].includes(resource) ? row.registration.courseId : resource === 'courses' ? row.id : row.courseId;
    if (courseId) return canAccessCourse(String(courseId), actor);
  }
  return true;
}

async function canAccessCourse(courseId: string, actor: CourseActor) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, include: { assignments: true, allocations: true } });
  if (!course) return false;
  if (actor.role === 'DEPARTMENT_HEAD') return Boolean(actor.departmentId && course.departmentId === actor.departmentId);
  if (actor.role === 'FACULTY') return Boolean(actor.facultyId && (course.assignments.some(item => item.facultyId === actor.facultyId) || course.allocations.some(item => item.facultyId === actor.facultyId)));
  return true;
}

const router = Router();
router.get('/:resource', async (req, res, next) => {
  try {
    const config = resources[req.params.resource];
    if (!config) return res.status(404).json({ message: 'Module not found.' });
    if (!hasRole(req.authUser!.role, config.read)) return res.status(403).json({ message: 'You do not have access to this module.' });
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search ?? '').trim();
    const where: Record<string, unknown> = {};
    if (search && config.search.length) where.OR = config.search.map(field => ({ [field]: { contains: search, mode: 'insensitive' } }));
    if (req.params.resource === 'complaints' && req.authUser!.role === 'STUDENT') where.studentId = req.authUser!.studentId;
    if (req.params.resource === 'sections' && req.authUser!.role === 'STUDENT') where.students = { some: { id: req.authUser!.studentId } };
    if (req.params.resource === 'courses' && req.authUser!.role === 'STUDENT') {
      where.registrations = req.authUser!.studentId ? { some: { studentId: req.authUser!.studentId } } : { some: { id: '__no_student_registration__' } };
    }
    if (req.params.resource === 'courseAllocations' && req.authUser!.role === 'FACULTY') where.facultyId = req.authUser!.facultyId;
    if (req.params.resource === 'assignments' && req.authUser!.role === 'STUDENT') where.course = { registrations: { some: { studentId: req.authUser!.studentId } } };
    if (req.params.resource === 'announcements') {
      if (!hasRole(req.authUser!.role, ADMIN)) where.isPublished = true;
      if (req.authUser!.role === 'STUDENT') where.audience = { in: ['ALL', 'STUDENT'] };
      if (req.authUser!.role === 'APPLICANT') where.audience = { in: ['ALL', 'APPLICANT'] };
      if (req.authUser!.role === 'FACULTY') where.audience = { in: ['ALL', 'FACULTY'] };
    }
    if (req.authUser!.role === 'DEPARTMENT_HEAD' && req.authUser!.departmentId) {
      if (['students', 'courses'].includes(req.params.resource)) where.departmentId = req.authUser!.departmentId;
      if (req.params.resource === 'faculty') where.departments = { some: { departmentId: req.authUser!.departmentId } };
      if (req.params.resource === 'sections') where.program = { departmentId: req.authUser!.departmentId };
      if (req.params.resource === 'courseAllocations') where.course = { departmentId: req.authUser!.departmentId };
      if (['courseAssignments', 'courseRegistrations', 'examinations', 'timetables', 'assignments'].includes(req.params.resource)) where.course = { departmentId: req.authUser!.departmentId };
      if (['attendance', 'marks'].includes(req.params.resource)) where.registration = { course: { departmentId: req.authUser!.departmentId } };
      if (req.params.resource === 'results') where.student = { departmentId: req.authUser!.departmentId };
    }
    if (req.authUser!.role === 'FACULTY' && req.authUser!.facultyId) {
      if (['courses'].includes(req.params.resource)) where.OR = [{ assignments: { some: { facultyId: req.authUser!.facultyId } } }, { allocations: { some: { facultyId: req.authUser!.facultyId } } }];
      if (['students'].includes(req.params.resource)) where.registrations = { some: { course: { OR: [{ assignments: { some: { facultyId: req.authUser!.facultyId } } }, { allocations: { some: { facultyId: req.authUser!.facultyId } } }] } } };
      if (['courseAssignments', 'courseRegistrations', 'examinations', 'timetables', 'assignments'].includes(req.params.resource)) where.course = { OR: [{ assignments: { some: { facultyId: req.authUser!.facultyId } } }, { allocations: { some: { facultyId: req.authUser!.facultyId } } }] };
      if (req.params.resource === 'courseAllocations') where.facultyId = req.authUser!.facultyId;
      if (['attendance', 'marks'].includes(req.params.resource)) where.registration = { course: { OR: [{ assignments: { some: { facultyId: req.authUser!.facultyId } } }, { allocations: { some: { facultyId: req.authUser!.facultyId } } }] } };
    }
    const delegate = (prisma as any)[config.delegate];
    const [data, total] = await Promise.all([
      delegate.findMany({ where, include: config.include, orderBy: { id: 'desc' }, skip: (page - 1) * limit, take: limit }),
      delegate.count({ where })
    ]);
    return res.json({ data, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (error) { next(error); }
});

router.post('/:resource', async (req, res, next) => {
  try {
    const config = resources[req.params.resource];
    if (!config) return res.status(404).json({ message: 'Module not found.' });
    if (!hasRole(req.authUser!.role, config.create)) return res.status(403).json({ message: 'You cannot create records in this module.' });
    const supplied = allowedData(req.body, config.fields);
    const data: Record<string, any> = req.params.resource === 'complaints' && req.authUser!.role === 'STUDENT' ? { subject: supplied.subject, details: supplied.details, studentId: req.authUser!.studentId } : { ...supplied };
    if (req.params.resource === 'attendance' && ['FACULTY', 'DEPARTMENT_HEAD'].includes(req.authUser!.role)) {
      const facultyId = req.authUser!.facultyId;
      const registration = await prisma.courseRegistration.findUnique({ where: { id: String(data.courseRegistrationId) } });
      if (!facultyId || !registration || !(await canAccessCourse(registration.courseId, req.authUser!))) return res.status(403).json({ message: 'You can only mark attendance for courses assigned to you or within your department.' });
      data.markedById = facultyId;
    }
    if (req.params.resource === 'sections') {
      const input = data;
      if (Number(input.batchStartYear) < 1900 || Number(input.batchEndYear) <= Number(input.batchStartYear)) return res.status(400).json({ message: 'Batch end year must be after its start year.' });
      if (!await prisma.program.findUnique({ where: { id: String(input.programId) } })) return res.status(400).json({ message: 'Select a valid degree programme.' });
      data.batchStartYear = Number(input.batchStartYear); data.batchEndYear = Number(input.batchEndYear); data.name = String(input.name).trim().toUpperCase();
    }
    if (req.params.resource === 'courseAllocations') {
      const [course, semester, section, faculty] = await Promise.all([
        prisma.course.findUnique({ where: { id: String(data.courseId) } }), prisma.semester.findUnique({ where: { id: String(data.semesterId) }, include: { session: true } }),
        prisma.section.findUnique({ where: { id: String(data.sectionId) }, include: { program: true } }), prisma.faculty.findUnique({ where: { id: String(data.facultyId) }, include: { departments: true } })
      ]);
      if (!course || !semester || !section || !faculty) return res.status(400).json({ message: 'Choose a valid course, semester, section and teacher.' });
      if (course.departmentId !== section.program.departmentId || !faculty.departments.some(link => link.departmentId === course.departmentId)) return res.status(400).json({ message: 'The course and section must share a department and the teacher must be approved for that department.' });
      const sessionYear = Number(String(semester.session.title).match(/\d{4}/)?.[0]);
      if (!sessionYear || sessionYear < section.batchStartYear || sessionYear > section.batchEndYear) return res.status(400).json({ message: 'The academic session must fall within the selected section batch.' });
    }
    if (req.params.resource === 'courseRegistrations') {
      const student = await prisma.student.findUnique({ where: { id: String(data.studentId) } });
      const course = await prisma.course.findUnique({ where: { id: String(data.courseId) } });
      const sectionId = data.sectionId || student?.sectionId;
      const [section, semester] = sectionId ? await Promise.all([prisma.section.findUnique({ where: { id: String(sectionId) }, include: { program: true } }), prisma.semester.findUnique({ where: { id: String(data.semesterId) }, include: { session: true } })]) : [null, null];
      if (!student || !course || student.departmentId !== course.departmentId) return res.status(400).json({ message: 'The student and course must belong to the same department.' });
      if (!section || section.programId !== student.programId || student.sectionId !== section.id) return res.status(400).json({ message: 'Assign the student to a section in their own programme before course registration.' });
      if (section.batchStartYear !== student.admissionDate.getUTCFullYear()) return res.status(400).json({ message: 'The student admission year does not match their batch section.' });
      const sessionYear = Number(String(semester?.session.title ?? '').match(/\d{4}/)?.[0]);
      if (!semester || !sessionYear || sessionYear < section.batchStartYear || sessionYear > section.batchEndYear) return res.status(400).json({ message: 'The academic session must fall within the student batch.' });
      const allocation = await prisma.courseAllocation.findUnique({ where: { courseId_semesterId_sectionId: { courseId: course.id, semesterId: String(data.semesterId), sectionId: section.id } } });
      if (!allocation) return res.status(400).json({ message: 'Allocate this course and teacher to the selected section and semester first.' });
      data.sectionId = section.id; data.section = section.name;
    }
    if (req.params.resource === 'marks' && ['FACULTY', 'DEPARTMENT_HEAD'].includes(req.authUser!.role)) {
      const registration = await prisma.courseRegistration.findUnique({ where: { id: String(data.courseRegistrationId) } });
      const exam = await prisma.examination.findUnique({ where: { id: String(data.examinationId) } });
      if (!registration || !exam || exam.courseId !== registration.courseId || !(await canAccessCourse(registration.courseId, req.authUser!))) return res.status(403).json({ message: 'You can only enter marks for courses assigned to you or within your department.' });
      if (Number(data.score) < 0 || Number(data.score) > exam.maxMarks) return res.status(400).json({ message: `Score must be between 0 and ${exam.maxMarks}.` });
    }
    if (['FACULTY', 'DEPARTMENT_HEAD'].includes(req.authUser!.role) && ['courseAssignments', 'courseRegistrations', 'examinations', 'timetables', 'assignments'].includes(req.params.resource)) {
      const courseId = String(data.courseId ?? '');
      if (!courseId || !(await canAccessCourse(courseId, req.authUser!))) return res.status(403).json({ message: 'You cannot manage records for this course.' });
      if (['timetables', 'courseAssignments'].includes(req.params.resource) && data.facultyId) {
        const [faculty, course] = await Promise.all([prisma.faculty.findUnique({ where: { id: String(data.facultyId) }, include: { departments: true } }), prisma.course.findUnique({ where: { id: courseId }, select: { departmentId: true } })]);
        if (!faculty || !course || !faculty.departments.some(link => link.departmentId === course.departmentId)) return res.status(400).json({ message: 'The teacher must be approved for the course department.' });
        if (req.authUser!.role === 'DEPARTMENT_HEAD' && course.departmentId !== req.authUser!.departmentId) return res.status(403).json({ message: 'You can only manage courses in your department.' });
      }
    }
    if (req.authUser!.role === 'DEPARTMENT_HEAD' && req.params.resource === 'results') {
      const student = await prisma.student.findUnique({ where: { id: String(data.studentId) } });
      if (!student || student.departmentId !== req.authUser!.departmentId) return res.status(403).json({ message: 'You can only manage results for students in your department.' });
    }
    let record: any;
    if (req.params.resource === 'bookIssues') {
      const book = await prisma.libraryBook.findUnique({ where: { id: String(data.bookId) } });
      if (!book || book.availableCopies < 1) return res.status(409).json({ message: 'No copies of this book are currently available.' });
      record = await prisma.$transaction(async tx => {
        const issue = await tx.bookIssue.create({ data: data as any });
        await tx.libraryBook.update({ where: { id: book.id }, data: { availableCopies: { decrement: 1 } } });
        return issue;
      });
    } else if (req.params.resource === 'hostelAllocations') {
      const room = await prisma.hostelRoom.findUnique({ where: { id: String(data.roomId) }, include: { allocations: true } });
      if (!room) return res.status(404).json({ message: 'Hostel room not found.' });
      const occupied = room.allocations.filter(item => !item.endsAt || item.endsAt > new Date()).length;
      if (occupied >= room.capacity) return res.status(409).json({ message: 'This hostel room has reached its capacity.' });
      record = await (prisma as any)[config.delegate].create({ data, include: config.include });
    } else if (req.params.resource === 'payments') {
      const challan = await prisma.feeChallan.findUnique({ where: { id: String(data.challanId) } });
      if (!challan) return res.status(404).json({ message: 'Fee challan not found.' });
      if (Number(data.amount) <= 0) return res.status(400).json({ message: 'Payment amount must be greater than zero.' });
      const currentTotal = await prisma.payment.aggregate({ where: { challanId: challan.id }, _sum: { amount: true } });
      const alreadyPaid = Number(currentTotal._sum.amount ?? 0);
      if (alreadyPaid + Number(data.amount) > Number(challan.amount)) return res.status(400).json({ message: 'Payment exceeds the remaining challan balance.' });
      const transactionResult = await prisma.$transaction(async tx => {
        const payment = await tx.payment.create({ data: data as any });
        const total = await tx.payment.aggregate({ where: { challanId: challan.id }, _sum: { amount: true } });
        const paidAmount = Number(total._sum.amount ?? 0);
        const status = paidAmount >= Number(challan.amount) ? 'PAID' : paidAmount > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
        await tx.feeChallan.update({ where: { id: challan.id }, data: { status } });
        return { payment, total };
      });
      record = { ...transactionResult.payment, totalPaid: transactionResult.total._sum.amount };
    } else {
      record = await (prisma as any)[config.delegate].create({ data, include: config.include });
    }
    if (req.params.resource === 'assignments') {
      const [registrations, course] = await Promise.all([
        prisma.courseRegistration.findMany({ where: { courseId: record.courseId, ...(record.sectionId ? { sectionId: record.sectionId } : {}) }, select: { student: { select: { userId: true } } } }),
        prisma.course.findUnique({ where: { id: record.courseId }, select: { title: true, code: true } })
      ]);
      const recipients = [...new Set(registrations.map(item => item.student.userId))];
      if (recipients.length) await prisma.notification.createMany({ data: recipients.map(userId => ({ userId, title: `New assignment: ${record.title}`, message: `${course?.code ?? ''} ${course?.title ?? ''} · ${req.authUser!.fullName}`, link: `/portal/assignments?assignment=${record.id}` })) });
    }
    await writeAudit(req.authUser!.id, 'CREATE', req.params.resource, record.id, undefined, req.ip);
    return res.status(201).json({ data: record });
  } catch (error) { next(error); }
});

router.patch('/:resource/:id', async (req, res, next) => {
  try {
    const config = resources[req.params.resource];
    if (!config) return res.status(404).json({ message: 'Module not found.' });
    if (!(await canMutateRecord(req.authUser!, req.params.resource, req.params.id, config.read))) return res.status(403).json({ message: 'You cannot update this record.' });
    const data = allowedData(req.body, config.fields);
    let record: any;
    if (req.params.resource === 'sections') {
      const existing = await prisma.section.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ message: 'Section not found.' });
      const programId = String(data.programId ?? existing.programId);
      const start = Number(data.batchStartYear ?? existing.batchStartYear);
      const end = Number(data.batchEndYear ?? existing.batchEndYear);
      if (start < 1900 || end <= start) return res.status(400).json({ message: 'Batch end year must be after its start year.' });
      if (!await prisma.program.findUnique({ where: { id: programId } })) return res.status(400).json({ message: 'Select a valid degree programme.' });
      data.programId = programId; data.batchStartYear = start; data.batchEndYear = end;
      if (data.name !== undefined) data.name = String(data.name).trim().toUpperCase();
    }
    if (req.params.resource === 'courseRegistrations') {
      const existing = await prisma.courseRegistration.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ message: 'Course registration not found.' });
      const studentId = String(data.studentId ?? existing.studentId);
      const courseId = String(data.courseId ?? existing.courseId);
      const student = await prisma.student.findUnique({ where: { id: studentId } });
      const course = await prisma.course.findUnique({ where: { id: courseId } });
      const sectionId = String(data.sectionId ?? student?.sectionId ?? existing.sectionId ?? '');
      if (!student || !course || student.departmentId !== course.departmentId) return res.status(400).json({ message: 'The student and course must belong to the same department.' });
      if (!sectionId || student.sectionId !== sectionId) return res.status(400).json({ message: 'The registration must use the student assigned section.' });
      data.sectionId = sectionId;
      data.section = (await prisma.section.findUnique({ where: { id: sectionId } }))?.name;
    }
    if (req.params.resource === 'students') {
      const existing = await prisma.student.findUnique({ where: { id: req.params.id }, include: { user: true } });
      if (!existing) return res.status(404).json({ message: 'Student not found.' });
      const programId = String(data.programId ?? existing.programId), program = await prisma.program.findUnique({ where: { id: programId } });
      if (!program) return res.status(400).json({ message: 'Choose a valid degree programme.' });
      const admissionDate = data.admissionDate ? new Date(String(data.admissionDate)) : existing.admissionDate;
      const sectionId = data.sectionId === null ? null : String(data.sectionId ?? existing.sectionId ?? '');
      if (sectionId) {
        const section = await prisma.section.findUnique({ where: { id: sectionId } });
        if (!section || section.programId !== programId || section.batchStartYear !== admissionDate.getUTCFullYear()) return res.status(400).json({ message: 'The student section must match the approved programme and batch.' });
      }
      const registrationNo = String(data.registrationNo ?? existing.registrationNo);
      const status = String(data.status ?? existing.status);
      const userData: any = {};
      if (data.registrationNo !== undefined) userData.email = `${registrationNo.toLowerCase().replace(/[^a-z0-9.-]/g, '')}@undergrad.nfciet.edu.pk`;
      if (['ACTIVE','INACTIVE','ARCHIVED','SUSPENDED','GRADUATED','WITHDRAWN'].includes(status)) userData.isActive = status === 'ACTIVE' || status === 'GRADUATED';
      const studentData = { ...data, registrationNo, programId, departmentId: program.departmentId, admissionDate, sectionId: sectionId || null };
      record = await prisma.$transaction(async tx => {
        const updated = await tx.student.update({ where: { id: existing.id }, data: studentData, include: config.include });
        if (Object.keys(userData).length) await tx.user.update({ where: { id: existing.userId }, data: userData });
        await tx.studentIdCard.updateMany({ where: { studentId: existing.id }, data: { updatedAt: new Date() } });
        return updated;
      });
    }
    if (req.params.resource === 'faculty') {
      const existing = await prisma.faculty.findUnique({ where: { id: req.params.id }, include: { user: true } });
      if (!existing) return res.status(404).json({ message: 'Faculty profile not found.' });
      const departmentId = String(data.departmentId ?? existing.departmentId);
      if (!await prisma.department.findUnique({ where: { id: departmentId } })) return res.status(400).json({ message: 'Choose a valid department.' });
      const userData = data.employeeNo !== undefined ? { email: `${String(data.employeeNo).toLowerCase().replace(/[^a-z0-9.-]/g, '')}@faculty.nfciet.edu.pk` } : undefined;
      record = await prisma.$transaction(async tx => {
        const updated = await tx.faculty.update({ where: { id: existing.id }, data: { ...data, departmentId }, include: config.include });
        if (userData) await tx.user.update({ where: { id: existing.userId }, data: userData });
        if (data.departmentId !== undefined) {
          await tx.facultyDepartment.deleteMany({ where: { facultyId: existing.id } });
          await tx.facultyDepartment.create({ data: { facultyId: existing.id, departmentId } });
        }
        return updated;
      });
    }
    if (req.params.resource === 'attendance' && ['FACULTY', 'DEPARTMENT_HEAD'].includes(req.authUser!.role)) {
      const existing = await prisma.attendance.findUnique({ where: { id: req.params.id } });
      if (!existing || !(await canAccessCourse((await prisma.courseRegistration.findUnique({ where: { id: existing.courseRegistrationId } }))?.courseId ?? '', req.authUser!))) return res.status(403).json({ message: 'You can only update attendance for courses assigned to you or within your department.' });
      if (data.courseRegistrationId !== undefined || data.markedById !== undefined) return res.status(400).json({ message: 'Attendance course and marker cannot be changed.' });
    }
    if (req.params.resource === 'marks' && ['FACULTY', 'DEPARTMENT_HEAD'].includes(req.authUser!.role)) {
      const existing = await prisma.mark.findUnique({ where: { id: req.params.id }, include: { examination: true, registration: true } });
      if (!existing || !(await canAccessCourse(existing.registration.courseId, req.authUser!))) return res.status(403).json({ message: 'You can only update marks for courses assigned to you or within your department.' });
      if (data.courseRegistrationId !== undefined || data.examinationId !== undefined) return res.status(400).json({ message: 'The student registration and examination cannot be changed on an existing mark.' });
      const score = data.score === undefined ? existing.score : Number(data.score);
      if (score < 0 || score > existing.examination.maxMarks) return res.status(400).json({ message: `Score must be between 0 and ${existing.examination.maxMarks}.` });
    }
    if (req.authUser!.role === 'DEPARTMENT_HEAD') {
      if (['students', 'faculty'].includes(req.params.resource)) {
        const existing = req.params.resource === 'students'
          ? await prisma.student.findUnique({ where: { id: req.params.id }, select: { departmentId: true } })
          : await prisma.faculty.findUnique({ where: { id: req.params.id }, select: { departments: { select: { departmentId: true } } } });
        const inDepartment = req.params.resource === 'students' ? (existing as any)?.departmentId === req.authUser!.departmentId : (existing as any)?.departments.some((link: any) => link.departmentId === req.authUser!.departmentId);
        if (!existing || !inDepartment) return res.status(403).json({ message: 'You can only update records within your department.' });
      }
      if (req.params.resource === 'courses') {
        const existing = await prisma.course.findUnique({ where: { id: req.params.id }, select: { departmentId: true } });
        const targetDepartmentId = data.departmentId ?? existing?.departmentId;
        if (!existing || existing.departmentId !== req.authUser!.departmentId || targetDepartmentId !== req.authUser!.departmentId) return res.status(403).json({ message: 'You can only update courses within your department.' });
      }
      if (['courseAssignments', 'courseRegistrations', 'examinations', 'timetables', 'assignments'].includes(req.params.resource)) {
        const model = (prisma as any)[config.delegate];
        const existing = await model.findUnique({ where: { id: req.params.id }, select: { courseId: true } });
        const targetCourseId = data.courseId ?? existing?.courseId;
        if (!existing || !(await canAccessCourse(String(existing.courseId), req.authUser!)) || !(await canAccessCourse(String(targetCourseId), req.authUser!))) return res.status(403).json({ message: 'You can only update records for courses within your department.' });
        if (req.params.resource === 'courseAssignments' && data.facultyId) {
          const faculty = await prisma.faculty.findUnique({ where: { id: String(data.facultyId) }, include: { departments: true } });
          if (!faculty || !faculty.departments.some(link => link.departmentId === req.authUser!.departmentId)) return res.status(403).json({ message: 'Faculty must be approved for your department.' });
        }
      }
      if (req.params.resource === 'results') {
        const existing = await prisma.result.findUnique({ where: { id: req.params.id }, include: { student: true } });
        const student = data.studentId ? await prisma.student.findUnique({ where: { id: String(data.studentId) } }) : existing?.student;
        if (!existing || existing.student.departmentId !== req.authUser!.departmentId || !student || student.departmentId !== req.authUser!.departmentId) return res.status(403).json({ message: 'You can only update results for students in your department.' });
      }
    }
    if (req.authUser!.role === 'FACULTY' && req.params.resource === 'assignments') {
      const existing = await prisma.assignment.findUnique({ where: { id: req.params.id }, select: { courseId: true } });
      const targetCourseId = data.courseId ?? existing?.courseId;
      if (!existing || !(await canAccessCourse(String(existing.courseId), req.authUser!)) || !(await canAccessCourse(String(targetCourseId), req.authUser!))) return res.status(403).json({ message: 'You can only update assignments for your assigned courses.' });
    }
    if (req.params.resource === 'bookIssues') {
      const existing = await prisma.bookIssue.findUnique({ where: { id: req.params.id } });
      if (!existing) return res.status(404).json({ message: 'Book issue record not found.' });
      if (data.returnedAt === null && existing.returnedAt) return res.status(400).json({ message: 'A completed book return cannot be reversed from this screen.' });
      record = await prisma.$transaction(async tx => {
        const updated = await tx.bookIssue.update({ where: { id: req.params.id }, data, include: config.include });
        if (data.returnedAt && !existing.returnedAt) await tx.libraryBook.update({ where: { id: existing.bookId }, data: { availableCopies: { increment: 1 } } });
        return updated;
      });
    } else if (!['students','faculty'].includes(req.params.resource)) {
      record = await (prisma as any)[config.delegate].update({ where: { id: req.params.id }, data, include: config.include });
    }
    await writeAudit(req.authUser!.id, 'UPDATE', req.params.resource, req.params.id, Object.keys(data), req.ip);
    return res.json({ data: record });
  } catch (error) { next(error); }
});

router.delete('/:resource/:id', async (req, res, next) => {
  try {
    const config = resources[req.params.resource];
    if (!config) return res.status(404).json({ message: 'Module not found.' });
    if (!(await canMutateRecord(req.authUser!, req.params.resource, req.params.id, config.read))) return res.status(403).json({ message: 'You cannot delete this record.' });
    if (req.params.resource === 'students') {
      const student = await prisma.student.findUnique({ where: { id: req.params.id }, select: { id: true, userId: true } });
      if (!student) return res.status(404).json({ message: 'Student not found.' });
      await prisma.user.delete({ where: { id: student.userId } });
      await writeAudit(req.authUser!.id, 'PERMANENT_DELETE', req.params.resource, student.id, undefined, req.ip);
      return res.json({ message: 'Student account permanently deleted. Related records governed by database cascade rules were deleted as well.' });
    }
    if (req.params.resource === 'faculty') {
      const faculty = await prisma.faculty.findUnique({ where: { id: req.params.id }, select: { id: true, userId: true } });
      if (!faculty) return res.status(404).json({ message: 'Faculty profile not found.' });
      if (faculty.userId === req.authUser!.id) return res.status(400).json({ message: 'You cannot permanently delete your own account.' });
      await prisma.user.delete({ where: { id: faculty.userId } });
      await writeAudit(req.authUser!.id, 'PERMANENT_DELETE', req.params.resource, faculty.id, undefined, req.ip);
      return res.json({ message: 'Faculty account permanently deleted. Related records governed by database cascade rules were deleted as well.' });
    }
    if (req.params.resource === 'bookIssues') {
      const issue = await prisma.bookIssue.findUnique({ where: { id: req.params.id } });
      if (!issue) return res.status(404).json({ message: 'Book issue record not found.' });
      await prisma.$transaction(async tx => {
        await tx.bookIssue.delete({ where: { id: issue.id } });
        if (!issue.returnedAt) await tx.libraryBook.update({ where: { id: issue.bookId }, data: { availableCopies: { increment: 1 } } });
      });
    } else {
      await (prisma as any)[config.delegate].delete({ where: { id: req.params.id } });
    }
    await writeAudit(req.authUser!.id, 'DELETE', req.params.resource, req.params.id, undefined, req.ip);
    return res.json({ message: 'Record deleted.' });
  } catch (error) { next(error); }
});

export default router;
