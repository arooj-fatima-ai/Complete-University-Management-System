import { prisma } from './prisma.js';

export async function writeAudit(actorId: string | undefined, action: string, entity: string, entityId?: string, details?: unknown, ipAddress?: string) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action,
        entity,
        entityId: entityId ?? null,
        details: details as any,
        ipAddress
      }
    });
  } catch (error) {
    console.error('Audit log could not be recorded:', error);
  }
}
