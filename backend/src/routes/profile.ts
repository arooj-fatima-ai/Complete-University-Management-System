import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { makeStudentCardPdf } from '../lib/studentCardPdf.js';
import { qrSvg } from '../lib/qr.js';

const router = Router();
const photoRoot = path.resolve(process.cwd(), 'uploads', 'profiles');
fs.mkdirSync(photoRoot, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({ destination: (_req, _file, cb) => cb(null, photoRoot), filename: (_req, _file, cb) => cb(null, `${randomUUID()}.jpg`) }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => file.mimetype === 'image/jpeg' ? cb(null, true) : cb(new Error('Profile photos must be JPG or JPEG images.'))
});
const adminRoles = ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'];
const verifyImage = (filePath: string) => {
  const fd = fs.openSync(filePath, 'r'), signature = Buffer.alloc(3);
  try { fs.readSync(fd, signature, 0, 3, 0); } finally { fs.closeSync(fd); }
  return signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
};
function privatePhoto(relative: string | null | undefined) {
  if (!relative) return null;
  const file = path.resolve(process.cwd(), relative);
  return file.startsWith(photoRoot + path.sep) && fs.existsSync(file) ? file : null;
}
function verificationUrl(token: string) { return `${process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173'}/verify/${token}`; }

router.get('/', async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role === 'STUDENT' && actor.studentId) {
      const student = await prisma.student.findUnique({ where: { id: actor.studentId }, include: { user: { select: { id: true, fullName: true, email: true, contactEmail: true } }, department: true, program: true, section: true } });
      return res.json({ type: 'STUDENT', profile: student });
    }
    if (actor.role === 'FACULTY' && actor.facultyId) {
      const faculty = await prisma.faculty.findUnique({ where: { id: actor.facultyId }, include: { user: { select: { id: true, fullName: true, email: true, contactEmail: true } }, department: true, departments: { include: { department: true } } } });
      return res.json({ type: 'FACULTY', profile: faculty });
    }
    return res.status(403).json({ message: 'Only student and faculty profiles are available here.' });
  } catch (error) { next(error); }
});

router.get('/photo', async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const requestedId = String(req.query.studentId ?? '');
    let relative: string | null | undefined = null;
    if (actor.role === 'STUDENT' && actor.studentId && (!requestedId || requestedId === actor.studentId)) relative = (await prisma.student.findUnique({ where: { id: actor.studentId }, select: { photoPath: true } }))?.photoPath;
    else if (actor.role === 'FACULTY' && actor.facultyId && !requestedId) relative = (await prisma.faculty.findUnique({ where: { id: actor.facultyId }, select: { photoPath: true } }))?.photoPath;
    else if (adminRoles.includes(actor.role) && requestedId) relative = (await prisma.student.findUnique({ where: { id: requestedId }, select: { photoPath: true } }))?.photoPath;
    else return res.status(403).json({ message: 'You cannot access this profile photograph.' });
    const file = privatePhoto(relative);
    if (!file) return res.status(404).json({ message: 'No profile photograph is available.' });
    res.type('image/jpeg').setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(file);
  } catch (error) { next(error); }
});

router.patch('/', upload.single('photo'), async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (!['STUDENT','FACULTY'].includes(actor.role)) return res.status(403).json({ message: 'Only student and faculty profiles can be edited here.' });
    if (req.file && !verifyImage(req.file.path)) throw new Error('The uploaded profile photo is not a valid JPEG image.');
    const contactEmail = req.body.contactEmail === '' ? undefined : req.body.contactEmail;
    const common = { phone: z.string().trim().max(40).optional(), contactEmail: z.string().email().optional(), address: z.string().trim().max(300).optional() };
    const schema = actor.role === 'STUDENT'
      ? z.object({ ...common, guardianName: z.string().trim().max(120).optional(), guardianPhone: z.string().trim().max(40).optional(), dateOfBirth: z.string().optional() }).strict()
      : z.object({ ...common, qualifications: z.string().trim().max(500).optional(), specialization: z.string().trim().max(160).optional(), experienceYears: z.coerce.number().int().min(0).max(60).optional() }).strict();
    const data: any = schema.parse({ ...req.body, contactEmail });
    if (!Object.keys(data).length && !req.file) return res.status(400).json({ message: 'Make a profile change before saving.' });
    if (data.contactEmail && await prisma.user.findFirst({ where: { id: { not: actor.id }, OR: [{ email: data.contactEmail }, { contactEmail: data.contactEmail }] } })) return res.status(409).json({ message: 'That contact email is already used by another account.' });
    const oldProfile = actor.role === 'STUDENT' ? await prisma.student.findUniqueOrThrow({ where: { id: actor.studentId! }, select: { photoPath: true } }) : await prisma.faculty.findUniqueOrThrow({ where: { id: actor.facultyId! }, select: { photoPath: true } });
    const photoPath = req.file ? path.relative(process.cwd(), req.file.path) : undefined;
    await prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: actor.id }, data: { contactEmail: data.contactEmail ?? undefined } });
      if (actor.role === 'STUDENT') {
        const values: any = { phone: data.phone, contactEmail: data.contactEmail, address: data.address, guardianName: data.guardianName, guardianPhone: data.guardianPhone, photoPath };
        if (data.dateOfBirth) values.dateOfBirth = new Date(data.dateOfBirth);
        await tx.student.update({ where: { id: actor.studentId! }, data: values });
        await tx.studentIdCard.updateMany({ where: { studentId: actor.studentId! }, data: { updatedAt: new Date() } });
      } else {
        await tx.faculty.update({ where: { id: actor.facultyId! }, data: { phone: data.phone, address: data.address, qualifications: data.qualifications, specialization: data.specialization, experienceYears: data.experienceYears, photoPath } });
      }
    });
    if (req.file && oldProfile.photoPath && oldProfile.photoPath !== photoPath) { const oldFile = privatePhoto(oldProfile.photoPath); if (oldFile) fs.unlink(oldFile, () => {}); }
    return res.json({ message: 'Profile updated.', photoChanged: Boolean(req.file) });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    return next(error);
  }
});

async function getCard(studentId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId }, include: { user: true, department: true, program: true, section: true, idCard: true } });
  if (!student || student.user.role !== 'STUDENT' || !student.user.isActive || student.status !== 'ACTIVE') return null;
  const card = student.idCard ?? await prisma.studentIdCard.create({ data: { studentId, cardNo: `NFC-STU-${student.admissionDate.getUTCFullYear()}-${randomUUID().slice(0,8).toUpperCase()}`, verificationToken: randomBytes(32).toString('hex') } });
  if (card.revokedAt) return null;
  const start = student.admissionDate.getUTCFullYear();
  const batch = `${start}–${start + Math.max(1, Math.ceil(student.program.durationSemesters / 2)) - 1}`;
  const verifyUrl = verificationUrl(card.verificationToken);
  return { cardNo: card.cardNo, issuedAt: card.issuedAt, updatedAt: card.updatedAt, verificationToken: card.verificationToken, verifyUrl, qrSvg: qrSvg(verifyUrl), fullName: student.user.fullName, registrationNo: student.registrationNo, studentNo: student.studentNo, institutionalEmail: student.user.email, department: student.department.name, program: student.program.name, batch, section: student.section?.name ?? 'Unassigned', photoUrl: student.photoPath ? '/api/profile/photo' : null, studentId: student.id };
}

router.get('/id-card', async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const studentId = actor.role === 'STUDENT' ? actor.studentId : adminRoles.includes(actor.role) ? String(req.query.studentId ?? '') : undefined;
    if (!studentId) return res.status(403).json({ message: 'Only approved students and administrators can view ID cards.' });
    const card = await getCard(studentId);
    if (!card) return res.status(404).json({ message: 'An active, approved student account is required for an official ID card.' });
    return res.json({ card });
  } catch (error) { next(error); }
});

router.get('/id-card.pdf', async (req, res, next) => {
  try {
    const actor = req.authUser!;
    const studentId = actor.role === 'STUDENT' ? actor.studentId : adminRoles.includes(actor.role) ? String(req.query.studentId ?? '') : undefined;
    if (!studentId) return res.status(403).json({ message: 'Only approved students and administrators can download ID cards.' });
    const card = await getCard(studentId);
    if (!card) return res.status(404).json({ message: 'An active, approved student account is required for an official ID card.' });
    const profile = await prisma.student.findUnique({ where: { id: studentId }, select: { photoPath: true } });
    const file = privatePhoto(profile?.photoPath);
    const photo = file ? fs.readFileSync(file) : undefined;
    const pdf = makeStudentCardPdf({ cardNo: card.cardNo, fullName: card.fullName, registrationNo: card.registrationNo, email: card.institutionalEmail, department: card.department, program: card.program, batch: card.batch, section: card.section, verifyUrl: card.verifyUrl, photo });
    res.setHeader('Content-Type', 'application/pdf').setHeader('Content-Disposition', `attachment; filename="${card.cardNo}.pdf"`).setHeader('Cache-Control', 'private, no-store');
    return res.send(pdf);
  } catch (error) { next(error); }
});

router.post('/id-card/regenerate', async (req, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'STUDENT' || !actor.studentId) return res.status(403).json({ message: 'Students can regenerate their own active ID card.' });
    await prisma.studentIdCard.updateMany({ where: { studentId: actor.studentId, revokedAt: null }, data: { updatedAt: new Date() } });
    const card = await getCard(actor.studentId);
    if (!card) return res.status(404).json({ message: 'An active, approved student account is required for an official ID card.' });
    return res.json({ card });
  } catch (error) { next(error); }
});

export default router;
