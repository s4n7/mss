// Samples page.
import { useEffect, useState } from 'react';
import { listPatients } from '@/services/patientService';
import { listPregnanciesForPatient } from '@/services/pregnancyService';
import { registerSample, listSamples, updateSampleStatus, type SampleInput } from '@/services/sampleService';
import { listInstruments, listAssays, listReagentLots } from '@/services/configService';
import type { Patient, Pregnancy, Sample, SampleStatus, Instrument, Assay, ReagentLot } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';
import { nowISO } from '@/utils/id';

const empty: SampleInput = {
  pregnancyId: '',
  patientId: '',
  accessionNumber: '',
  sampleType: 'serum',
  collectionDate: nowISO(),
};

export function SamplesPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [patients, setPatients] = useState<Patient[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [assays, setAssays] = useState<Assay[]>([]);
  const [lots, setLots] = useState<ReagentLot[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<SampleInput>(empty);
  const [pregnancies, setPregnancies] = useState<Pregnancy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<SampleStatus | ''>('');

  const load = () => listSamples(statusFilter ? { status: statusFilter } : {}).then(setSamples);

  useEffect(() => {
    listPatients().then(setPatients);
    listInstruments().then(setInstruments);
    listAssays().then(setAssays);
    listReagentLots().then(setLots);
    void load();
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [statusFilter]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await registerSample(form, actor);
      setShowForm(false);
      setForm(empty);
      setPregnancies([]);
      void load();
    } catch (err) { setError((err as Error).message); }
  };

  return (
    <div>
      <PageHeader title="Samples & laboratory" subtitle="Accessioning and sample lifecycle" actions={<button className="btn" onClick={() => setShowForm(true)}>Register sample</button>} />
      <Card>
        <Field label="Filter by status">
          <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as SampleStatus | '')}>
            <option value="">All</option>
            <option value="registered">Registered</option>
            <option value="received">Received</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </Field>
      </Card>
      <Card title="Samples" className="mt-4">
        {samples.length === 0 ? <EmptyState message="No samples." /> : (
          <table className="table-pro">
            <thead><tr><th>Accession</th><th>Patient</th><th>Type</th><th>Collected</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {samples.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono">{s.accessionNumber}</td>
                  <td className="font-mono text-xs">{s.patientId.slice(0, 8)}</td>
                  <td>{s.sampleType}</td>
                  <td className="text-xs">{s.collectionDate}</td>
                  <td><Badge status={s.status === 'rejected' ? 'err' : s.status === 'completed' ? 'ok' : 'info'}>{s.status}</Badge></td>
                  <td className="flex gap-2">
                    {s.status === 'registered' && <button className="text-xs text-navy-600 hover:underline" onClick={() => { updateSampleStatus(s.id, 'received', {}, actor).then(load); }}>Receive</button>}
                    {s.status === 'received' && <button className="text-xs text-navy-600 hover:underline" onClick={() => { updateSampleStatus(s.id, 'in_progress', {}, actor).then(load); }}>Start</button>}
                    {s.status === 'in_progress' && <button className="text-xs text-navy-600 hover:underline" onClick={() => { updateSampleStatus(s.id, 'completed', {}, actor).then(load); }}>Complete</button>}
                    {s.status !== 'rejected' && s.status !== 'cancelled' && s.status !== 'completed' && <button className="text-xs text-red-600 hover:underline" onClick={() => { const r = prompt('Rejection reason?') || ''; updateSampleStatus(s.id, 'rejected', { rejectionReason: r }, actor).then(load); }}>Reject</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="card-header">Register sample</div>
            <form onSubmit={submit} className="p-4 grid grid-cols-2 gap-3">
              <Field label="Patient">
                <select className="input" value={form.patientId} onChange={(e) => { setForm({ ...form, patientId: e.target.value, pregnancyId: '' }); listPregnanciesForPatient(e.target.value).then(setPregnancies); }} required>
                  <option value="">— Select —</option>
                  {patients.map((p) => <option key={p.id} value={p.id}>{p.medicalRecordNumber}</option>)}
                </select>
              </Field>
              <Field label="Pregnancy">
                <select className="input" value={form.pregnancyId} onChange={(e) => setForm({ ...form, pregnancyId: e.target.value })} required disabled={!form.patientId}>
                  <option value="">— Select —</option>
                  {pregnancies.map((p) => <option key={p.id} value={p.id}>{p.pregnancyType} · {new Date(p.createdAt).toLocaleDateString()}</option>)}
                </select>
              </Field>
              <Field label="Accession number"><input className="input" value={form.accessionNumber} onChange={(e) => setForm({ ...form, accessionNumber: e.target.value })} required /></Field>
              <Field label="Sample type">
                <select className="input" value={form.sampleType} onChange={(e) => setForm({ ...form, sampleType: e.target.value as Sample['sampleType'] })}>
                  <option value="serum">Serum</option><option value="plasma">Plasma</option><option value="whole_blood">Whole blood</option><option value="amniotic_fluid">Amniotic fluid</option><option value="other">Other</option>
                </select>
              </Field>
              <Field label="Collection date"><input type="datetime-local" className="input" value={form.collectionDate.slice(0, 16)} onChange={(e) => setForm({ ...form, collectionDate: new Date(e.target.value).toISOString() })} required /></Field>
              <Field label="Instrument">
                <select className="input" value={form.instrumentId ?? ''} onChange={(e) => setForm({ ...form, instrumentId: e.target.value })}>
                  <option value="">—</option>{instruments.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </Field>
              <Field label="Assay">
                <select className="input" value={form.assayId ?? ''} onChange={(e) => setForm({ ...form, assayId: e.target.value })}>
                  <option value="">—</option>{assays.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Reagent lot">
                <select className="input" value={form.reagentLotId ?? ''} onChange={(e) => setForm({ ...form, reagentLotId: e.target.value })}>
                  <option value="">—</option>{lots.map((l) => <option key={l.id} value={l.id}>{l.lotNumber}</option>)}
                </select>
              </Field>
              <Field label="Repeat"><select className="input" value={form.repeatFlag ? '1' : '0'} onChange={(e) => setForm({ ...form, repeatFlag: e.target.value === '1' })}><option value="0">No</option><option value="1">Yes</option></select></Field>
              <Field label="Dilution"><select className="input" value={form.dilutionFlag ? '1' : '0'} onChange={(e) => setForm({ ...form, dilutionFlag: e.target.value === '1' })}><option value="0">No</option><option value="1">Yes</option></select></Field>
              {error && <p className="col-span-2 text-sm text-red-600">{error}</p>}
              <div className="col-span-2 flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn">Register</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
