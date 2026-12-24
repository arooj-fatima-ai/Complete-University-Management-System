import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { prisma } from '../lib/prisma.js';
import { requireRoles } from '../middleware/auth.js';
import { writeAudit } from '../lib/audit.js';

const router = Router();
const uploadRoot = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadRoot, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadRoot),
  filename: (_req, file, callback) => callback(null, `${Date.now()}-${Math.random().toString(36).slice(2, 9)}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const permitted = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!permitted.includes(file.mimetype)) return callback(new Error('Only PDF, JPG and PNG files are accepted.'));
    callback(null, true);
  }
});
const ADMIN = ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'];

router.get('/', async (req, res, next) => {
  try {
    const where = ADMIN.includes(req.authUser!.role) ? {} : { ownerUserId: req.authUser!.id };
    const data = await prisma.document.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 });
    return res.json({ data });
  } catch (error) { next(error); }
});

router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose a file to upload.' });
    const title = String(req.body.title ?? req.file.originalname).slice(0, 160);
    const category = String(req.body.category ?? 'GENERAL').slice(0, 60);
    const data = await prisma.document.create({ data: { ownerUserId: req.authUser!.id, title, category, fileName: req.file.originalname, filePath: path.relative(process.cwd(), req.file.path), mimeType: req.file.mimetype, sizeBytes: req.file.size } });
    await writeAudit(req.authUser!.id, 'UPLOAD_DOCUMENT', 'Document', data.id, { category }, req.ip);
    return res.status(201).json({ data });
  } catch (error) { next(error); }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!document) return res.status(404).json({ message: 'Document not found.' });
    if (document.ownerUserId !== req.authUser!.id && !ADMIN.includes(req.authUser!.role)) return res.status(403).json({ message: 'You cannot access this document.' });
    const absolutePath = path.resolve(process.cwd(), document.filePath);
    if (!absolutePath.startsWith(uploadRoot + path.sep)) return res.status(400).json({ message: 'Invalid document location.' });
    return res.download(absolutePath, document.fileName);
  } catch (error) { next(error); }
});

router.delete('/:id', requireRoles('SUPER_ADMIN', 'UNIVERSITY_ADMIN'), async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!document) return res.status(404).json({ message: 'Document not found.' });
    const absolutePath = path.resolve(process.cwd(), document.filePath);
    if (absolutePath.startsWith(uploadRoot + path.sep)) fs.rmSync(absolutePath, { force: true });
    await prisma.document.delete({ where: { id: document.id } });
    await writeAudit(req.authUser!.id, 'DELETE_DOCUMENT', 'Document', document.id, undefined, req.ip);
    return res.json({ message: 'Document deleted.' });
  } catch (error) { next(error); }
});

export default router;
