import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, clearSessionCookie, setSessionCookie } from '../middleware/auth.js';
import { writeAudit } from '../lib/audit.js';

const router = Router();
const loginSchema = z.object({ email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(8) });
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().email().transform(v => v.toLowerCase()),
  password: z.string().min(8).max(100),
  phone: z.string().trim().max(30).optional()
});

function publicUser(user: { id: string; fullName: string; email: string; role: string }) {
  return { id: user.id, fullName: user.fullName, email: user.email, role: user.role };
}

function createToken(userId: string) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error('Set JWT_SECRET to a random string of at least 32 characters.');
  return jwt.sign({}, secret, { subject: userId, expiresIn: '8h', issuer: 'nfc-iet-cms' });
}

router.post('/login', async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user || !user.isActive || !(await bcrypt.compare(input.password, user.passwordHash))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    setSessionCookie(res, createToken(user.id));
    await writeAudit(user.id, 'LOGIN', 'User', user.id, undefined, req.ip);
    return res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

router.post('/register-applicant', async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        passwordHash,
        role: 'APPLICANT',
        applicant: { create: { phone: input.phone } }
      }
    });
    setSessionCookie(res, createToken(user.id));
    await writeAudit(user.id, 'REGISTER', 'Applicant', user.id, undefined, req.ip);
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

router.get('/me', authenticate, async (req, res) => {
  return res.json({ user: req.authUser });
});

router.post('/logout', authenticate, async (req, res) => {
  await writeAudit(req.authUser?.id, 'LOGOUT', 'User', req.authUser?.id, undefined, req.ip);
  clearSessionCookie(res);
  return res.json({ message: 'Signed out successfully.' });
});

router.post('/password-reset/request', async (req, res, next) => {
  try {
    const email = z.string().email().parse(req.body.email).toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    // Respond consistently so callers cannot use this endpoint to enumerate accounts.
    if (!user) return res.json({ message: 'If the account exists, password reset instructions will be issued.' });
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    await prisma.passwordReset.deleteMany({ where: { userId: user.id, usedAt: null } });
    await prisma.passwordReset.create({ data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000) } });
    const response: Record<string, string> = { message: 'If the account exists, password reset instructions will be issued.' };
    if (process.env.NODE_ENV !== 'production') response.developmentToken = rawToken;
    return res.json(response);
  } catch (error) { next(error); }
});

router.post('/password-reset/confirm', async (req, res, next) => {
  try {
    const input = z.object({ token: z.string().min(32), password: z.string().min(8).max(100) }).parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(input.token).digest('hex');
    const reset = await prisma.passwordReset.findUnique({ where: { tokenHash } });
    if (!reset || reset.usedAt || reset.expiresAt < new Date()) return res.status(400).json({ message: 'This reset link is invalid or expired.' });
    const passwordHash = await bcrypt.hash(input.password, 12);
    await prisma.$transaction([
      prisma.user.update({ where: { id: reset.userId }, data: { passwordHash } }),
      prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } })
    ]);
    return res.json({ message: 'Password updated. Please sign in.' });
  } catch (error) { next(error); }
});

export default router;
