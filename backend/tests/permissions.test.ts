import { describe, expect, it } from 'vitest';
import { hasRole, canRead } from '../src/lib/permissions.js';

describe('role-based access helpers', () => {
  it('allows a role that appears in the access list', () => {
    expect(hasRole('ADMISSION_OFFICER', ['SUPER_ADMIN', 'ADMISSION_OFFICER'])).toBe(true);
  });
  it('denies a role that is not listed', () => {
    expect(hasRole('STUDENT', ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'])).toBe(false);
  });
  it('uses the same allow-list behaviour for read permissions', () => {
    expect(canRead('FACULTY', ['FACULTY', 'DEPARTMENT_HEAD'])).toBe(true);
    expect(canRead('ACCOUNTANT', ['FACULTY', 'DEPARTMENT_HEAD'])).toBe(false);
  });
});
