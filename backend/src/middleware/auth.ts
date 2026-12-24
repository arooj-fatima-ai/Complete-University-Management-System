import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import { hasRole } from '../lib/permissions.js';

const COOKIE_NAME = 'nfc_iet_session';

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[COOKIE_NAME] ?? req.header('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ message: 'Please sign in to continue.' });
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
    const payload = jwt.verify(token, secret) as jwt.JwtPayload;
    const user = await prisma.user.findUnique({
      where: { id: String(payload.sub) },
      include: { student: true, applicant: true, faculty: true }
    });
    if (!user || !user.isActive) return res.status(401).json({ message: 'This account is unavailable.' });
    if ((user.role === 'STUDENT' && !user.student) || (user.role === 'APPLICANT' && !user.applicant) || (['FACULTY', 'DEPARTMENT_HEAD'].includes(user.role) && !user.faculty)) {
      return res.status(403).json({ message: 'This account is missing its required university profile. Contact the system administrator.' });
    }
    req.authUser = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      studentId: user.student?.id,
      applicantId: user.applicant?.id,
      facultyId: user.faculty?.id,
      departmentId: user.student?.departmentId ?? user.faculty?.departmentId
    };
    next();
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
}

export function requireRoles(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) return res.status(401).json({ message: 'Authentication required.' });
    if (!hasRole(req.authUser.role, roles)) return res.status(403).json({ message: 'You do not have permission to perform this action.' });
    next();
  };
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/'
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: process.env.COOKIE_SECURE === 'true', sameSite: 'lax', path: '/' });
}
