import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { randomBytes } from 'node:crypto';

const router = Router();
router.get('/reference-data', async (_req, res, next) => {
  try {
    const [departments, programs] = await Promise.all([
      prisma.department.findMany({ select: { id: true, name: true, code: true }, orderBy: { name: 'asc' } }),
      prisma.program.findMany({ select: { id: true, name: true, code: true, level: true, departmentId: true }, orderBy: { name: 'asc' } })
    ]);
    return res.json({ departments, programs });
  } catch (error) { next(error); }
});

router.get('/verify/student/:token', async (req, res, next) => {
  try {
    const card = await prisma.studentIdCard.findUnique({ where: { verificationToken: req.params.token }, include: { student: { include: { user: true, department: true, program: true } } } });
    if (!card || card.revokedAt || card.student.status !== 'ACTIVE' || !card.student.user.isActive || card.student.user.role !== 'STUDENT') return res.status(404).json({ valid: false, message: 'This card is invalid, inactive or revoked.' });
    return res.json({ valid: true, card: { cardNo: card.cardNo, fullName: card.student.user.fullName, registrationNo: card.student.registrationNo, department: card.student.department.name, program: card.student.program.name, issuedAt: card.issuedAt } });
  } catch (error) { next(error); }
});
router.get('/overview', async (_req, res, next) => {
  try {
    const [departments, programs, sessions, announcements] = await Promise.all([
      prisma.department.findMany({ select: { id: true, name: true, code: true, description: true }, orderBy: { name: 'asc' } }),
      prisma.program.findMany({ select: { id: true, name: true, code: true, level: true, durationSemesters: true, department: { select: { name: true } } }, orderBy: { name: 'asc' } }),
      prisma.academicSession.findMany({ where: { isActive: true }, select: { id: true, title: true, startsAt: true, endsAt: true } }),
      prisma.announcement.findMany({ where: { isPublished: true, audience: 'ALL' }, take: 5, orderBy: { publishedAt: 'desc' }, select: { id: true, title: true, body: true, publishedAt: true } })
    ]);
    return res.json({ institution: { name: 'NFC Institute of Engineering and Technology', shortName: 'NFC-IET', city: 'Multan', country: 'Pakistan' }, departments, programs, sessions, announcements });
  } catch (error) { next(error); }
});
export default router;
