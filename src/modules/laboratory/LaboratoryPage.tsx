// Laboratory results page: enter results, technical review, authorize, amend.
import { useEffect, useState } from 'react';
import { listSamples } from '@/services/sampleService';
import { listResultsForSample, enterResult, technicalReview, authorize, amendResult } from '@/services/resultService';
import { listBiomarkers, findReferenceMedian } from '@/services/configService';
import type { Sample, LaboratoryResult, Biomarker } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge, ConfirmDialog } from '@/components/ui';
import { useAuth } from '@/app/auth';
import { RAW_RATIO_LABEL } from '@/domain/clinicalEngine';

export function LaboratoryPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [samples, setSamples] = useState<Sample[]>([]);
  const [biomarkers, setBiomarkers] = useState<Biomarker[]>([]);
  const [selectedSample, setSelectedSample] = useState('');
  const [results, setResults] = useState<LaboratoryResult[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ biomarkerId: '', measuredValue: 0, unit: '' });
  const [error, setError] = useState<string | null>(null);
  const [amendTarget, setAmendTarget] = useState<LaboratoryResult | null>(null);
  const [amendValue, setAmendValue] = useState(0);

  useEffect(() => {
    listSamples({}).then(setSamples);
    listBiomarkers().then(setBiomarkers);
  }, []);
  useEffect(() => {
    if (selectedSample) listResultsForSample(selectedSample).then(setResults);
    else setResults([]);
  }, [selectedSample]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const bm = biomarkers.find((b) => b.id === form.biomarkerId);
      if (!bm) throw new Error('Select a biomarker.');
      // Attempt to find a reference median (only an APPROVED dataset will match).
      const sample = samples.find((s) => s.id === selectedSample);
      const ref = sample
        ? await findReferenceMedian({
            markerId: bm.id,
            unit: form.unit || bm.unit,
            specimen: sample.sampleType,
            gaDays: 91, // default placeholder — real value comes from pregnancy GA
          })
        : { median: null, warnings: [] };
      await enterResult({
        sampleId: selectedSample,
        biomarkerId: bm.id,
        measuredValue: form.measuredValue,
        unit: form.unit || bm.unit,
        referenceMedianId: ref.median?.id,
        referenceMedianValue: ref.median?.medianValue,
      }, actor);
      setShowForm(false);
      setForm({ biomarkerId: '', measuredValue: 0, unit: '' });
      listResultsForSample(selectedSample).then(setResults);
    } catch (err) { setError((err as Error).message); }
  };

  const doAmend = async () => {
    if (!amendTarget) return;
    await amendResult(amendTarget.id, { measuredValue: amendValue }, user?.id ?? '', actor);
    setAmendTarget(null);
    listResultsForSample(selectedSample).then(setResults);
  };

  return (
    <div>
      <PageHeader title="Laboratory results" subtitle="Result entry, technical review, authorization, amendment" actions={selectedSample && <button className="btn" onClick={() => setShowForm(true)}>Enter result</button>} />
      <Card>
        <Field label="Select sample">
          <select className="input" value={selectedSample} onChange={(e) => setSelectedSample(e.target.value)}>
            <option value="">— Select —</option>
            {samples.map((s) => <option key={s.id} value={s.id}>{s.accessionNumber} ({s.sampleType})</option>)}
          </select>
        </Field>
      </Card>
      <Card title="Results" className="mt-4">
        {!selectedSample ? <EmptyState message="Select a sample." /> : results.length === 0 ? <EmptyState message="No results." /> : (
          <table className="table-pro">
            <thead><tr><th>Biomarker</th><th>Measured</th><th>Unit</th><th>Ref median</th><th>Raw ratio</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {results.map((r) => {
                const bm = biomarkers.find((b) => b.id === r.biomarkerId);
                return (
                  <tr key={r.id}>
                    <td>{bm?.name ?? r.biomarkerId}</td>
                    <td>{r.measuredValue}</td>
                    <td>{r.unit}</td>
                    <td>{r.referenceMedianValue ?? '—'}</td>
                    <td>{r.rawRatio != null && Number.isFinite(r.rawRatio) ? r.rawRatio.toFixed(3) : '—'}</td>
                    <td><Badge status={r.status === 'authorized' ? 'ok' : r.status === 'amended' ? 'warn' : 'info'}>{r.status}</Badge></td>
                    <td className="flex gap-2">
                      {r.status === 'entered' && <button className="text-xs text-navy-600 hover:underline" onClick={() => technicalReview(r.id, user?.id ?? '', actor).then(() => listResultsForSample(selectedSample).then(setResults))}>Tech review</button>}
                      {r.status === 'technically_reviewed' && <button className="text-xs text-navy-600 hover:underline" onClick={() => authorize(r.id, user?.id ?? '', actor).then(() => listResultsForSample(selectedSample).then(setResults))}>Authorize</button>}
                      {r.status === 'authorized' && <button className="text-xs text-amber-700 hover:underline" onClick={() => { setAmendTarget(r); setAmendValue(r.measuredValue); }}>Amend</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      <p className="text-xs text-navy-500 mt-2">{RAW_RATIO_LABEL}</p>

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-md w-full mx-4">
            <div className="card-header">Enter result</div>
            <form onSubmit={submit} className="p-4 space-y-3">
              <Field label="Biomarker">
                <select className="input" value={form.biomarkerId} onChange={(e) => { const bm = biomarkers.find((b) => b.id === e.target.value); setForm({ ...form, biomarkerId: e.target.value, unit: bm?.unit ?? '' }); }} required>
                  <option value="">— Select —</option>
                  {biomarkers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
              <Field label="Measured value"><input type="number" step="any" className="input" value={form.measuredValue} onChange={(e) => setForm({ ...form, measuredValue: parseFloat(e.target.value) })} required /></Field>
              <Field label="Unit"><input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required /></Field>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn">Enter</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!amendTarget}
        title="Amend authorized result"
        message="Amending creates a new result version; the previous authorized version is preserved in the amendment history."
        confirmLabel="Amend"
        onConfirm={doAmend}
        onCancel={() => setAmendTarget(null)}
      />
      {amendTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-40 pointer-events-none">
          <div className="card max-w-sm w-full mx-4 pointer-events-auto p-4">
            <label className="label">New measured value</label>
            <input type="number" step="any" className="input" value={amendValue} onChange={(e) => setAmendValue(parseFloat(e.target.value))} />
          </div>
        </div>
      )}
    </div>
  );
}
