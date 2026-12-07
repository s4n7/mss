// Screening episodes page.
import { useEffect, useState } from 'react';
import { listSamples } from '@/services/sampleService';
import { createEpisode, listEpisodes, updateEpisodeStatus, type EpisodeInput } from '@/services/episodeService';
import type { Sample, ScreeningEpisode, ScreeningWorkflow } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';
import { todayISO } from '@/utils/id';

const empty: EpisodeInput = {
  pregnancyId: '',
  patientId: '',
  sampleId: '',
  workflow: 'first_trimester',
  episodeDate: todayISO(),
};

const WORKFLOWS: ScreeningWorkflow[] = [
  'first_trimester', 'second_trimester', 'double_marker', 'triple_marker',
  'quadruple_marker', 'integrated', 'sequential', 'ontd', 'pre_eclampsia',
];

export function ScreeningPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [samples, setSamples] = useState<Sample[]>([]);
  const [episodes, setEpisodes] = useState<ScreeningEpisode[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<EpisodeInput>(empty);
  const [error, setError] = useState<string | null>(null);

  const load = () => listEpisodes({}).then(setEpisodes);
  useEffect(() => { listSamples({}).then(setSamples); void load(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const sample = samples.find((s) => s.id === form.sampleId);
      if (!sample) throw new Error('Select a sample.');
      await createEpisode({ ...form, pregnancyId: sample.pregnancyId, patientId: sample.patientId }, actor);
      setShowForm(false);
      setForm(empty);
      void load();
    } catch (err) { setError((err as Error).message); }
  };

  return (
    <div>
      <PageHeader title="Screening" subtitle="Screening workflow episodes (NOT risk calculations)" actions={<button className="btn" onClick={() => setShowForm(true)}>New episode</button>} />
      <Card title="Notice">
        <p className="text-sm text-navy-700">
          Workflows below track the laboratory process. They do NOT compute clinical risk.
          Risk calculations are disabled pending validated algorithms (see Clinical Validation docs).
        </p>
      </Card>
      <Card title="Episodes" className="mt-4">
        {episodes.length === 0 ? <EmptyState message="No episodes." /> : (
          <table className="table-pro">
            <thead><tr><th>Date</th><th>Workflow</th><th>Sample</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {episodes.map((e) => (
                <tr key={e.id}>
                  <td className="text-xs">{e.episodeDate}</td>
                  <td>{e.workflow}</td>
                  <td className="font-mono text-xs">{e.sampleId.slice(0, 8)}</td>
                  <td><Badge status={e.status === 'authorized' ? 'ok' : e.status === 'cancelled' ? 'err' : 'info'}>{e.status}</Badge></td>
                  <td className="flex gap-2">
                    {e.status === 'pending' && <button className="text-xs text-navy-600 hover:underline" onClick={() => updateEpisodeStatus(e.id, 'in_progress', actor).then(load)}>Start</button>}
                    {e.status === 'in_progress' && <button className="text-xs text-navy-600 hover:underline" onClick={() => updateEpisodeStatus(e.id, 'technically_reviewed', actor).then(load)}>Tech review</button>}
                    {e.status === 'technically_reviewed' && <button className="text-xs text-navy-600 hover:underline" onClick={() => updateEpisodeStatus(e.id, 'authorized', actor).then(load)}>Authorize</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-lg w-full mx-4">
            <div className="card-header">New screening episode</div>
            <form onSubmit={submit} className="p-4 space-y-3">
              <Field label="Sample">
                <select className="input" value={form.sampleId} onChange={(e) => setForm({ ...form, sampleId: e.target.value })} required>
                  <option value="">— Select —</option>
                  {samples.map((s) => <option key={s.id} value={s.id}>{s.accessionNumber}</option>)}
                </select>
              </Field>
              <Field label="Workflow">
                <select className="input" value={form.workflow} onChange={(e) => setForm({ ...form, workflow: e.target.value as ScreeningWorkflow })}>
                  {WORKFLOWS.map((w) => <option key={w} value={w}>{w}</option>)}
                </select>
              </Field>
              <Field label="Episode date"><input type="date" className="input" value={form.episodeDate} onChange={(e) => setForm({ ...form, episodeDate: e.target.value })} required /></Field>
              <Field label="GA at episode (weeks)"><input type="number" className="input" value={form.gaAtEpisodeWeeks ?? ''} onChange={(e) => setForm({ ...form, gaAtEpisodeWeeks: parseInt(e.target.value, 10) })} /></Field>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
