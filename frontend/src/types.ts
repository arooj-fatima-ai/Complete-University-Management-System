export type Role = 'SUPER_ADMIN' | 'UNIVERSITY_ADMIN' | 'ADMISSION_OFFICER' | 'DEPARTMENT_HEAD' | 'FACULTY' | 'STUDENT' | 'APPLICANT' | 'ACCOUNTANT';
export type User = { id: string; fullName: string; email: string; role: Role };
export type Option = { id: string; name: string; code?: string; title?: string; [key: string]: unknown };
export const roleLabels: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin', UNIVERSITY_ADMIN: 'University Admin', ADMISSION_OFFICER: 'Admission Officer',
  DEPARTMENT_HEAD: 'Department Head', FACULTY: 'Faculty / Teacher', STUDENT: 'Student', APPLICANT: 'Applicant', ACCOUNTANT: 'Accountant'
};
