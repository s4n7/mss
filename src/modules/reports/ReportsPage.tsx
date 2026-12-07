// Reports page: generate printable screening report.
import { useEffect, useState } from 'react';
import { listEpisodes } from '@/services/episodeService';
import { generateScreeningReport } from '@/services/reportService';
import type { ScreeningEpisode } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';

export function ReportsPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [episodes, setEpisodes] = useState<ScreeningEpisode[]>([]);
  const [selected, setSelected] = useState('');
  const [html, setHtml] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { listEpisodes({}).then(setEpisodes); }, []);

  const generate = async () => {
    setError(null);
    try {
      const { html } = await generateScreeningReport({ episodeId: selected }, actor);
      setHtml(html);
    } catch (err) { setError((err as Error).message); }
  };

  const printReport = () => {
    const w = window.open('', '_blank');
    if (!w) { setError('Pop-up blocked. Allow pop-ups to print.'); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  return (
    <div>
      <PageHeader title="Reports" subtitle="Locally generated printable reports" />
      <Card title="Generate screening report">
        <div className="flex gap-3 items-end">
          <Field label="Episode">
            <select className="input" value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option value="">— Select —</option>
              {episodes.map((e) => <option key={e.id} value={e.id}>{e.workflow} · {e.episodeDate} · <Badge status="info">{e.status}</Badge></option>)}
            </select>
          </Field>
          <button className="btn" disabled={!selected} onClick={generate}>Generate</button>
          {html && <button className="btn btn-secondary" onClick={printReport}>Print / PDF</button>}
        </div>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        {!html ? <EmptyState message="No report generated yet." /> : (
          <div className="mt-4 border border-navy-100 rounded">
            <iframe title="report-preview" srcDoc={html} className="w-full h-[600px] bg-white" />
          </div>
        )}
        <p className="text-xs text-navy-500 mt-2">Reports contain raw ratios only. No clinical risk interpretation is generated.</p>
      </Card>
    </div>
  );
}
