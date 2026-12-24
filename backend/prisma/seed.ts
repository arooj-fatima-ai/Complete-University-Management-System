import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma.js';

const DEMO_PASSWORD = 'NFCdemo@123';
const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

async function main() {
  const accounts = [
    ['superadmin@nfciet.test', 'Super Admin', 'SUPER_ADMIN'],
    ['admin@nfciet.test', 'University Admin', 'UNIVERSITY_ADMIN'],
    ['admissions@nfciet.test', 'Admission Officer', 'ADMISSION_OFFICER'],
    ['emp-1002@faculty.nfciet.edu.pk', 'Department Head', 'DEPARTMENT_HEAD'],
    ['emp-1001@faculty.nfciet.edu.pk', 'Faculty Demo', 'FACULTY'],
    ['nfc-2026-10001@undergrad.nfciet.edu.pk', 'Student Demo', 'STUDENT'],
    ['applicant@nfciet.test', 'Applicant Demo', 'APPLICANT'],
    ['accounts@nfciet.test', 'Accountant Demo', 'ACCOUNTANT']
  ] as const;
  const users: Record<string, { id: string }> = {};
  for (const [email, fullName, role] of accounts) {
    const legacyEmail = email === 'emp-1002@faculty.nfciet.edu.pk' ? 'hod@nfciet.test' : email === 'emp-1001@faculty.nfciet.edu.pk' ? 'faculty@nfciet.test' : email === 'nfc-2026-10001@undergrad.nfciet.edu.pk' ? 'student@nfciet.test' : null;
    if (legacyEmail && !await prisma.user.findUnique({ where: { email } })) {
      const legacy = await prisma.user.findUnique({ where: { email: legacyEmail } });
      if (legacy) await prisma.user.update({ where: { id: legacy.id }, data: { email, fullName, role, isActive: true } });
    }
    users[email] = await prisma.user.upsert({
      where: { email },
      update: { fullName, role, isActive: true },
      create: { email, fullName, passwordHash, role }
    });
  }

  const cs = await prisma.department.upsert({ where: { code: 'CS' }, update: {}, create: { name: 'Computer Science', code: 'CS', description: 'Computing and information technology programmes.' } });
  const ee = await prisma.department.upsert({ where: { code: 'EE' }, update: {}, create: { name: 'Electrical Engineering', code: 'EE', description: 'Electrical and electronic engineering programmes.' } });
  const bba = await prisma.department.upsert({ where: { code: 'BBA' }, update: {}, create: { name: 'Management Sciences', code: 'BBA', description: 'Business and management programmes.' } });
  const bsCs = await prisma.program.upsert({ where: { code: 'BSCS' }, update: {}, create: { code: 'BSCS', name: 'BS Computer Science', level: 'Undergraduate', durationSemesters: 8, departmentId: cs.id } });
  await prisma.program.upsert({ where: { code: 'BSEE' }, update: {}, create: { code: 'BSEE', name: 'BS Electrical Engineering', level: 'Undergraduate', durationSemesters: 8, departmentId: ee.id } });
  await prisma.program.upsert({ where: { code: 'BBA' }, update: {}, create: { code: 'BBA', name: 'BBA', level: 'Undergraduate', durationSemesters: 8, departmentId: bba.id } });

  const session = await prisma.academicSession.upsert({ where: { title: '2026-2027' }, update: { isActive: true }, create: { title: '2026-2027', startsAt: new Date('2026-09-01'), endsAt: new Date('2027-06-30'), isActive: true } });
  const semester1 = await prisma.semester.upsert({ where: { sessionId_number: { sessionId: session.id, number: 1 } }, update: {}, create: { sessionId: session.id, number: 1, name: 'Semester 1', startsAt: new Date('2026-09-01'), endsAt: new Date('2027-01-15') } });
  const semester2 = await prisma.semester.upsert({ where: { sessionId_number: { sessionId: session.id, number: 2 } }, update: {}, create: { sessionId: session.id, number: 2, name: 'Semester 2', startsAt: new Date('2027-02-01'), endsAt: new Date('2027-06-30') } });
  const sectionA = await prisma.section.upsert({ where: { programId_batchStartYear_batchEndYear_name: { programId: bsCs.id, batchStartYear: 2026, batchEndYear: 2030, name: 'A' } }, update: {}, create: { programId: bsCs.id, batchStartYear: 2026, batchEndYear: 2030, name: 'A' } });

  const courses = await Promise.all([
    prisma.course.upsert({ where: { code: 'CSC101' }, update: {}, create: { code: 'CSC101', title: 'Introduction to Computing', creditHours: 3, departmentId: cs.id } }),
    prisma.course.upsert({ where: { code: 'CSC102' }, update: {}, create: { code: 'CSC102', title: 'Programming Fundamentals', creditHours: 4, departmentId: cs.id } }),
    prisma.course.upsert({ where: { code: 'MTH101' }, update: {}, create: { code: 'MTH101', title: 'Calculus and Analytical Geometry', creditHours: 3, departmentId: cs.id } }),
    prisma.course.upsert({ where: { code: 'ENG101' }, update: {}, create: { code: 'ENG101', title: 'Functional English', creditHours: 3, departmentId: cs.id } })
  ]);

  const studentUser = users['nfc-2026-10001@undergrad.nfciet.edu.pk'];
  const student = await prisma.student.upsert({
    where: { userId: studentUser.id }, update: { sectionId: sectionA.id },
    create: { userId: studentUser.id, studentNo: 'NFC-2026-10001', registrationNo: 'NFC-2026-10001', departmentId: cs.id, programId: bsCs.id, sectionId: sectionA.id, currentSemester: 1, guardianName: 'Demo Guardian', guardianPhone: '03000000000' }
  });
  const facultyUser = users['emp-1001@faculty.nfciet.edu.pk'];
  const faculty = await prisma.faculty.upsert({
    where: { userId: facultyUser.id }, update: {},
    create: { userId: facultyUser.id, employeeNo: 'EMP-1001', departmentId: cs.id, designation: 'Lecturer', qualifications: 'MS Computer Science', phone: '03000000001' }
  });
  await prisma.faculty.upsert({ where: { userId: users['emp-1002@faculty.nfciet.edu.pk'].id }, update: {}, create: { userId: users['emp-1002@faculty.nfciet.edu.pk'].id, employeeNo: 'EMP-1002', departmentId: cs.id, designation: 'Department Head', qualifications: 'PhD Computer Science' } });
  await prisma.applicant.upsert({ where: { userId: users['applicant@nfciet.test'].id }, update: {}, create: { userId: users['applicant@nfciet.test'].id, phone: '03000000002', guardianName: 'Applicant Guardian' } });
  const applicant = await prisma.applicant.findUniqueOrThrow({ where: { userId: users['applicant@nfciet.test'].id } });
  let demoApplication = await prisma.admissionApplication.findFirst({ where: { applicantId: applicant.id } });
  if (!demoApplication) {
    demoApplication = await prisma.admissionApplication.create({ data: { applicationNo: 'NFC-2026-DEMO01', applicantId: applicant.id, programId: bsCs.id, academicSessionId: session.id, status: 'UNDER_REVIEW', personalDetails: { fullName: 'Applicant Demo', city: 'Multan' }, academicDetails: { qualification: 'Intermediate', marks: 850 } } });
  }

  for (const course of courses) {
    const registration = await prisma.courseRegistration.upsert({
      where: { studentId_courseId_semesterId: { studentId: student.id, courseId: course.id, semesterId: semester1.id } },
      update: { sectionId: sectionA.id, section: 'A' }, create: { studentId: student.id, courseId: course.id, semesterId: semester1.id, section: 'A', sectionId: sectionA.id }
    });
    await prisma.courseFaculty.upsert({ where: { courseId_facultyId: { courseId: course.id, facultyId: faculty.id } }, update: {}, create: { courseId: course.id, facultyId: faculty.id } });
    await prisma.courseAllocation.upsert({ where: { courseId_semesterId_sectionId: { courseId: course.id, semesterId: semester1.id, sectionId: sectionA.id } }, update: { facultyId: faculty.id }, create: { courseId: course.id, semesterId: semester1.id, sectionId: sectionA.id, facultyId: faculty.id } });
    const date = new Date('2026-12-01T00:00:00.000Z');
    await prisma.attendance.upsert({ where: { courseRegistrationId_date: { courseRegistrationId: registration.id, date } }, update: {}, create: { courseRegistrationId: registration.id, date, status: 'PRESENT', markedById: faculty.id } });
  }
  await prisma.result.upsert({ where: { studentId_semesterId: { studentId: student.id, semesterId: semester1.id } }, update: {}, create: { studentId: student.id, semesterId: semester1.id, gpa: 3.55, cgpa: 3.55, totalCreditHours: 13, isPublished: true, publishedAt: new Date() } });

  const feeStructure = await prisma.feeStructure.findFirst({ where: { programId: bsCs.id, title: 'Semester Fee' } });
  const fee = feeStructure ?? await prisma.feeStructure.create({ data: { programId: bsCs.id, title: 'Semester Fee', semesterNumber: 1, amount: '65000.00', dueDays: 30 } });
  const challan = await prisma.feeChallan.findFirst({ where: { studentId: student.id, challanNo: 'NFC-FEE-2026-10001' } });
  if (!challan) await prisma.feeChallan.create({ data: { studentId: student.id, feeStructureId: fee.id, challanNo: 'NFC-FEE-2026-10001', amount: '65000.00', dueDate: new Date('2027-01-10'), status: 'UNPAID' } });

  await prisma.announcement.upsert({ where: { id: 'demo-announcement-1' }, update: {}, create: { id: 'demo-announcement-1', title: 'Welcome to the NFC-IET Portal', body: 'This is demonstration content for the university management system.', audience: 'ALL', isPublished: true, publishedAt: new Date() } });
  await prisma.libraryBook.upsert({ where: { isbn: '9780131103627' }, update: {}, create: { isbn: '9780131103627', title: 'The C Programming Language', author: 'Brian W. Kernighan and Dennis M. Ritchie', category: 'Computer Science', totalCopies: 5, availableCopies: 5 } });
  await prisma.hostel.upsert({ where: { name: 'Sample Boys Hostel' }, update: {}, create: { name: 'Sample Boys Hostel', address: 'Sample campus address - configure locally' } });
  await prisma.transportRoute.upsert({ where: { routeCode: 'R-01' }, update: {}, create: { routeCode: 'R-01', name: 'Multan City Route', description: 'Demonstration route; stops are sample data.' } });
  const hostel = await prisma.hostel.findUniqueOrThrow({ where: { name: 'Sample Boys Hostel' } });
  const room = await prisma.hostelRoom.upsert({ where: { hostelId_roomNumber: { hostelId: hostel.id, roomNumber: 'A-101' } }, update: {}, create: { hostelId: hostel.id, roomNumber: 'A-101', capacity: 2 } });
  const activeAllocation = await prisma.hostelAllocation.findFirst({ where: { roomId: room.id, studentId: student.id, endsAt: null } });
  if (!activeAllocation) await prisma.hostelAllocation.create({ data: { roomId: room.id, studentId: student.id, startsAt: new Date('2026-09-01') } });

  const route = await prisma.transportRoute.findUniqueOrThrow({ where: { routeCode: 'R-01' } });
  await prisma.vehicle.upsert({ where: { registrationNo: 'MNA-2026' }, update: {}, create: { registrationNo: 'MNA-2026', name: 'Campus Shuttle 01', capacity: 24, routeId: route.id } });
  await prisma.transportRegistration.upsert({ where: { routeId_studentId: { routeId: route.id, studentId: student.id } }, update: {}, create: { routeId: route.id, studentId: student.id } });

  for (const grade of [
    { grade: 'A+', minPercentage: 90, maxPercentage: 100, gradePoints: 4.0 },
    { grade: 'A', minPercentage: 85, maxPercentage: 89.99, gradePoints: 4.0 },
    { grade: 'B', minPercentage: 75, maxPercentage: 84.99, gradePoints: 3.5 },
    { grade: 'C', minPercentage: 65, maxPercentage: 74.99, gradePoints: 3.0 },
    { grade: 'D', minPercentage: 50, maxPercentage: 64.99, gradePoints: 2.0 },
    { grade: 'F', minPercentage: 0, maxPercentage: 49.99, gradePoints: 0 }
  ]) await prisma.gradingScale.upsert({ where: { grade: grade.grade }, update: {}, create: grade });

  const event = await prisma.academicEvent.findFirst({ where: { sessionId: session.id, title: 'Orientation Week' } });
  if (!event) await prisma.academicEvent.create({ data: { sessionId: session.id, title: 'Orientation Week', details: 'Demonstration calendar item. Confirm official dates before use.', eventType: 'ACADEMIC', startsAt: new Date('2026-09-01'), endsAt: new Date('2026-09-05') } });

  const assignment = await prisma.assignment.findFirst({ where: { courseId: courses[0].id, title: 'Getting Started' } });
  if (!assignment) await prisma.assignment.create({ data: { courseId: courses[0].id, semesterId: semester1.id, sectionId: sectionA.id, title: 'Getting Started', description: 'A sample assignment record for portal demonstration.', dueAt: new Date('2027-01-05'), marks: 10 } });
  else await prisma.assignment.update({ where: { id: assignment.id }, data: { semesterId: semester1.id, sectionId: sectionA.id } });

  const assessment = await prisma.admissionAssessment.findFirst({ where: { applicationId: demoApplication.id, assessmentType: 'INTERVIEW' } });
  if (!assessment) await prisma.admissionAssessment.create({ data: { applicationId: demoApplication.id, assessmentType: 'INTERVIEW', scheduledAt: new Date('2027-01-08T10:00:00.000Z'), maxScore: 100, outcome: 'SCHEDULED', remarks: 'Sample interview schedule; not an official university appointment.' } });

  const meritList = await prisma.meritList.upsert({ where: { programId_academicSessionId_title: { programId: bsCs.id, academicSessionId: session.id, title: 'Sample First Merit List' } }, update: {}, create: { title: 'Sample First Merit List', programId: bsCs.id, academicSessionId: session.id, isPublished: false } });
  await prisma.meritListEntry.upsert({ where: { applicationId: demoApplication.id }, update: {}, create: { meritListId: meritList.id, applicationId: demoApplication.id, rank: 1, aggregateScore: 85.5, isOffered: false } });

  const scholarship = await prisma.scholarship.findFirst({ where: { studentId: student.id, title: 'Merit Scholarship (Demo)' } });
  if (!scholarship) await prisma.scholarship.create({ data: { studentId: student.id, title: 'Merit Scholarship (Demo)', percentage: 10, startsAt: new Date('2026-09-01'), endsAt: new Date('2027-06-30') } });

  const book = await prisma.libraryBook.findUniqueOrThrow({ where: { isbn: '9780131103627' } });
  const bookIssue = await prisma.bookIssue.findFirst({ where: { bookId: book.id, studentId: student.id, returnedAt: null } });
  if (!bookIssue && book.availableCopies > 0) {
    await prisma.$transaction(async tx => {
      await tx.bookIssue.create({ data: { bookId: book.id, studentId: student.id, dueAt: new Date('2027-01-15') } });
      await tx.libraryBook.update({ where: { id: book.id }, data: { availableCopies: { decrement: 1 } } });
    });
  }

  await prisma.notification.upsert({ where: { id: 'demo-notification-1' }, update: {}, create: { id: 'demo-notification-1', userId: studentUser.id, title: 'Portal account ready', message: 'Your student demo account is ready to explore.' } });

  console.log(`Seed completed. Demo password for all demo accounts: ${DEMO_PASSWORD}`);
  console.log(`Created/verified ${accounts.length} demo accounts and core academic records.`);
  void semester2;
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
