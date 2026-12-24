import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { writeAudit } from '../lib/audit.js';
import { requireRoles } from '../middleware/auth.js';

const router = Router();
const roles = ['SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'ADMISSION_OFFICER', 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT', 'APPLICANT', 'ACCOUNTANT'] as const;
router.use(requireRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'));

router.get('/registrations', async (req, res, next) => {
  try {
    const status = String(req.query.status ?? 'PENDING');
    const requests = await prisma.registrationRequest.findMany({ where: ['PENDING','APPROVED','REJECTED'].includes(status) ? { status: status as any } : {}, include: { user: { select: { id: true, fullName: true, email: true, contactEmail: true, createdAt: true } }, reviewer: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
    const departments = await prisma.department.findMany({ select: { id: true, name: true, code: true } });
    const programs = await prisma.program.findMany({ select: { id: true, name: true, code: true, departmentId: true } });
    const sections = await prisma.section.findMany({ select: { id: true, name: true, batchStartYear: true, batchEndYear: true, programId: true } });
    return res.json({ data: requests, departments, programs, sections });
  } catch (error) { next(error); }
});

router.get('/registrations/:id/photo', async (req, res, next) => {
  try {
    const registration = await prisma.registrationRequest.findUnique({ where: { id: req.params.id }, select: { details: true } });
    const relative = (registration?.details as any)?.photoPath;
    if (typeof relative !== 'string') return res.status(404).json({ message: 'No profile photograph was provided.' });
    const root = path.resolve(process.cwd(), 'uploads', 'profiles');
    const file = path.resolve(process.cwd(), relative);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.status(404).json({ message: 'Photograph is unavailable.' });
    res.type('image/jpeg').setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(file);
  } catch (error) { next(error); }
});

router.patch('/registrations/:id/decision', async (req, res, next) => {
  try {
    const input = z.object({
      decision: z.enum(['APPROVE','REJECT']), reviewNote: z.string().max(1000).optional(),
      studentNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(),
      registrationNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(), programId: z.string().optional(), sectionId: z.string().nullable().optional(), admissionDate: z.string().datetime().optional(),
      employeeNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(), designation: z.string().max(120).optional(), departmentIds: z.array(z.string()).optional()
    }).parse(req.body);
    const request = await prisma.registrationRequest.findUnique({ where: { id: req.params.id }, include: { user: { include: { applicant: true } } } });
    if (!request) return res.status(404).json({ message: 'Registration request not found.' });
    if (request.status !== 'PENDING') return res.status(409).json({ message: 'This registration has already been reviewed.' });
    const details = request.details as any;
    if (input.decision === 'REJECT') {
      await prisma.$transaction(async tx => {
        await tx.user.update({ where: { id: request.userId }, data: { isActive: false } });
        await tx.registrationRequest.update({ where: { id: request.id }, data: { status: 'REJECTED', reviewNote: input.reviewNote ?? null, reviewerId: req.authUser!.id, reviewedAt: new Date() } });
      });
      return res.json({ message: 'Registration rejected. The account remains unable to sign in.' });
    }
    if (request.type === 'APPLICANT') {
      await prisma.$transaction(async tx => {
        await tx.user.update({ where: { id: request.userId }, data: { role: 'APPLICANT', isActive: true } });
        await tx.registrationRequest.update({ where: { id: request.id }, data: { status: 'APPROVED', reviewNote: input.reviewNote ?? null, reviewerId: req.authUser!.id, reviewedAt: new Date() } });
      });
      return res.json({ message: 'Applicant account approved. The applicant can now sign in with the contact email they supplied.' });
    }
    if (request.type === 'STUDENT') {
      const programId = input.programId ?? details.programId;
      const program = await prisma.program.findUnique({ where: { id: programId } });
      const registrationNo = input.registrationNo;
      const studentNo = input.studentNo ?? registrationNo;
      const admissionDate = input.admissionDate ? new Date(input.admissionDate) : new Date();
      if (!program || !registrationNo || !studentNo) return res.status(400).json({ message: 'Select the approved degree programme and assign a student number and registration number.' });
      if (input.sectionId) {
        const section = await prisma.section.findUnique({ where: { id: input.sectionId } });
        if (!section || section.programId !== program.id || section.batchStartYear !== admissionDate.getUTCFullYear()) return res.status(400).json({ message: 'The selected section must match the approved programme and admission batch.' });
      }
      const email = `${registrationNo.toLowerCase().replace(/[^a-z0-9.-]/g, '')}@undergrad.nfciet.edu.pk`;
      await prisma.$transaction(async tx => {
        await tx.user.update({ where: { id: request.userId }, data: { role: 'STUDENT', email, isActive: true } });
        if (request.user.applicant) await tx.applicant.delete({ where: { id: request.user.applicant.id } });
        const student = await tx.student.create({ data: { userId: request.userId, studentNo, registrationNo, departmentId: program.departmentId, programId: program.id, sectionId: input.sectionId ?? null, admissionDate, phone: details.phone, contactEmail: request.user.contactEmail, address: details.address || null, guardianName: details.guardianName || null, guardianPhone: details.guardianPhone || null, dateOfBirth: details.dateOfBirth ? new Date(details.dateOfBirth) : null, photoPath: details.photoPath || null } });
        await tx.studentIdCard.create({ data: { studentId: student.id, cardNo: `NFC-STU-${admissionDate.getUTCFullYear()}-${randomUUID().slice(0,8).toUpperCase()}`, verificationToken: randomBytes(32).toString('hex') } });
        await tx.registrationRequest.update({ where: { id: request.id }, data: { status: 'APPROVED', reviewNote: input.reviewNote ?? null, reviewerId: req.authUser!.id, reviewedAt: new Date() } });
      });
    } else {
      const departmentIds: string[] = [...new Set<string>((input.departmentIds ?? details.departmentIds ?? []) as string[])];
      const employeeNo = input.employeeNo;
      const departments = await prisma.department.findMany({ where: { id: { in: departmentIds } }, select: { id: true } });
      if (!employeeNo || !departmentIds.length || departments.length !== departmentIds.length) return res.status(400).json({ message: 'Assign an employee number and at least one valid department.' });
      const email = `${employeeNo.toLowerCase().replace(/[^a-z0-9.-]/g, '')}@faculty.nfciet.edu.pk`;
      await prisma.$transaction(async tx => {
        await tx.user.update({ where: { id: request.userId }, data: { role: 'FACULTY', email, isActive: true } });
        if (request.user.applicant) await tx.applicant.delete({ where: { id: request.user.applicant.id } });
        const faculty = await tx.faculty.create({ data: { userId: request.userId, employeeNo, departmentId: departmentIds[0], designation: input.designation ?? 'Faculty / Teacher', qualifications: details.qualifications, specialization: details.specialization, experienceYears: details.experienceYears, phone: details.phone, address: details.address || null, photoPath: details.photoPath || null } });
        await tx.facultyDepartment.createMany({ data: departmentIds.map(departmentId => ({ facultyId: faculty.id, departmentId })) });
        await tx.registrationRequest.update({ where: { id: request.id }, data: { status: 'APPROVED', reviewNote: input.reviewNote ?? null, reviewerId: req.authUser!.id, reviewedAt: new Date() } });
      });
    }
    return res.json({ message: 'Registration approved. The institutional account and profile are now active.' });
  } catch (error) { next(error); }
});

router.patch('/students/:id/id-card', async (req, res, next) => {
  try {
    const { action } = z.object({ action: z.enum(['REISSUE','REVOKE']) }).parse(req.body);
    const student = await prisma.student.findUnique({ where: { id: req.params.id }, include: { user: true, idCard: true } });
    if (!student || student.user.role !== 'STUDENT') return res.status(404).json({ message: 'Student not found.' });
    if (action === 'REVOKE') {
      if (student.idCard) await prisma.studentIdCard.update({ where: { studentId: student.id }, data: { revokedAt: new Date(), updatedAt: new Date() } });
      return res.json({ message: 'Student ID card revoked.' });
    }
    if (!student.user.isActive || student.status !== 'ACTIVE') return res.status(409).json({ message: 'Only active, approved students can receive an official card.' });
    const cardNo = `NFC-STU-${student.admissionDate.getUTCFullYear()}-${randomUUID().slice(0,8).toUpperCase()}`;
    const card = student.idCard
      ? await prisma.studentIdCard.update({ where: { studentId: student.id }, data: { cardNo, verificationToken: randomBytes(32).toString('hex'), issuedAt: new Date(), updatedAt: new Date(), revokedAt: null } })
      : await prisma.studentIdCard.create({ data: { studentId: student.id, cardNo, verificationToken: randomBytes(32).toString('hex') } });
    return res.json({ message: 'A new student ID card was issued.', cardNo: card.cardNo });
  } catch (error) { next(error); }
});

router.get('/users', async (req, res, next) => {
  try {
    const search = String(req.query.search ?? '').trim();
    const where = search ? { OR: [{ fullName: { contains: search, mode: 'insensitive' as const } }, { email: { contains: search, mode: 'insensitive' as const } }] } : {};
    const users = await prisma.user.findMany({ where, select: { id: true, fullName: true, email: true, contactEmail: true, role: true, isActive: true, createdAt: true, student: { select: { id: true, studentNo: true, registrationNo: true, departmentId: true, programId: true, sectionId: true, admissionDate: true, currentSemester: true, status: true, phone: true, contactEmail: true, address: true, dateOfBirth: true, guardianName: true, guardianPhone: true, photoPath: true } }, faculty: { select: { id: true, employeeNo: true, departmentId: true, designation: true, phone: true, address: true, qualifications: true, specialization: true, experienceYears: true, photoPath: true, departments: { select: { departmentId: true } } } } }, orderBy: { createdAt: 'desc' }, take: 100 });
    return res.json({ data: users });
  } catch (error) { next(error); }
});

router.post('/users', async (req, res, next) => {
  try {
    const input = z.object({
      fullName: z.string().trim().min(2).max(100),
      email: z.preprocess(value => value === '' ? undefined : value, z.string().email().transform(value => value.toLowerCase()).optional()),
      password: z.string().min(8).max(100),
      role: z.enum(roles),
      departmentId: z.string().optional(),
      programId: z.string().optional(),
      studentNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(),
      registrationNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(),
      sectionId: z.string().optional(),
      admissionDate: z.string().datetime().optional(),
      employeeNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(),
      designation: z.string().optional()
    }).parse(req.body);
    if (input.role === 'SUPER_ADMIN' && req.authUser!.role !== 'SUPER_ADMIN') return res.status(403).json({ message: 'Only a Super Admin can create another Super Admin account.' });
    if (input.role === 'STUDENT') {
      const program = input.programId ? await prisma.program.findUnique({ where: { id: input.programId }, select: { departmentId: true } }) : null;
      if (!input.departmentId || !input.programId || !program || program.departmentId !== input.departmentId) return res.status(400).json({ message: 'Choose a valid programme that belongs to the selected department.' });
      if (input.sectionId) {
        const section = await prisma.section.findUnique({ where: { id: input.sectionId } });
        if (!section || section.programId !== input.programId) return res.status(400).json({ message: 'Choose a section belonging to the selected programme.' });
        const admissionYear = input.admissionDate ? new Date(input.admissionDate).getUTCFullYear() : new Date().getUTCFullYear();
        if (section.batchStartYear !== admissionYear) return res.status(400).json({ message: 'The section batch must match the student admission year.' });
      }
    }
    const passwordHash = await bcrypt.hash(input.password, 12);
    let accountEmail = input.email;
    const generatedStudentNo = input.studentNo || input.registrationNo || `NFC-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const generatedEmployeeNo = input.employeeNo || `EMP-${randomUUID().slice(0, 8).toUpperCase()}`;
    if (input.role === 'STUDENT') {
      accountEmail = `${(input.registrationNo || generatedStudentNo).toLowerCase().replace(/[^a-z0-9.-]/g, '')}@undergrad.nfciet.edu.pk`;
    } else if (input.role === 'FACULTY' || input.role === 'DEPARTMENT_HEAD') {
      accountEmail = `${generatedEmployeeNo.toLowerCase().replace(/[^a-z0-9.-]/g, '')}@faculty.nfciet.edu.pk`;
    }
    if (!accountEmail) return res.status(400).json({ message: 'An email address is required for this account.' });
    const createData: any = { fullName: input.fullName, email: accountEmail, passwordHash, role: input.role };
    if (input.role === 'APPLICANT') createData.applicant = { create: {} };
    if (input.role === 'STUDENT') {
      if (!input.departmentId || !input.programId) return res.status(400).json({ message: 'Department and programme are required for a student account.' });
      createData.student = { create: { studentNo: generatedStudentNo, registrationNo: input.registrationNo || generatedStudentNo, departmentId: input.departmentId, programId: input.programId, sectionId: input.sectionId, admissionDate: input.admissionDate ? new Date(input.admissionDate) : undefined } };
    }
    if (input.role === 'FACULTY' || input.role === 'DEPARTMENT_HEAD') {
      if (!input.departmentId) return res.status(400).json({ message: 'Department is required for a faculty account.' });
      createData.faculty = { create: { employeeNo: generatedEmployeeNo, departmentId: input.departmentId, designation: input.designation || (input.role === 'DEPARTMENT_HEAD' ? 'Department Head' : 'Faculty'), departments: { create: [{ departmentId: input.departmentId }] } } };
    }
    const user = await prisma.user.create({ data: createData, select: { id: true, fullName: true, email: true, role: true, isActive: true, createdAt: true } });
    await writeAudit(req.authUser!.id, 'CREATE_USER', 'User', user.id, { role: user.role }, req.ip);
    return res.status(201).json({ data: user });
  } catch (error) { next(error); }
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    const input = z.object({
      isActive: z.boolean().optional(), fullName: z.string().trim().min(2).max(100).optional(),
      studentNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(), registrationNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(),
      departmentId: z.string().optional(), programId: z.string().optional(), sectionId: z.string().nullable().optional(),
      admissionDate: z.string().datetime().optional(),
      contactEmail: z.string().email().nullable().optional(), address: z.string().max(300).nullable().optional(), guardianName: z.string().max(120).nullable().optional(), guardianPhone: z.string().max(40).nullable().optional(), dateOfBirth: z.string().datetime().nullable().optional(),
      currentSemester: z.number().int().min(1).max(20).optional(), studentStatus: z.string().min(1).max(30).optional(),
      employeeNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(), designation: z.string().max(120).nullable().optional(), phone: z.string().max(40).nullable().optional(), departmentIds: z.array(z.string().min(1)).min(1).max(10).optional(), qualifications: z.string().max(500).nullable().optional(), specialization: z.string().max(160).nullable().optional(), experienceYears: z.number().int().min(0).max(60).nullable().optional()
    }).strict().refine(value => Object.keys(value).length > 0).parse(req.body);
    if (req.params.id === req.authUser!.id && input.isActive === false) return res.status(400).json({ message: 'You cannot deactivate your own account.' });
    const target = await prisma.user.findUnique({ where: { id: req.params.id }, include: { student: true, faculty: true } });
    if (!target) return res.status(404).json({ message: 'User not found.' });
    if (req.authUser!.role !== 'SUPER_ADMIN' && target.role === 'SUPER_ADMIN') return res.status(403).json({ message: 'Only a Super Admin can modify Super Admin accounts.' });
    const studentKeys = ['studentNo','registrationNo','departmentId','programId','sectionId','currentSemester','studentStatus','phone','contactEmail','address','guardianName','guardianPhone','dateOfBirth'];
    const facultyKeys = ['employeeNo','departmentId','designation','phone','departmentIds','contactEmail','address','qualifications','specialization','experienceYears'];
    if (studentKeys.some(key => key in input) && !target.student && target.role === 'STUDENT') return res.status(400).json({ message: 'This account does not have a student profile.' });
    if (facultyKeys.some(key => key in input) && !target.faculty && ['FACULTY','DEPARTMENT_HEAD'].includes(target.role)) return res.status(400).json({ message: 'This account does not have a faculty profile.' });
    if (target.student && studentKeys.some(key => key in input)) {
      const departmentId = input.departmentId ?? target.student.departmentId;
      const programId = input.programId ?? target.student.programId;
      const program = await prisma.program.findUnique({ where: { id: programId } });
      if (!program || program.departmentId !== departmentId) return res.status(400).json({ message: 'The degree programme must belong to the selected department.' });
      if (input.sectionId) {
        const section = await prisma.section.findUnique({ where: { id: input.sectionId } });
        if (!section || section.programId !== programId) return res.status(400).json({ message: 'The student must be assigned to a section in their degree programme.' });
        const entryDate = input.admissionDate ? new Date(input.admissionDate) : target.student.admissionDate;
        if (section.batchStartYear !== entryDate.getUTCFullYear()) return res.status(400).json({ message: 'The section batch must match the student admission year.' });
      }
    }
    const userData: any = { ...(input.fullName !== undefined ? { fullName: input.fullName } : {}), ...(input.isActive !== undefined ? { isActive: input.isActive } : {}), ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}) };
    if (input.studentStatus === 'ACTIVE') userData.isActive = true;
    if (['INACTIVE', 'ARCHIVED', 'SUSPENDED'].includes(input.studentStatus ?? '')) userData.isActive = false;
    if (target.student && input.registrationNo) userData.email = `${input.registrationNo.toLowerCase().replace(/[^a-z0-9.-]/g, '')}@undergrad.nfciet.edu.pk`;
    const studentData: any = Object.fromEntries(Object.entries({ studentNo: input.studentNo, registrationNo: input.registrationNo, departmentId: input.departmentId, programId: input.programId, sectionId: input.sectionId, admissionDate: input.admissionDate ? new Date(input.admissionDate) : undefined, currentSemester: input.currentSemester, status: input.studentStatus, phone: input.phone, contactEmail: input.contactEmail, address: input.address, guardianName: input.guardianName, guardianPhone: input.guardianPhone, dateOfBirth: input.dateOfBirth === null ? null : input.dateOfBirth ? new Date(input.dateOfBirth) : undefined }).filter(([, value]) => value !== undefined));
    const facultyDepartmentIds = input.departmentIds ?? (input.departmentId ? [input.departmentId] : undefined);
    if (target.faculty && facultyDepartmentIds) {
      const departments = await prisma.department.findMany({ where: { id: { in: [...new Set(facultyDepartmentIds)] } }, select: { id: true } });
      if (departments.length !== new Set(facultyDepartmentIds).size) return res.status(400).json({ message: 'Choose valid faculty departments.' });
    }
    const facultyData: any = Object.fromEntries(Object.entries({ employeeNo: input.employeeNo, departmentId: facultyDepartmentIds?.[0] ?? input.departmentId, designation: input.designation, phone: input.phone, address: input.address, qualifications: input.qualifications, specialization: input.specialization, experienceYears: input.experienceYears }).filter(([, value]) => value !== undefined));
    if (target.faculty && input.employeeNo) userData.email = `${input.employeeNo.toLowerCase().replace(/[^a-z0-9.-]/g, '')}@faculty.nfciet.edu.pk`;
    const user = await prisma.$transaction(async tx => {
      if (target.student && Object.keys(studentData).length) await tx.student.update({ where: { id: target.student!.id }, data: studentData });
      if (target.faculty && Object.keys(facultyData).length) await tx.faculty.update({ where: { id: target.faculty!.id }, data: facultyData });
      if (target.faculty && facultyDepartmentIds) {
        const departmentIds = [...new Set(facultyDepartmentIds)];
        await tx.facultyDepartment.deleteMany({ where: { facultyId: target.faculty.id } });
        await tx.facultyDepartment.createMany({ data: departmentIds.map(departmentId => ({ facultyId: target.faculty!.id, departmentId })) });
      }
      if (target.student && (Object.keys(studentData).length || input.fullName !== undefined)) await tx.studentIdCard.updateMany({ where: { studentId: target.student.id }, data: { updatedAt: new Date() } });
      return tx.user.update({ where: { id: req.params.id }, data: userData, select: { id: true, fullName: true, email: true, role: true, isActive: true, createdAt: true } });
    });
    await writeAudit(req.authUser!.id, 'UPDATE_USER', 'User', user.id, { ...input, passwordHash: undefined }, req.ip);
    return res.json({ data: user });
  } catch (error) { next(error); }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.authUser!.id) return res.status(400).json({ message: 'You cannot permanently delete your own account.' });
    const target = await prisma.user.findUnique({ where: { id: req.params.id }, include: { student: true } });
    if (!target) return res.status(404).json({ message: 'User not found.' });
    if (req.authUser!.role !== 'SUPER_ADMIN' && target.role === 'SUPER_ADMIN') return res.status(403).json({ message: 'Only a Super Admin can permanently delete a Super Admin account.' });
    await prisma.user.delete({ where: { id: target.id } });
    await writeAudit(req.authUser!.id, 'PERMANENT_DELETE_USER', 'User', target.id, { role: target.role, studentRecordsDeleted: Boolean(target.student) }, req.ip);
    return res.json({ message: 'Account permanently deleted. Related records governed by database cascade rules were deleted as well.' });
  } catch (error) { next(error); }
});

export default router;
