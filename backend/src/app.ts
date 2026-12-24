import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { Prisma } from '@nfc-iet/prisma-client-registration';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import admissionsRoutes from './routes/admissions.js';
import resourceRoutes from './routes/resources.js';
import dashboardRoutes from './routes/dashboard.js';
import adminRoutes from './routes/admin.js';
import documentRoutes from './routes/documents.js';
import academicRoutes from './routes/academic.js';
import activityRoutes from './routes/activities.js';
import registrationRoutes from './routes/registrations.js';
import profileRoutes from './routes/profile.js';
import { authenticate } from './middleware/auth.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Too many attempts. Please try again later.' } });
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'nfc-iet-api' }));
app.use('/api/public', publicRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/registrations', authLimiter, registrationRoutes);
app.use('/api/admissions', authenticate, admissionsRoutes);
app.use('/api/dashboard', authenticate, dashboardRoutes);
app.use('/api/admin', authenticate, adminRoutes);
app.use('/api/documents', authenticate, documentRoutes);
app.use('/api/academic', authenticate, academicRoutes);
app.use('/api/activities', authenticate, activityRoutes);
app.use('/api/profile', authenticate, profileRoutes);
app.use('/api/resources', authenticate, resourceRoutes);
app.use((_req, res) => res.status(404).json({ message: 'Endpoint not found.' }));

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'A record with this unique value already exists.' });
    if (error.code === 'P2025') return res.status(404).json({ message: 'The requested record was not found.' });
    if (error.code === 'P2003') return res.status(400).json({ message: 'This record is linked to another record and cannot be changed that way.' });
  }
  if (error instanceof Error && error.name === 'ZodError') return res.status(400).json({ message: 'Please check the submitted information.', issues: (error as Error & { issues?: unknown }).issues });
  if (error instanceof Error && (error.name === 'MulterError' || error.message.startsWith('Profile photos') || error.message.startsWith('The uploaded profile photo') || error.message.startsWith('Use a valid date'))) return res.status(400).json({ message: error.message });
  if (error instanceof Error && error.message.startsWith('Unsupported field')) return res.status(400).json({ message: error.message });
  console.error(error);
  return res.status(500).json({ message: 'An unexpected server error occurred.' });
});
