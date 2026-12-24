import type { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      authUser?: {
        id: string;
        fullName: string;
        email: string;
        role: Role;
        studentId?: string;
        applicantId?: string;
        facultyId?: string;
        departmentId?: string;
      };
    }
  }
}
export {};
