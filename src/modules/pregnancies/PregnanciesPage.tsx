// Pregnancies page.
import { useEffect, useState } from 'react';
import { listPatients } from '@/services/patientService';
import { createPregnancy, listPregnanciesForPatient, approveGestationalAge, type PregnancyInput } from '@/services/pregnancyService';
import { computeBMI } from '@/utils/maternal';
import type { Patient, Pregnancy } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge, ConfirmDialog } from '@/components/ui';
import { useAuth } from '@/app/auth';

const empty: PregnancyInput = {
  patientId: '',
  pregnancyType: 'singleton',
  fetalCount: 1,
  gaSource: 'lmp',
  gaApproved: false,
};

export function PregnanciesPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [pregnancies, setPregnancies] = useState<Pregnancy[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<PregnancyInput>(empty);
  const [error, setError] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<Pregnancy | null>(null);

  useEffect(() => { listPatients().then(setPatients); }, []);

  useEffect(() => {
    if (selectedPatientId) listPregnanciesForPatient(selectedPatientId).then(setPregnancies);
    else setPregnancies([]);
  }, [selectedPatientId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (!form.patientId) throw new Error('Select a patient.');
      await createPregnancy(form, actor);
      setShowForm(false);
      setForm(empty);
      listPregnanciesForPatient(form.patientId).then(setPregnancies);
    } catch (err) { setError((err as Error).message); }
  };

  const doApprove = async () => {
    if (!approveTarget) return;
    await approveGestationalAge(approveTarget.id, user?.id ?? '', actor);
    setApproveTarget(null);
    listPregnanciesForPatient(approveTarget.patientId).then(setPregnancies);
  };

  const bmi = computeBMI(form.weightKg, form.heightCm);

  return (
    <div>
      <PageHeader
        title="Pregnancies"
        subtitle="Maternal, gestational-age and pregnancy information"
        actions={<button className="btn" onClick={() => { setForm({ ...empty, patientId: selectedPatientId }); setShowForm(true); }}>New pregnancy</button>}
      />
      <Card>
        <Field label="Filter by patient">
          <select className="input" value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)}>
            <option value="">— Select patient —</option>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.medicalRecordNumber} — {p.lastName}, {p.firstName[0]}</option>)}
          </select>
        </Field>
      </Card>
      <Card title="Pregnancies" className="mt-4">
        {!selectedPatientId ? <EmptyState message="Select a patient to view pregnancies." /> :
          pregnancies.length === 0 ? <EmptyState message="No pregnancies recorded." /> : (
          <table className="table-pro">
            <thead><tr><th>Type</th><th>Fetal count</th><th>GA source</th><th>GA approved</th><th>LMP</th><th>BMI</th><th>Created</th><th></th></tr></thead>
            <tbody>
              {pregnancies.map((p) => (
                <tr key={p.id}>
                  <td>{p.pregnancyType}</td>
                  <td>{p.fetalCount}</td>
                  <td>{p.gaSource}</td>
                  <td>{p.gaApproved ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td>
                  <td className="text-xs">{p.lmpDate ?? '—'}</td>
                  <td>{p.bmi ?? '—'}</td>
                  <td className="text-xs">{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td>{!p.gaApproved && <button className="text-xs text-navy-600 hover:underline" onClick={() => setApproveTarget(p)}>Approve GA</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="card-header">New pregnancy</div>
            <form onSubmit={submit} className="p-4 grid grid-cols-2 gap-3">
              <Field label="Patient">
                <select className="input" value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} required>
                  <option value="">— Select —</option>
                  {patients.map((p) => <option key={p.id} value={p.id}>{p.medicalRecordNumber}</option>)}
                </select>
              </Field>
              <Field label="Pregnancy type">
                <select className="input" value={form.pregnancyType} onChange={(e) => setForm({ ...form, pregnancyType: e.target.value as Pregnancy['pregnancyType'] })}>
                  <option value="singleton">Singleton</option>
                  <option value="dizygotic_twin">Dizygotic twin</option>
                  <option value="monozygotic_twin">Monozygotic twin</option>
                  <option value="higher_order">Higher order</option>
                </select>
              </Field>
              <Field label="Fetal count"><input type="number" min={1} max={8} className="input" value={form.fetalCount} onChange={(e) => setForm({ ...form, fetalCount: parseInt(e.target.value, 10) })} required /></Field>
              <Field label="GA source">
                <select className="input" value={form.gaSource} onChange={(e) => setForm({ ...form, gaSource: e.target.value as Pregnancy['gaSource'] })}>
                  <option value="lmp">LMP</option>
                  <option value="ultrasound_crl">Ultrasound CRL</option>
                  <option value="ultrasound_bpd">Ultrasound BPD</option>
                  <option value="ivf_transfer">IVF transfer</option>
                  <option value="manual">Manual</option>
                </select>
              </Field>
              <Field label="LMP date"><input type="date" className="input" value={form.lmpDate ?? ''} onChange={(e) => setForm({ ...form, lmpDate: e.target.value })} /></Field>
              <Field label="EDD"><input type="date" className="input" value={form.edd ?? ''} onChange={(e) => setForm({ ...form, edd: e.target.value })} /></Field>
              <Field label="Weight (kg)"><input type="number" step="0.1" className="input" value={form.weightKg ?? ''} onChange={(e) => setForm({ ...form, weightKg: parseFloat(e.target.value) })} /></Field>
              <Field label="Height (cm)"><input type="number" step="0.1" className="input" value={form.heightCm ?? ''} onChange={(e) => setForm({ ...form, heightCm: parseFloat(e.target.value) })} /></Field>
              <Field label="Smoking">
                <select className="input" value={form.smokingStatus ?? ''} onChange={(e) => setForm({ ...form, smokingStatus: e.target.value as Pregnancy['smokingStatus'] })}>
                  <option value="">—</option><option value="never">Never</option><option value="former">Former</option><option value="current">Current</option>
                </select>
              </Field>
              <Field label="Diabetes">
                <select className="input" value={form.diabetesStatus ?? ''} onChange={(e) => setForm({ ...form, diabetesStatus: e.target.value as Pregnancy['diabetesStatus'] })}>
                  <option value="">—</option>
                  <option value="none">None</option>
                  <option value="pre_gestational_type1">Pre-gestational T1</option>
                  <option value="pre_gestational_type2">Pre-gestational T2</option>
                  <option value="gestational">Gestational</option>
                </select>
              </Field>
              <Field label="IVF"><select className="input" value={form.ivfStatus ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, ivfStatus: e.target.value === 'yes' })}><option value="no">No</option><option value="yes">Yes</option></select></Field>
              <Field label="Conception">
                <select className="input" value={form.conceptionMethod ?? ''} onChange={(e) => setForm({ ...form, conceptionMethod: e.target.value as Pregnancy['conceptionMethod'] })}>
                  <option value="">—</option>
                  <option value="spontaneous">Spontaneous</option>
                  <option value="ivf_self">IVF (self egg)</option>
                  <option value="ivf_donor_egg">IVF (donor egg)</option>
                  <option value="ivf_surrogate">IVF (surrogate)</option>
                  <option value="other">Other</option>
                </select>
              </Field>
              <Field label="GA weeks (manual/US)"><input type="number" className="input" value={form.gaWeeks ?? ''} onChange={(e) => setForm({ ...form, gaWeeks: parseInt(e.target.value, 10) })} /></Field>
              <Field label="GA days (0-6)"><input type="number" min={0} max={6} className="input" value={form.gaDays ?? ''} onChange={(e) => setForm({ ...form, gaDays: parseInt(e.target.value, 10) })} /></Field>
              <div className="col-span-2 text-xs text-navy-500">Computed BMI: {bmi ?? '—'}</div>
              <div className="col-span-2"><Field label="Clinical history"><textarea className="input" rows={2} value={form.clinicalHistory ?? ''} onChange={(e) => setForm({ ...form, clinicalHistory: e.target.value })} /></Field></div>
              {error && <p className="col-span-2 text-sm text-red-600">{error}</p>}
              <div className="col-span-2 flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!approveTarget}
        title="Approve gestational-age source"
        message={`Approve GA source "${approveTarget?.gaSource}" for this pregnancy? Approved sources are not silently replaced.`}
        confirmLabel="Approve"
        onConfirm={doApprove}
        onCancel={() => setApproveTarget(null)}
      />
    </div>
  );
}
