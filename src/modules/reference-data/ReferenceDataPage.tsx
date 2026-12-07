// Reference datasets page: register datasets, import CSV medians, approve/reject/retire.
import { useEffect, useState } from 'react';
import {
  listReferenceDatasets, saveReferenceDataset, setReferenceDatasetStatus,
  listReferenceMedians, importReferenceMediansCSV, listBiomarkers,
} from '@/services/configService';
import type { ReferenceDataset, ReferenceMedian, Biomarker, SampleType } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge, ConfirmDialog } from '@/components/ui';
import { useAuth } from '@/app/auth';
import { todayISO } from '@/utils/id';

export function ReferenceDataPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [datasets, setDatasets] = useState<ReferenceDataset[]>([]);
  const [biomarkers, setBiomarkers] = useState<Biomarker[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', markerId: '', unit: '', specimen: 'serum' as SampleType, population: '', source: '', validationEvidence: '' });
  const [error, setError] = useState<string | null>(null);
  const [selectedDataset, setSelectedDataset] = useState('');
  const [medians, setMedians] = useState<ReferenceMedian[]>([]);
  const [csvText, setCsvText] = useState('');
  const [csvShared, setCsvShared] = useState({ unit: '', specimen: 'serum' as SampleType });
  const [statusTarget, setStatusTarget] = useState<{ ds: ReferenceDataset; status: ReferenceDataset['approvalStatus'] } | null>(null);

  const load = () => listReferenceDatasets().then(setDatasets);
  useEffect(() => { void load(); listBiomarkers().then(setBiomarkers); }, []);
  useEffect(() => { if (selectedDataset) listReferenceMedians(selectedDataset).then(setMedians); else setMedians([]); }, [selectedDataset]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await saveReferenceDataset({
        ...form,
        approvalStatus: 'draft',
        version: 1,
        effectiveFrom: todayISO(),
      } as Omit<ReferenceDataset, 'id' | 'createdAt' | 'updatedAt'>, actor);
      setShowForm(false);
      setForm({ name: '', markerId: '', unit: '', specimen: 'serum', population: '', source: '', validationEvidence: '' });
      void load();
    } catch (err) { setError((err as Error).message); }
  };

  const doImport = async () => {
    setError(null);
    try {
      const bm = biomarkers.find((b) => b.id === form.markerId);
      const res = await importReferenceMediansCSV(selectedDataset, csvText, {
        markerId: form.markerId || bm?.id || '',
        unit: csvShared.unit || bm?.unit || '',
        specimen: csvShared.specimen,
      });
      alert(`Imported ${res.imported} medians. ${res.errors.length ? 'Errors: ' + res.errors.join('; ') : ''}`);
      setCsvText('');
      listReferenceMedians(selectedDataset).then(setMedians);
    } catch (err) { setError((err as Error).message); }
  };

  const doStatus = async () => {
    if (!statusTarget) return;
    await setReferenceDatasetStatus(statusTarget.ds.id, statusTarget.status, actor);
    setStatusTarget(null);
    void load();
  };

  return (
    <div>
      <PageHeader title="Reference data" subtitle="Validated reference medians — NO inferred values" actions={<button className="btn" onClick={() => setShowForm(true)}>New dataset</button>} />
      <Card title="Datasets">
        {datasets.length === 0 ? <EmptyState message="No datasets." /> : (
          <table className="table-pro">
            <thead><tr><th>Name</th><th>Marker</th><th>Unit</th><th>Specimen</th><th>Version</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {datasets.map((d) => (
                <tr key={d.id}>
                  <td>{d.name}</td>
                  <td className="text-xs">{d.markerId}</td>
                  <td>{d.unit}</td>
                  <td>{d.specimen}</td>
                  <td>v{d.version}</td>
                  <td><Badge status={d.approvalStatus === 'approved' ? 'ok' : d.approvalStatus === 'retired' ? 'err' : 'warn'}>{d.approvalStatus}</Badge></td>
                  <td className="flex gap-2">
                    <button className="text-xs text-navy-600 hover:underline" onClick={() => setSelectedDataset(d.id)}>Medians</button>
                    {d.approvalStatus === 'draft' && <button className="text-xs text-green-700 hover:underline" onClick={() => setStatusTarget({ ds: d, status: 'approved' })}>Approve</button>}
                    {d.approvalStatus === 'approved' && <button className="text-xs text-red-700 hover:underline" onClick={() => setStatusTarget({ ds: d, status: 'retired' })}>Retire</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {selectedDataset && (
        <Card title="Medians & CSV import" className="mt-4">
          <p className="text-xs text-navy-500 mb-2">CSV header must include <code>gaDays</code> and <code>medianValue</code>. Only approved datasets are used in matching.</p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Field label="Marker"><select className="input" value={form.markerId} onChange={(e) => setForm({ ...form, markerId: e.target.value })}>{biomarkers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Unit"><input className="input" value={csvShared.unit} onChange={(e) => setCsvShared({ ...csvShared, unit: e.target.value })} /></Field>
            <Field label="Specimen"><select className="input" value={csvShared.specimen} onChange={(e) => setCsvShared({ ...csvShared, specimen: e.target.value as SampleType })}><option value="serum">Serum</option><option value="plasma">Plasma</option><option value="whole_blood">Whole blood</option><option value="amniotic_fluid">Amniotic fluid</option></select></Field>
          </div>
          <textarea className="input" rows={4} placeholder="gaDays,medianValue&#10;77,1.23" value={csvText} onChange={(e) => setCsvText(e.target.value)} />
          <div className="flex justify-end mt-2"><button className="btn" onClick={doImport}>Import CSV</button></div>
          {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
          <div className="mt-4">
            {medians.length === 0 ? <EmptyState message="No medians yet." /> : (
              <table className="table-pro">
                <thead><tr><th>GA (days)</th><th>Median</th><th>Unit</th></tr></thead>
                <tbody>{medians.map((m) => <tr key={m.id}><td>{m.gaDays}</td><td>{m.medianValue}</td><td>{m.unit}</td></tr>)}</tbody>
              </table>
            )}
          </div>
        </Card>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="card-header">New reference dataset</div>
            <form onSubmit={submit} className="p-4 grid grid-cols-2 gap-3">
              <div className="col-span-2"><Field label="Name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field></div>
              <Field label="Marker"><select className="input" value={form.markerId} onChange={(e) => setForm({ ...form, markerId: e.target.value })} required>{biomarkers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="Unit"><input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required /></Field>
              <Field label="Specimen"><select className="input" value={form.specimen} onChange={(e) => setForm({ ...form, specimen: e.target.value as SampleType })}><option value="serum">Serum</option><option value="plasma">Plasma</option><option value="whole_blood">Whole blood</option><option value="amniotic_fluid">Amniotic fluid</option></select></Field>
              <Field label="Population"><input className="input" value={form.population} onChange={(e) => setForm({ ...form, population: e.target.value })} /></Field>
              <div className="col-span-2"><Field label="Source (citation)"><input className="input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} required /></Field></div>
              <div className="col-span-2"><Field label="Validation evidence"><textarea className="input" rows={2} value={form.validationEvidence} onChange={(e) => setForm({ ...form, validationEvidence: e.target.value })} required /></Field></div>
              {error && <p className="col-span-2 text-sm text-red-600">{error}</p>}
              <div className="col-span-2 flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="btn">Create draft</button></div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!statusTarget}
        title={`${statusTarget?.status === 'approved' ? 'Approve' : 'Retire'} dataset`}
        message={`Confirm ${statusTarget?.status} of "${statusTarget?.ds.name}"?`}
        confirmLabel={statusTarget?.status === 'approved' ? 'Approve' : 'Retire'}
        onConfirm={doStatus}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
