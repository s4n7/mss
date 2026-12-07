// Dashboard page.
import { useEffect, useState } from 'react';
import { getDashboardStats, type DashboardStats } from '@/services/dashboardService';
import { Card, PageHeader, EmptyState, Badge } from '@/components/ui';

function StatCard({ label, value, tone = 'info' }: { label: string; value: number | string; tone?: 'info' | 'ok' | 'warn' | 'err' }) {
  const colors = {
    info: 'border-navy-200',
    ok: 'border-green-200',
    warn: 'border-amber-200',
    err: 'border-red-200',
  }[tone];
  return (
    <div className={`card p-4 border-l-4 ${colors}`}>
      <div className="text-xs text-navy-500 uppercase tracking-wide">{label}</div>
      <div className="text-2xl font-semibold text-navy-800 mt-1">{value}</div>
    </div>
  );
}

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !stats) return <div className="text-navy-500">Loading…</div>;

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={`Generated ${new Date(stats.generatedAt).toLocaleString()}`} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Patients (active)" value={stats.activePatientCount} tone="info" />
        <StatCard label="Pregnancies" value={stats.pregnancyCount} tone="info" />
        <StatCard label="Samples" value={stats.sampleCount} tone="info" />
        <StatCard label="Pending lab work" value={stats.pendingLabWork} tone="warn" />
        <StatCard label="Completed tests" value={stats.completedTests} tone="ok" />
        <StatCard label="Pending approvals" value={stats.pendingApprovals} tone="warn" />
        <StatCard label="QC rejected (30d)" value={stats.qcRejectCount} tone={stats.qcRejectCount > 0 ? 'err' : 'ok'} />
        <StatCard label="Total patients" value={stats.patientCount} tone="info" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Recent activity">
          {stats.recentActivity.length === 0 ? (
            <EmptyState message="No recent activity." />
          ) : (
            <table className="table-pro">
              <thead><tr><th>When</th><th>Category</th><th>Action</th></tr></thead>
              <tbody>
                {stats.recentActivity.map((a) => (
                  <tr key={a.id}>
                    <td className="text-xs text-navy-500 whitespace-nowrap">{new Date(a.createdAt).toLocaleString()}</td>
                    <td><Badge status="info">{a.category}</Badge></td>
                    <td className="text-sm">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Clinical safety notice">
          <div className="text-sm text-navy-700 space-y-2">
            <p>
              <strong>Raw ratios only.</strong> This system computes the intermediate
              ratio <em>measured / reference median</em>. It is explicitly NOT a clinically
              corrected MoM.
            </p>
            <p>
              Clinical risk calculations (corrected MoM, aneuploidy / trisomy /
              pre-eclampsia risk, likelihood ratios, final risk classification) are
              <Badge status="err">DISABLED</Badge> pending validated, licensed algorithms.
            </p>
            <p className="text-xs text-navy-500">
              See <code>docs/CLINICAL_VALIDATION.md</code> for the validation pathway.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
