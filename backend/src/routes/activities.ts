import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { writeAudit } from '../lib/audit.js';

const router = Router();
const root = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(root, { recursive: true });
const allowed = new Map([
  ['application/pdf', new Set(['.pdf'])], ['application/msword', new Set(['.doc'])],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', new Set(['.docx'])],
  ['image/jpeg', new Set(['.jpg', '.jpeg'])], ['image/png', new Set(['.png'])], ['image/gif', new Set(['.gif'])],
  ['text/plain', new Set(['.txt'])], ['application/vnd.ms-powerpoint', new Set(['.ppt'])],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation', new Set(['.pptx'])]
]);
const upload = multer({
  storage: multer.diskStorage({ destination: (_req, _file, cb) => cb(null, root), filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`) }),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => allowed.get(file.mimetype)?.has(path.extname(file.originalname).toLowerCase()) ? cb(null, true) : cb(new Error('Use a PDF, Word file, PowerPoint file, image or text file.'))
});
const admin = (role: string) => ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'].includes(role);

async function canTeach(actor: Express.Request['authUser'], courseId: string, semesterId: string, sectionId: string) {
  if (!actor) return false;
  const [course, allocation] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { departmentId: true } }),
    prisma.courseAllocation.findUnique({ where: { courseId_semesterId_sectionId: { courseId, semesterId, sectionId } } })
  ]);
  if (!course || !allocation) return false;
  if (admin(actor.role)) return true;
  if (actor.role === 'DEPARTMENT_HEAD') return actor.departmentId === course.departmentId;
  return actor.role === 'FACULTY' && allocation.facultyId === actor.facultyId;
}

async function canViewActivity(actor: Express.Request['authUser'], activityId: string) {
  if (!actor) return null;
  const activity = await prisma.assignment.findUnique({ where: { id: activityId }, include: { course: { select: { departmentId: true } }, section: true, semester: true } });
  if (!activity) return null;
  if (admin(actor.role)) return activity;
  if (actor.role === 'DEPARTMENT_HEAD' && actor.departmentId === activity.course.departmentId) return activity;
  if (actor.role === 'FACULTY' && activity.semesterId && activity.sectionId && await canTeach(actor, activity.courseId, activity.semesterId, activity.sectionId)) return activity;
  if (actor.role === 'STUDENT' && actor.studentId && activity.semesterId && activity.sectionId) {
    const enrollment = await prisma.courseRegistration.findFirst({ where: { studentId: actor.studentId, courseId: activity.courseId, semesterId: activity.semesterId, sectionId: activity.sectionId } });
    if (enrollment) return activity;
  }
  return null;
}

router.get('/', async (req, res, next) => {
  try {
    const role = req.authUser!.role;
    const where: any = {};
    if (role === 'STUDENT') {
      const registrations = await prisma.courseRegistration.findMany({ where: { studentId: req.authUser!.studentId, sectionId: { not: null } }, select: { courseId: true, semesterId: true, sectionId: true } });
      where.OR = registrations.map(row => ({ courseId: row.courseId, semesterId: row.semesterId, sectionId: row.sectionId }));
    } else if (role === 'FACULTY') {
      const allocations = await prisma.courseAllocation.findMany({ where: { facultyId: req.authUser!.facultyId }, select: { courseId: true, semesterId: true, sectionId: true } });
      where.OR = allocations.map(row => ({ courseId: row.courseId, semesterId: row.semesterId, sectionId: row.sectionId }));
    }
    else if (role === 'DEPARTMENT_HEAD') where.course = { departmentId: req.authUser!.departmentId };
    const list = await prisma.assignment.findMany({ where, include: { course: { select: { id: true, code: true, title: true } }, semester: { include: { session: { select: { title: true } } } }, section: { include: { program: { select: { id: true, code: true, name: true }, } } }, submissions: role === 'STUDENT' ? { where: { studentId: req.authUser!.studentId } } : true, _count: { select: { submissions: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
    return res.json({ data: list });
  } catch (error) { next(error); }
});

router.post('/', upload.single('file'), async (req, res, next) => {
  try {
    if (!['SUPER_ADMIN', 'UNIVERSITY_ADMIN', 'DEPARTMENT_HEAD', 'FACULTY'].includes(req.authUser!.role)) return res.status(403).json({ message: 'Only teaching staff can publish course activities.' });
    const input = z.object({ courseId: z.string().min(1), semesterId: z.string().min(1), sectionId: z.string().min(1), type: z.enum(['ASSIGNMENT', 'QUIZ', 'STUDY_MATERIAL', 'ANNOUNCEMENT']), title: z.string().trim().min(2).max(160), description: z.string().max(10000).optional(), dueAt: z.string().datetime().optional().or(z.literal('')), marks: z.coerce.number().positive().optional() }).parse(req.body);
    if (!await canTeach(req.authUser, input.courseId, input.semesterId, input.sectionId)) return res.status(403).json({ message: 'You are not assigned to this course, semester and section.' });
    if (['STUDY_MATERIAL', 'ANNOUNCEMENT'].includes(input.type) && !req.file && !input.description) return res.status(400).json({ message: 'Provide a description or upload a resource file.' });
    if (['ASSIGNMENT', 'QUIZ'].includes(input.type) && !input.dueAt) return res.status(400).json({ message: 'Assignments and quizzes need a deadline.' });
    const [course, section] = await Promise.all([prisma.course.findUnique({ where: { id: input.courseId }, select: { code: true, title: true } }), prisma.section.findUnique({ where: { id: input.sectionId }, select: { name: true } })]);
    const activity = await prisma.assignment.create({ data: { courseId: input.courseId, semesterId: input.semesterId, sectionId: input.sectionId, type: input.type, title: input.title, description: input.description, dueAt: input.dueAt ? new Date(input.dueAt) : null, marks: input.marks, filePath: req.file ? path.relative(process.cwd(), req.file.path) : null, fileName: req.file?.originalname, mimeType: req.file?.mimetype, sizeBytes: req.file?.size }, include: { course: { select: { code: true, title: true } }, semester: { include: { session: { select: { title: true } } } }, section: true } });
    const registrations = await prisma.courseRegistration.findMany({ where: { courseId: input.courseId, semesterId: input.semesterId, sectionId: input.sectionId, student: { sectionId: input.sectionId } }, select: { student: { select: { userId: true } } } });
    const recipients = [...new Set(registrations.map(row => row.student.userId))];
    if (recipients.length) await prisma.notification.createMany({ data: recipients.map(userId => ({ userId, title: `${input.type.replace('_', ' ')}: ${activity.title}`, message: `${course?.code} ${course?.title} · ${req.authUser!.fullName} · Section ${section?.name}`, link: `/portal/assignments?activity=${activity.id}` })) });
    await writeAudit(req.authUser!.id, 'PUBLISH_COURSE_ACTIVITY', 'Assignment', activity.id, { type: input.type, courseId: input.courseId, sectionId: input.sectionId, notified: recipients.length }, req.ip);
    return res.status(201).json({ data: activity });
  } catch (error) { if (req.file) fs.rmSync(req.file.path, { force: true }); next(error); }
});

router.patch('/:id', upload.single('file'), async (req, res, next) => {
  try {
    const activity = await canViewActivity(req.authUser, req.params.id);
    if (!activity || req.authUser!.role === 'STUDENT') return res.status(404).json({ message: 'Activity not found or unavailable to this account.' });
    const input = z.object({ title: z.string().trim().min(2).max(160).optional(), description: z.string().max(10000).nullable().optional(), dueAt: z.string().datetime().optional().or(z.literal('')), marks: z.coerce.number().positive().nullable().optional() }).strict().refine(value => Object.keys(value).length > 0 || Boolean(req.file)).parse(req.body);
    if (['ASSIGNMENT', 'QUIZ'].includes(activity.type) && input.dueAt === '') return res.status(400).json({ message: 'Assignments and quizzes need a deadline.' });
    if (input.marks != null && input.marks <= 0) return res.status(400).json({ message: 'Maximum marks must be greater than zero.' });
    const updated = await prisma.assignment.update({ where: { id: activity.id }, data: { title: input.title, description: input.description, dueAt: input.dueAt === '' ? null : input.dueAt ? new Date(input.dueAt) : undefined, marks: input.marks, ...(req.file ? { filePath: path.relative(process.cwd(), req.file.path), fileName: req.file.originalname, mimeType: req.file.mimetype, sizeBytes: req.file.size } : {}) } });
    if (req.file && activity.filePath) { const oldFile = path.resolve(process.cwd(), activity.filePath); if (oldFile.startsWith(root + path.sep)) fs.rmSync(oldFile, { force: true }); }
    await writeAudit(req.authUser!.id, 'UPDATE_COURSE_ACTIVITY', 'Assignment', updated.id, { fields: Object.keys(input), replacedFile: Boolean(req.file) }, req.ip);
    return res.json({ data: updated });
  } catch (error) { if (req.file) fs.rmSync(req.file.path, { force: true }); next(error); }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const activity = await canViewActivity(req.authUser, req.params.id);
    if (!activity) return res.status(404).json({ message: 'Activity not found or unavailable to this account.' });
    if (!activity.filePath || !activity.fileName) return res.status(404).json({ message: 'This activity has no attached file.' });
    const file = path.resolve(process.cwd(), activity.filePath);
    if (!file.startsWith(root + path.sep)) return res.status(400).json({ message: 'Invalid file location.' });
    return res.download(file, activity.fileName);
  } catch (error) { next(error); }
});

router.post('/:id/submissions', upload.single('file'), async (req, res, next) => {
  try {
    if (req.authUser!.role !== 'STUDENT' || !req.authUser!.studentId) return res.status(403).json({ message: 'Student account required.' });
    if (!req.file) return res.status(400).json({ message: 'Choose a file to submit.' });
    const activity = await canViewActivity(req.authUser, req.params.id);
    if (!activity || !['ASSIGNMENT', 'QUIZ'].includes(activity.type)) return res.status(404).json({ message: 'Submission is not available for this activity.' });
    if (activity.dueAt && new Date() > activity.dueAt) return res.status(400).json({ message: 'The submission deadline has passed.' });
    const submission = await prisma.submission.upsert({ where: { assignmentId_studentId: { assignmentId: activity.id, studentId: req.authUser!.studentId } }, create: { assignmentId: activity.id, studentId: req.authUser!.studentId, filePath: path.relative(process.cwd(), req.file.path), fileName: req.file.originalname, mimeType: req.file.mimetype, sizeBytes: req.file.size }, update: { filePath: path.relative(process.cwd(), req.file.path), fileName: req.file.originalname, mimeType: req.file.mimetype, sizeBytes: req.file.size, submittedAt: new Date() } });
    await writeAudit(req.authUser!.id, 'SUBMIT_COURSE_ACTIVITY', 'Submission', submission.id, { assignmentId: activity.id }, req.ip);
    return res.status(201).json({ data: submission });
  } catch (error) { if (req.file) fs.rmSync(req.file.path, { force: true }); next(error); }
});

router.get('/:id/submissions', async (req, res, next) => {
  try {
    const activity = await canViewActivity(req.authUser, req.params.id);
    if (!activity) return res.status(404).json({ message: 'Activity not found or unavailable to this account.' });
    if (req.authUser!.role === 'STUDENT') return res.status(403).json({ message: 'Students can only view their own submission.' });
    const data = await prisma.submission.findMany({ where: { assignmentId: activity.id }, include: { student: { include: { user: { select: { fullName: true, email: true } }, section: true } }, assignment: { select: { marks: true } } }, orderBy: { submittedAt: 'desc' } });
    return res.json({ data });
  } catch (error) { next(error); }
});

router.patch('/:id/submissions/:submissionId', async (req, res, next) => {
  try {
    const activity = await canViewActivity(req.authUser, req.params.id);
    if (!activity || req.authUser!.role === 'STUDENT') return res.status(403).json({ message: 'Only teaching staff can mark submissions.' });
    const input = z.object({ marks: z.number().min(0).nullable().optional(), feedback: z.string().max(4000).nullable().optional() }).strict().refine(value => Object.keys(value).length > 0).parse(req.body);
    if (input.marks != null && activity.marks != null && input.marks > activity.marks) return res.status(400).json({ message: `Marks cannot exceed ${activity.marks}.` });
    const existing = await prisma.submission.findFirst({ where: { id: req.params.submissionId, assignmentId: activity.id } });
    if (!existing) return res.status(404).json({ message: 'Submission not found.' });
    const data = await prisma.submission.update({ where: { id: existing.id }, data: input });
    return res.json({ data });
  } catch (error) { next(error); }
});

router.get('/:id/submissions/:submissionId/download', async (req, res, next) => {
  try {
    const activity = await canViewActivity(req.authUser, req.params.id);
    if (!activity) return res.status(404).json({ message: 'Activity not found or unavailable to this account.' });
    const submission = await prisma.submission.findFirst({ where: { id: req.params.submissionId, assignmentId: activity.id, ...(req.authUser!.role === 'STUDENT' ? { studentId: req.authUser!.studentId } : {}) } });
    if (!submission?.filePath || !submission.fileName) return res.status(404).json({ message: 'Submission file not found.' });
    const file = path.resolve(process.cwd(), submission.filePath);
    if (!file.startsWith(root + path.sep)) return res.status(400).json({ message: 'Invalid file location.' });
    return res.download(file, submission.fileName);
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const activity = await canViewActivity(req.authUser, req.params.id);
    if (!activity || req.authUser!.role === 'STUDENT') return res.status(404).json({ message: 'Activity not found or unavailable to this account.' });
    const submissions = await prisma.submission.findMany({ where: { assignmentId: activity.id }, select: { filePath: true } });
    const files = [activity.filePath, ...submissions.map(item => item.filePath)].filter(Boolean) as string[];
    await prisma.$transaction(async tx => {
      await tx.notification.deleteMany({ where: { link: `/portal/assignments?activity=${activity.id}` } });
      await tx.assignment.delete({ where: { id: activity.id } });
    });
    for (const stored of files) { const file = path.resolve(process.cwd(), stored); if (file.startsWith(root + path.sep)) fs.rmSync(file, { force: true }); }
    await writeAudit(req.authUser!.id, 'DELETE_COURSE_ACTIVITY', 'Assignment', activity.id, undefined, req.ip);
    return res.json({ message: 'Course activity and submissions deleted.' });
  } catch (error) { next(error); }
});

export default router;
