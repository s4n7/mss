// Correction-factor registry page. All factors INACTIVE by default.
// The `factor` and optional `weightBands` are stored in `parametersJson` and
// consumed by the risk engine (see riskConfigService.toCorrectionFactorParams).
import { useEffect, useState } from 'react';
import { listCorrectionFactors, saveCorrectionFactor, listBiomarkers } from '@/services/configService';
import type { CorrectionFactor, Biomarker } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';

interface FormState {
  name: string;
  markerId: string;
  factorType: CorrectionFactor['factorType'];
  factor: number;
  source: string;
  validationEvidence: string;
}

const emptyForm: FormState = {
  name: '', markerId: '', factorType: 'weight', factor: 1.0, source: '', validationEvidence: '',
};

export function CorrectionFactorsPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [list, setList] = useState<CorrectionFactor[]>([]);
  const [biomarkers, setBiomarkers] = useState<Biomarker[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<CorrectionFactor | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);

  const load = () => listCorrectionFactors().then(setList);
  useEffect(() => { void load(); listBiomarkers().then(setBiomarkers); }, []);

  const openNew = () => { setEditing(null); setForm(emptyForm); setShowForm(true); setError(null); };
  const openEdit = (cf: CorrectionFactor) => {
    setEditing(cf);
    let parsed: { factor?: number } = {};
    try { parsed = JSON.parse(cf.parametersJson || '{}'); } catch { /* ignore */ }
    setForm({
      name: cf.name, markerId: cf.markerId ?? '', factorType: cf.factorType,
      factor: typeof parsed.factor === 'number' ? parsed.factor : 1.0,
      source: cf.source, validationEvidence: cf.validationEvidence,
    });
    setShowForm(true); setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const parametersJson = JSON.stringify({ factor: form.factor });
      if (editing) {
        await saveCorrectionFactor({
          id: editing.id, name: form.name, markerId: form.markerId || undefined,
          factorType: form.factorType, source: form.source, validationEvidence: form.validationEvidence,
          parametersJson, active: editing.active, approvalStatus: editing.approvalStatus,
        } as Omit<CorrectionFactor, 'id' | 'createdAt' | 'updatedAt'> & { id: string }, actor);
      } else {
        await saveCorrectionFactor({
          name: form.name, markerId: form.markerId || undefined, factorType: form.factorType,
          source: form.source, validationEvidence: form.validationEvidence, parametersJson,
          active: false, approvalStatus: 'draft',
        } as Omit<CorrectionFactor, 'id' | 'createdAt' | 'updatedAt'>, actor);
      }
      setShowForm(false);
      setForm(emptyForm);
      void load();
    } catch (err) { setError((err as Error).message); }
  };

  const toggle = async (cf: CorrectionFactor) => {
    await saveCorrectionFactor({ ...cf, active: !cf.active }, actor);
    void load();
  };

  const factorValue = (cf: CorrectionFactor): number => {
    try { const p = JSON.parse(cf.parametersJson || '{}'); return typeof p.factor === 'number' ? p.factor : 1.0; } catch { return 1.0; }
  };
  const markerName = (id?: string) => biomarkers.find((b) => b.id === id)?.name ?? (id || '—');

  return (
    <div>
      <PageHeader title="Correction factors" subtitle="User-supplied factors applied by the risk engine" actions={<button className="btn" onClick={openNew}>Register factor</button>} />
      <Card title="Note">
        <p className="text-sm text-navy-700">
          Correction factors are <strong>inactive by default</strong>. When activated, the risk engine
          multiplies the raw ratio by the factor to obtain the corrected MoM. Weight-band lookups are
          supported via the parameters JSON (see the user guide). Supply only validated factors with
          documented sources.
        </p>
      </Card>
      <Card title="Factors" className="mt-4">
        {list.length === 0 ? <EmptyState message="No factors registered." /> : (
          <table className="table-pro">
            <thead><tr><th>Name</th><th>Marker</th><th>Type</th><th>Factor</th><th>Source</th><th>Approval</th><th>Active</th><th></th></tr></thead>
            <tbody>
              {list.map((cf) => (
                <tr key={cf.id}>
                  <td>{cf.name}</td>
                  <td className="text-xs">{markerName(cf.markerId)}</td>
                  <td>{cf.factorType}</td>
                  <td className="font-mono">{factorValue(cf).toFixed(4)}</td>
                  <td className="text-xs">{cf.source}</td>
                  <td><Badge status={cf.approvalStatus === 'approved' ? 'ok' : 'warn'}>{cf.approvalStatus}</Badge></td>
                  <td>{cf.active ? <Badge status="ok">Yes</Badge> : <Badge status="err">No</Badge>}</td>
                  <td className="flex gap-2">
                    <button className="text-xs text-navy-600 hover:underline" onClick={() => openEdit(cf)}>Edit</button>
                    <button className="text-xs text-navy-600 hover:underline" onClick={() => toggle(cf)}>{cf.active ? 'Deactivate' : 'Activate'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="card-header">{editing ? 'Edit correction factor' : 'Register correction factor (inactive)'}</div>
            <form onSubmit={submit} className="p-4 space-y-3">
              <Field label="Name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
              <Field label="Marker">
                <select className="input" value={form.markerId} onChange={(e) => setForm({ ...form, markerId: e.target.value })} required>
                  <option value="">— Select —</option>
                  {biomarkers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
              <Field label="Type">
                <select className="input" value={form.factorType} onChange={(e) => setForm({ ...form, factorType: e.target.value as CorrectionFactor['factorType'] })}>
                  <option value="weight">Weight</option><option value="smoking">Smoking</option><option value="diabetes">Diabetes</option><option value="ivf">IVF</option><option value="population">Population</option><option value="other">Other</option>
                </select>
              </Field>
              <Field label="Multiplicative factor (1.0 = no correction)" hint="correctedMoM = rawRatio × factor">
                <input type="number" step="0.0001" className="input" value={form.factor} onChange={(e) => setForm({ ...form, factor: parseFloat(e.target.value) })} required />
              </Field>
              <Field label="Source"><input className="input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} required /></Field>
              <Field label="Validation evidence"><textarea className="input" rows={2} value={form.validationEvidence} onChange={(e) => setForm({ ...form, validationEvidence: e.target.value })} required /></Field>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="btn">{editing ? 'Save' : 'Register (inactive)'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
