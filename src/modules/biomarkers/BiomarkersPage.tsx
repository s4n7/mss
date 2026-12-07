// Biomarkers configuration page.
import { useEffect, useState } from 'react';
import { listBiomarkers, saveBiomarker } from '@/services/configService';
import type { Biomarker, SampleType } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';

export function BiomarkersPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [list, setList] = useState<Biomarker[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ key: '', name: '', shortName: '', unit: '', specimenType: 'serum' as SampleType, category: 'both' as Biomarker['category'] });
  const [error, setError] = useState<string | null>(null);

  const load = () => listBiomarkers(true).then(setList);
  useEffect(() => { void load(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await saveBiomarker({ ...form, active: true, defaultAssayId: undefined }, actor);
      setShowForm(false);
      setForm({ key: '', name: '', shortName: '', unit: '', specimenType: 'serum', category: 'both' });
      void load();
    } catch (err) { setError((err as Error).message); }
  };

  const toggle = async (b: Biomarker) => { await saveBiomarker({ ...b, active: !b.active }, actor); void load(); };

  return (
    <div>
      <PageHeader title="Biomarkers" subtitle="Configurable markers, units, specimens" actions={<button className="btn" onClick={() => setShowForm(true)}>Add biomarker</button>} />
      <Card>
        {list.length === 0 ? <EmptyState message="No biomarkers." /> : (
          <table className="table-pro">
            <thead><tr><th>Key</th><th>Name</th><th>Unit</th><th>Specimen</th><th>Category</th><th>Active</th><th></th></tr></thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id}>
                  <td className="font-mono text-xs">{b.key}</td>
                  <td>{b.name}</td>
                  <td>{b.unit}</td>
                  <td>{b.specimenType}</td>
                  <td>{b.category}</td>
                  <td>{b.active ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td>
                  <td><button className="text-xs text-navy-600 hover:underline" onClick={() => toggle(b)}>{b.active ? 'Deactivate' : 'Activate'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-md w-full mx-4">
            <div className="card-header">Add biomarker</div>
            <form onSubmit={submit} className="p-4 space-y-3">
              <Field label="Key (snake_case)"><input className="input" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} required /></Field>
              <Field label="Name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
              <Field label="Short name"><input className="input" value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} /></Field>
              <Field label="Unit"><input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required /></Field>
              <Field label="Specimen">
                <select className="input" value={form.specimenType} onChange={(e) => setForm({ ...form, specimenType: e.target.value as SampleType })}>
                  <option value="serum">Serum</option><option value="plasma">Plasma</option><option value="whole_blood">Whole blood</option><option value="amniotic_fluid">Amniotic fluid</option><option value="other">Other</option>
                </select>
              </Field>
              <Field label="Category">
                <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Biomarker['category'] })}>
                  <option value="first_trimester">First trimester</option><option value="second_trimester">Second trimester</option><option value="both">Both</option><option value="qc">QC</option><option value="other">Other</option>
                </select>
              </Field>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="btn">Add</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
