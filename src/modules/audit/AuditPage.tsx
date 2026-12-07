// Audit trail page.
import { useEffect, useState } from 'react';
import { listAuditEvents } from '@/services/auditService';
import type { AuditEvent } from '@/types/domain';
import { Card, PageHeader, EmptyState, Badge } from '@/components/ui';

export function AuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { listAuditEvents(500).then(setEvents).finally(() => setLoading(false)); }, []);

  return (
    <div>
      <PageHeader title="Audit trail" subtitle="Local immutable activity log (encrypted at rest)" />
      <Card>
        {loading ? <div className="text-navy-500">Loading…</div> :
          events.length === 0 ? <EmptyState message="No audit events." /> : (
          <table className="table-pro">
            <thead><tr><th>When</th><th>Category</th><th>Action</th><th>Summary</th><th>Severity</th></tr></thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="text-xs whitespace-nowrap">{new Date(e.createdAt).toLocaleString()}</td>
                  <td><Badge status="info">{e.category}</Badge></td>
                  <td className="text-xs font-mono">{e.action}</td>
                  <td className="text-sm">{e.summary}</td>
                  <td><Badge status={e.severity === 'error' ? 'err' : e.severity === 'warning' ? 'warn' : 'ok'}>{e.severity}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
