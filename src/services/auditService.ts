// Audit trail service. Every meaningful action is logged locally.
// Audit summaries may contain patient context and are therefore ENCRYPTED at rest
// in the same way as patient records.
import { getDB } from '@/database/db';
import { putEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import { uid, nowISO } from '@/utils/id';
import type { AuditCategory, AuditEvent } from '@/types/domain';

function projector(evt: AuditEvent): Record<string, string | number | boolean> {
  return {
    category: evt.category,
    createdAt: evt.createdAt,
    entityId: evt.entityId ?? '',
    severity: evt.severity,
  };
}

export async function audit(
  category: AuditCategory,
  action: string,
  summary: string,
  opts: {
    actorId?: string;
    actorUsername?: string;
    entityType?: string;
    entityId?: string;
    severity?: AuditEvent['severity'];
  } = {},
): Promise<string> {
  const id = uid('aud');
  const evt: AuditEvent = {
    id,
    category,
    action,
    actorId: opts.actorId,
    actorUsername: opts.actorUsername,
    entityType: opts.entityType ?? category,
    entityId: opts.entityId,
    summary,
    severity: opts.severity ?? 'info',
    createdAt: nowISO(),
  };
  await putEncrypted(getDB().audit, id, evt, projector);
  return id;
}

export async function listAuditEvents(limit = 200): Promise<AuditEvent[]> {
  const all = await getAllEncrypted<AuditEvent>(getDB().audit);
  return all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, limit);
}
