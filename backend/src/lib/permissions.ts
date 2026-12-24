export function hasRole(role: string, allowedRoles: readonly string[]): boolean {
  return allowedRoles.includes(role);
}

export function canRead(role: string, roles: readonly string[]): boolean {
  return hasRole(role, roles);
}
