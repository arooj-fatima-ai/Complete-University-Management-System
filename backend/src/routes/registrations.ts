import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

const router = Router();
const photoRoot = path.resolve(process.cwd(), 'uploads', 'profiles');
fs.mkdirSync(photoRoot, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({ destination: (_req, _file, cb) => cb(null, photoRoot), filename: (_req, _file, cb) => cb(null, `${randomUUID()}.jpg`) }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => file.mimetype === 'image/jpeg' ? cb(null, true) : cb(new Error('Profile photos must be JPG or JPEG images.'))
});

router.post('/', upload.single('photo'), async (req, res, next) => {
  try {
    const type = z.enum(['STUDENT', 'FACULTY', 'APPLICANT']).parse(req.body.type);
    const common = z.object({
      fullName: z.string().trim().min(2).max(100),
      phone: z.string().trim().min(5).max(40), password: z.string().min(8).max(100), address: z.string().trim().max(300).optional().default('')
    });
    const photoPath = req.file ? path.relative(process.cwd(), req.file.path) : null;
    if (req.file) {
      const signature = Buffer.alloc(3);
      const fd = fs.openSync(req.file.path, 'r');
      try { fs.readSync(fd, signature, 0, 3, 0); } finally { fs.closeSync(fd); }
      if (signature[0] !== 0xff || signature[1] !== 0xd8 || signature[2] !== 0xff) throw new Error('The uploaded profile photo is not a valid JPEG image.');
    }

    if (type === 'APPLICANT') {
      const input = common.extend({ email: z.string().trim().email().transform(value => value.toLowerCase()) }).parse(req.body);
      if (await prisma.user.findFirst({ where: { OR: [{ email: input.email }, { contactEmail: input.email }] } })) { if (req.file) fs.unlinkSync(req.file.path); return res.status(409).json({ message: 'An account already uses that email address.' }); }
      const user = await prisma.$transaction(async tx => {
        const created = await tx.user.create({ data: { fullName: input.fullName, email: input.email, contactEmail: input.email, passwordHash: await bcrypt.hash(input.password, 12), role: 'APPLICANT', isActive: false, applicant: { create: { phone: input.phone, address: input.address } } }, select: { id: true, fullName: true } });
        await tx.registrationRequest.create({ data: { userId: created.id, type: 'APPLICANT', details: { phone: input.phone, address: input.address } } });
        return created;
      });
      return res.status(201).json({ message: 'Applicant registration submitted for administrator review. Sign-in is enabled after approval.', data: { id: user.id, fullName: user.fullName, type, status: 'PENDING' } });
    }

    const input = type === 'STUDENT'
      ? common.extend({ programId: z.string().min(1), guardianName: z.string().trim().max(120).optional().default(''), guardianPhone: z.string().trim().max(40).optional().default(''), dateOfBirth: z.string().optional().refine(value => !value || !Number.isNaN(Date.parse(value)), 'Use a valid date of birth.') }).parse(req.body)
      : common.extend({ departmentIds: z.preprocess(value => { try { return typeof value === 'string' ? JSON.parse(value) : value; } catch { return []; } }, z.array(z.string().min(1)).min(1).max(10)), qualifications: z.string().trim().min(2).max(500), specialization: z.string().trim().min(2).max(160), experienceYears: z.coerce.number().int().min(0).max(60) }).parse(req.body);
    const email = `pending-${randomUUID()}@pending.nfciet.edu.pk`;
    let requestDetails: Record<string, unknown>;
    if (type === 'STUDENT') {
      const studentInput = input as z.infer<typeof common> & { programId: string; guardianName: string; guardianPhone: string; dateOfBirth?: string };
      const program = await prisma.program.findUnique({ where: { id: studentInput.programId }, select: { id: true, departmentId: true } });
      if (!program) { if (req.file) fs.unlinkSync(req.file.path); return res.status(400).json({ message: 'Select a valid degree programme.' }); }
      requestDetails = { phone: studentInput.phone, address: studentInput.address, programId: program.id, departmentId: program.departmentId, guardianName: studentInput.guardianName, guardianPhone: studentInput.guardianPhone, dateOfBirth: studentInput.dateOfBirth || null, photoPath };
    } else {
      const facultyInput = input as z.infer<typeof common> & { departmentIds: string[]; qualifications: string; specialization: string; experienceYears: number };
      const departments = await prisma.department.findMany({ where: { id: { in: facultyInput.departmentIds } }, select: { id: true } });
      if (departments.length !== new Set(facultyInput.departmentIds).size) { if (req.file) fs.unlinkSync(req.file.path); return res.status(400).json({ message: 'Select valid departments.' }); }
      requestDetails = { phone: facultyInput.phone, address: facultyInput.address, departmentIds: facultyInput.departmentIds, qualifications: facultyInput.qualifications, specialization: facultyInput.specialization, experienceYears: facultyInput.experienceYears, photoPath };
    }
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.$transaction(async tx => {
      const created = await tx.user.create({ data: { fullName: input.fullName, email, passwordHash, role: 'APPLICANT', isActive: false, applicant: { create: { phone: input.phone, address: input.address } } }, select: { id: true, fullName: true } });
      await tx.registrationRequest.create({ data: { userId: created.id, type, details: requestDetails as any } });
      return created;
    });
    return res.status(201).json({ message: 'Registration submitted for administrator review. An institutional login email will be created and provided after approval.', data: { id: user.id, fullName: user.fullName, type, status: 'PENDING' } });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    return next(error);
  }
});

export default router;
