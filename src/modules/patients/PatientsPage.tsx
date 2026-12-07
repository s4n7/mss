// Patients page: list, search, register, edit, archive, detail.
import { useEffect, useState } from 'react';
import {
  registerPatient,
  searchPatients,
  archivePatient,
  updatePatient,
  type PatientInput,
} from '@/services/patientService';
import { listPregnanciesForPatient } from '@/services/pregnancyService';
import { listSamples } from '@/services/sampleService';
import type { Patient, Pregnancy, Sample } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, ConfirmDialog, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';

const empty: PatientInput = {
  medicalRecordNumber: '',
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  sex: 'female',
  phone: '',
  email: '',
  addressLine: '',
  ethnicity: '',
  notes: '',
};

export function PatientsPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [patients, setPatients] = useState<Patient[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Patient | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<PatientInput>(empty);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Patient | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<Patient | null>(null);
  const [pregnancies, setPregnancies] = useState<Pregnancy[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);

  const load = () => searchPatients(query).then(setPatients);

  useEffect(() => { void load(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, [query]);

  useEffect(() => {
    if (selected) {
      listPregnanciesForPatient(selected.id).then(setPregnancies);
      listSamples({ patientId: selected.id }).then(setSamples);
    }
  }, [selected]);

  const openNew = () => { setForm(empty); setEditing(null); setShowForm(true); setError(null); };
  const openEdit = (p: Patient) => {
    setEditing(p);
    setForm({ ...p });
    setShowForm(true);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editing) {
        await updatePatient(editing.id, form, actor);
      } else {
        await registerPatient(form, actor);
      }
      setShowForm(false);
      void load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const doArchive = async () => {
    if (!confirmArchive) return;
    await archivePatient(confirmArchive.id, actor);
    setConfirmArchive(null);
    void load();
  };

  if (selected) {
    return (
      <div>
        <PageHeader
          title="Patient detail"
          subtitle={`MRN ${selected.medicalRecordNumber}`}
          actions={
            <>
              <button className="btn btn-secondary" onClick={() => setSelected(null)}>Back</button>
              <button className="btn btn-secondary" onClick={() => openEdit(selected)}>Edit</button>
            </>
          }
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title="Demographics">
            <dl className="text-sm space-y-1">
              <div className="flex justify-between"><dt className="text-navy-500">Initials</dt><dd>{selected.firstName[0]} {selected.lastName[0]}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-500">DOB</dt><dd>{selected.dateOfBirth}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-500">Sex</dt><dd>{selected.sex}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-500">Ethnicity</dt><dd>{selected.ethnicity ?? '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-500">Status</dt><dd>{selected.archived ? <Badge status="warn">Archived</Badge> : <Badge status="ok">Active</Badge>}</dd></div>
            </dl>
          </Card>
          <Card title="Pregnancies">
            {pregnancies.length === 0 ? <EmptyState message="No pregnancies recorded." /> : (
              <table className="table-pro">
                <thead><tr><th>Type</th><th>GA source</th><th>Approved</th><th>Created</th></tr></thead>
                <tbody>
                  {pregnancies.map((p) => (
                    <tr key={p.id}>
                      <td>{p.pregnancyType}</td>
                      <td>{p.gaSource}</td>
                      <td>{p.gaApproved ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td>
                      <td className="text-xs">{new Date(p.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <Card title="Samples" className="mt-4">
          {samples.length === 0 ? <EmptyState message="No samples recorded." /> : (
            <table className="table-pro">
              <thead><tr><th>Accession</th><th>Type</th><th>Collected</th><th>Status</th></tr></thead>
              <tbody>
                {samples.map((s) => (
                  <tr key={s.id}>
                    <td>{s.accessionNumber}</td>
                    <td>{s.sampleType}</td>
                    <td className="text-xs">{s.collectionDate}</td>
                    <td><Badge status={s.status === 'rejected' ? 'err' : s.status === 'completed' ? 'ok' : 'info'}>{s.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Patients"
        subtitle="Local encrypted patient registry"
        actions={<button className="btn" onClick={openNew}>Register patient</button>}
      />
      <Card>
        <div className="mb-3">
          <input className="input" placeholder="Search by name or MRN…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {patients.length === 0 ? <EmptyState message="No patients found." /> : (
          <table className="table-pro">
            <thead><tr><th>MRN</th><th>Initials</th><th>DOB</th><th>Status</th><th>Updated</th><th></th></tr></thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id}>
                  <td className="font-mono">{p.medicalRecordNumber}</td>
                  <td>{p.firstName[0]} {p.lastName[0]}</td>
                  <td className="text-xs">{p.dateOfBirth}</td>
                  <td>{p.archived ? <Badge status="warn">Archived</Badge> : <Badge status="ok">Active</Badge>}</td>
                  <td className="text-xs">{new Date(p.updatedAt).toLocaleDateString()}</td>
                  <td className="text-right">
                    <button className="text-xs text-navy-600 hover:underline mr-3" onClick={() => setSelected(p)}>View</button>
                    <button className="text-xs text-navy-600 hover:underline mr-3" onClick={() => openEdit(p)}>Edit</button>
                    {!p.archived && <button className="text-xs text-red-600 hover:underline" onClick={() => setConfirmArchive(p)}>Archive</button>}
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
            <div className="card-header">{editing ? 'Edit patient' : 'Register patient'}</div>
            <form onSubmit={submit} className="p-4 grid grid-cols-2 gap-3">
              <Field label="MRN"><input className="input" value={form.medicalRecordNumber} onChange={(e) => setForm({ ...form, medicalRecordNumber: e.target.value })} required /></Field>
              <Field label="Date of birth"><input type="date" className="input" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} required /></Field>
              <Field label="First name"><input className="input" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required /></Field>
              <Field label="Last name"><input className="input" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required /></Field>
              <Field label="Sex">
                <select className="input" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value as Patient['sex'] })}>
                  <option value="female">Female</option><option value="male">Male</option><option value="other">Other</option><option value="unknown">Unknown</option>
                </select>
              </Field>
              <Field label="Ethnicity"><input className="input" value={form.ethnicity ?? ''} onChange={(e) => setForm({ ...form, ethnicity: e.target.value })} /></Field>
              <Field label="Phone"><input className="input" value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label="Email"><input className="input" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <div className="col-span-2"><Field label="Notes"><textarea className="input" rows={2} value={form.notes ?? ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field></div>
              {error && <p className="col-span-2 text-sm text-red-600">{error}</p>}
              <div className="col-span-2 flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn">{editing ? 'Save' : 'Register'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmArchive}
        title="Archive patient"
        message={`Archive patient MRN ${confirmArchive?.medicalRecordNumber}? They will be hidden from the active list but records are preserved.`}
        confirmLabel="Archive"
        onConfirm={doArchive}
        onCancel={() => setConfirmArchive(null)}
      />
    </div>
  );
}
