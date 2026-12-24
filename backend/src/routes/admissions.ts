import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { writeAudit } from '../lib/audit.js';
import { requireRoles } from '../middleware/auth.js';

const router = Router();
const statusValues = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_REQUIRED', 'TEST_SCHEDULED', 'INTERVIEW_SCHEDULED', 'APPROVED', 'REJECTED', 'ADMITTED'] as const;

router.post('/apply', requireRoles('APPLICANT'), async (req, res, next) => {
  try {
    const input = z.object({
      programId: z.string().min(1),
      academicSessionId: z.string().min(1),
      personalDetails: z.record(z.unknown()),
      academicDetails: z.record(z.unknown())
    }).parse(req.body);
    const applicant = await prisma.applicant.findUnique({ where: { userId: req.authUser!.id } });
    if (!applicant) return res.status(400).json({ message: 'Applicant profile is missing.' });
    const program = await prisma.program.findUnique({ where: { id: input.programId } });
    const session = await prisma.academicSession.findUnique({ where: { id: input.academicSessionId } });
    if (!program || !session) return res.status(400).json({ message: 'Select a valid program and academic session.' });
    const applicationNo = `NFC-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const application = await prisma.admissionApplication.create({
      data: { applicationNo, applicantId: applicant.id, programId: input.programId, academicSessionId: input.academicSessionId, personalDetails: input.personalDetails as Prisma.InputJsonValue, academicDetails: input.academicDetails as Prisma.InputJsonValue, status: 'SUBMITTED', submittedAt: new Date() },
      include: { program: true, academicSession: true }
    });
    await writeAudit(req.authUser!.id, 'SUBMIT_APPLICATION', 'AdmissionApplication', application.id, undefined, req.ip);
    return res.status(201).json({ data: application });
  } catch (error) { next(error); }
});

router.get('/mine', requireRoles('APPLICANT'), async (req, res, next) => {
  try {
    const applicant = await prisma.applicant.findUnique({ where: { userId: req.authUser!.id } });
    if (!applicant) return res.json({ data: [] });
    const data = await prisma.admissionApplication.findMany({ where: { applicantId: applicant.id }, include: { program: true, academicSession: true, documents: true }, orderBy: { createdAt: 'desc' } });
    return res.json({ data });
  } catch (error) { next(error); }
});

router.patch('/:id/status', requireRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'ADMISSION_OFFICER'), async (req, res, next) => {
  try {
    const input = z.object({ status: z.enum(statusValues), remarks: z.string().max(2000).optional() }).parse(req.body);
    const application = await prisma.admissionApplication.update({
      where: { id: req.params.id },
      data: { status: input.status, remarks: input.remarks, reviewedAt: new Date() },
      include: { applicant: { include: { user: true } }, program: true }
    });
    await writeAudit(req.authUser!.id, 'UPDATE_STATUS', 'AdmissionApplication', application.id, { status: input.status }, req.ip);
    return res.json({ data: application });
  } catch (error) { next(error); }
});

router.post('/:id/convert', requireRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'ADMISSION_OFFICER'), async (req, res, next) => {
  try {
    const input = z.object({
      targetType: z.enum(['STUDENT', 'FACULTY', 'APPLICANT']).default('STUDENT'),
      departmentIds: z.array(z.string().min(1)).min(1).max(10).optional(),
      employeeNo: z.string().trim().min(1).max(60).regex(/^[a-z0-9][a-z0-9.-]*$/i).optional(),
      designation: z.string().trim().max(120).optional()
    }).parse(req.body ?? {});
    const application = await prisma.admissionApplication.findUnique({ where: { id: req.params.id }, include: { applicant: { include: { user: true } }, program: true } });
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    if (!['APPROVED', 'ADMITTED'].includes(application.status)) return res.status(400).json({ message: 'Only an approved application can be converted.' });
    if (input.targetType === 'APPLICANT') {
      if (application.applicant.user.role !== 'APPLICANT') return res.status(409).json({ message: 'This account has already been converted to another role.' });
      return res.json({ message: 'The account remains an Applicant. No role change was made.' });
    }
    if (application.applicant.user.role !== 'APPLICANT') return res.status(409).json({ message: 'This applicant has already been converted.' });
    if (input.targetType === 'FACULTY') {
      const departmentIds = [...new Set(input.departmentIds ?? [application.program.departmentId])];
      const departments = await prisma.department.findMany({ where: { id: { in: departmentIds } }, select: { id: true } });
      if (departments.length !== departmentIds.length) return res.status(400).json({ message: 'Choose valid faculty departments.' });
      const details = application.academicDetails && typeof application.academicDetails === 'object' && !Array.isArray(application.academicDetails) ? application.academicDetails as Record<string, unknown> : {};
      const employeeNo = input.employeeNo ?? `FAC-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const faculty = await prisma.$transaction(async tx => {
        const created = await tx.faculty.create({ data: { userId: application.applicant.userId, employeeNo, departmentId: departmentIds[0], designation: input.designation || 'Faculty / Teacher', qualifications: typeof details.qualification === 'string' ? details.qualification : null, departments: { create: departmentIds.map(departmentId => ({ departmentId })) } } });
        await tx.user.update({ where: { id: application.applicant.userId }, data: { role: 'FACULTY', email: `${employeeNo.toLowerCase().replace(/[^a-z0-9.-]/g, '')}@faculty.nfciet.edu.pk`, isActive: true } });
        await tx.admissionApplication.update({ where: { id: application.id }, data: { status: 'ADMITTED' } });
        return created;
      });
      await writeAudit(req.authUser!.id, 'CONVERT_APPLICANT', 'Faculty', faculty.id, { applicationId: application.id, departmentIds }, req.ip);
      return res.status(201).json({ data: faculty });
    }
    const studentNo = `NFC-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const student = await prisma.$transaction(async tx => {
      const created = await tx.student.create({ data: { userId: application.applicant.userId, studentNo, registrationNo: studentNo, departmentId: application.program.departmentId, programId: application.programId, status: 'ACTIVE' } });
      await tx.user.update({ where: { id: application.applicant.userId }, data: { role: 'STUDENT', email: `${studentNo.toLowerCase()}@undergrad.nfciet.edu.pk`, isActive: true } });
      await tx.admissionApplication.update({ where: { id: application.id }, data: { status: 'ADMITTED' } });
      return created;
    });
    await writeAudit(req.authUser!.id, 'CONVERT_APPLICANT', 'Student', student.id, { applicationId: application.id }, req.ip);
    return res.status(201).json({ data: student });
  } catch (error) { next(error); }
});

router.delete('/:id', requireRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'ADMISSION_OFFICER'), async (req, res, next) => {
  try {
    const application = await prisma.admissionApplication.findUnique({ where: { id: req.params.id }, select: { id: true, applicationNo: true, applicantId: true } });
    if (!application) return res.status(404).json({ message: 'Application not found.' });
    await prisma.admissionApplication.delete({ where: { id: application.id } });
    await writeAudit(req.authUser!.id, 'PERMANENT_DELETE', 'AdmissionApplication', application.id, { applicationNo: application.applicationNo }, req.ip);
    return res.json({ message: 'Application permanently deleted. The applicant account was not deleted.' });
  } catch (error) { next(error); }
});

export default router;
