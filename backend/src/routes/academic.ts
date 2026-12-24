import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { writeAudit } from '../lib/audit.js';

const router = Router();
const manager = (role: string) => ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'].includes(role);

async function canManageAllocation(actor: Express.Request['authUser'], courseId: string, semesterId: string, sectionId: string) {
  if (!actor) return false;
  if (manager(actor.role)) return true;
  const [course, section] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { departmentId: true } }),
    prisma.section.findUnique({ where: { id: sectionId }, select: { program: { select: { departmentId: true } } } })
  ]);
  if (!course || !section || course.departmentId !== section.program.departmentId) return false;
  if (actor.role === 'DEPARTMENT_HEAD') return course.departmentId === actor.departmentId;
  return actor.role === 'FACULTY' && Boolean(actor.facultyId && await prisma.courseAllocation.findUnique({ where: { courseId_semesterId_sectionId: { courseId, semesterId, sectionId } }, select: { facultyId: true } }).then(row => row?.facultyId === actor.facultyId));
}

router.get('/attendance/roster', async (req, res, next) => {
  try {
    const parsed = z.object({ courseId: z.string().min(1), semesterId: z.string().min(1), sectionId: z.string().min(1), date: z.string().optional() }).safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ message: 'Select a course, semester and section.' });
    const { courseId, semesterId, sectionId, date } = parsed.data;
    if (!await canManageAllocation(req.authUser, courseId, semesterId, sectionId)) return res.status(403).json({ message: 'You are not assigned to this course section.' });
    const where: any = { courseId, semesterId, sectionId, student: { sectionId } };
    const registrations = await prisma.courseRegistration.findMany({ where, include: { student: { include: { user: { select: { fullName: true, email: true } } } }, attendance: date ? { where: { date: new Date(`${date}T00:00:00.000Z`) } } : false }, orderBy: { student: { user: { fullName: 'asc' } } } });
    return res.json({ data: registrations });
  } catch (error) { next(error); }
});

router.post('/attendance/section', async (req, res, next) => {
  try {
    const input = z.object({ courseId: z.string().min(1), semesterId: z.string().min(1), sectionId: z.string().min(1), date: z.string().datetime(), records: z.array(z.object({ studentId: z.string().min(1), status: z.enum(['PRESENT', 'ABSENT', 'LEAVE']) })).min(1).max(500) }).parse(req.body);
    if (!await canManageAllocation(req.authUser, input.courseId, input.semesterId, input.sectionId)) return res.status(403).json({ message: 'You are not assigned to this course section.' });
    const day = new Date(input.date); day.setUTCHours(0, 0, 0, 0);
    const ids = [...new Set(input.records.map(record => record.studentId))];
    if (ids.length !== input.records.length) return res.status(400).json({ message: 'Each student may only appear once in an attendance submission.' });
    const enrolled = await prisma.courseRegistration.findMany({ where: { studentId: { in: ids }, courseId: input.courseId, semesterId: input.semesterId, sectionId: input.sectionId, student: { sectionId: input.sectionId } }, select: { id: true, studentId: true } });
    if (enrolled.length !== ids.length) return res.status(400).json({ message: 'Every student must be enrolled in this course, semester and section.' });
    const allocation = await prisma.courseAllocation.findUnique({ where: { courseId_semesterId_sectionId: { courseId: input.courseId, semesterId: input.semesterId, sectionId: input.sectionId } } });
    const markerId = req.authUser!.facultyId ?? allocation?.facultyId;
    if (!markerId) return res.status(400).json({ message: 'Assign a faculty member to this course section before recording attendance.' });
    const saved = await prisma.$transaction(input.records.map(record => {
      const registration = enrolled.find(item => item.studentId === record.studentId)!;
      return prisma.attendance.upsert({ where: { courseRegistrationId_date: { courseRegistrationId: registration.id, date: day } }, create: { courseRegistrationId: registration.id, date: day, status: record.status, markedById: markerId }, update: { status: record.status, markedById: markerId } });
    }));
    await writeAudit(req.authUser!.id, 'MARK_SECTION_ATTENDANCE', 'Attendance', undefined, { courseId: input.courseId, semesterId: input.semesterId, sectionId: input.sectionId, date: day.toISOString(), count: saved.length }, req.ip);
    return res.json({ data: saved, message: `Saved attendance for ${saved.length} students.` });
  } catch (error) { next(error); }
});

router.get('/attendance/report', async (req, res, next) => {
  try {
    const parsed = z.object({ courseId: z.string().min(1), semesterId: z.string().min(1), sectionId: z.string().min(1), date: z.string().optional() }).safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ message: 'Select a course, semester and section.' });
    const { courseId, semesterId, sectionId, date } = parsed.data;
    if (!await canManageAllocation(req.authUser, courseId, semesterId, sectionId)) return res.status(403).json({ message: 'You are not assigned to this course section.' });
    const day = date ? new Date(`${date}T00:00:00.000Z`) : undefined;
    const records = await prisma.attendance.findMany({ where: { ...(day ? { date: day } : {}), registration: { courseId, semesterId, sectionId } }, include: { registration: { include: { student: { include: { user: { select: { fullName: true, email: true } } } } } }, markedBy: { include: { user: { select: { fullName: true } } } } }, orderBy: [{ date: 'desc' }, { registration: { student: { user: { fullName: 'asc' } } } }] });
    const totals = { present: records.filter(row => row.status === 'PRESENT').length, absent: records.filter(row => row.status === 'ABSENT').length, leave: records.filter(row => row.status === 'LEAVE').length };
    return res.json({ data: records, totals });
  } catch (error) { next(error); }
});

export default router;
