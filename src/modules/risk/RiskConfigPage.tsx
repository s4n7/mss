// Risk configuration page: LR distributions, prior-risk tables, protocols.
// Everything is user-supplied — nothing is seeded.
import { useEffect, useState } from 'react';
import {
  listLRDistributions, saveLRDistribution,
  listPriorRiskTables, savePriorRiskTable, importPriorRiskCSV,
  listProtocols, saveProtocol,
} from '@/services/riskConfigService';
import { listBiomarkers } from '@/services/configService';
import type { LRDistribution, PriorRiskTable, ScreeningProtocol, ConditionKey } from '@/types/risk';
import type { Biomarker } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';

const CONDITIONS: ConditionKey[] = ['trisomy_21', 'trisomy_18', 'trisomy_13', 'turner', 'sex_chromosome', 'neural_tube_defect', 'pre_eclampsia', 'custom'];

export function RiskConfigPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [tab, setTab] = useState<'lr' | 'prior' | 'protocols'>('lr');
  const [biomarkers, setBiomarkers] = useState<Biomarker[]>([]);
  const [lrs, setLrs] = useState<LRDistribution[]>([]);
  const [priors, setPriors] = useState<PriorRiskTable[]>([]);
  const [protocols, setProtocols] = useState<ScreeningProtocol[]>([]);
  const [showLr, setShowLr] = useState(false);
  const [showPrior, setShowPrior] = useState(false);
  const [showProtocol, setShowProtocol] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [lrForm, setLrForm] = useState({ markerId: '', condition: 'trisomy_21' as ConditionKey, affectedLog10Mean: 0, affectedLog10Sd: 0.3, unaffectedLog10Mean: 0, unaffectedLog10Sd: 0.3, source: '' });
  const [priorForm, setPriorForm] = useState({ name: '', condition: 'trisomy_21' as ConditionKey, active: true, source: '' });
  const [csvText, setCsvText] = useState('');
  const [protocolForm, setProtocolForm] = useState({ name: '', workflow: 'first_trimester', condition: 'trisomy_21' as ConditionKey, active: true, markerIdsCsv: '' });

  const load = async () => {
    setBiomarkers(await listBiomarkers());
    setLrs(await listLRDistributions());
    setPriors(await listPriorRiskTables());
    setProtocols(await listProtocols());
  };
  useEffect(() => { void load(); }, []);

  const submitLr = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    try {
      await saveLRDistribution({ ...lrForm, active: true } as Omit<LRDistribution, 'id'>, actor);
      setShowLr(false);
      setLrForm({ markerId: '', condition: 'trisomy_21', affectedLog10Mean: 0, affectedLog10Sd: 0.3, unaffectedLog10Mean: 0, unaffectedLog10Sd: 0.3, source: '' });
      setLrs(await listLRDistributions());
    } catch (err) { setError((err as Error).message); }
  };

  const submitPrior = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    try {
      const t = await savePriorRiskTable({ ...priorForm, points: [] } as Omit<PriorRiskTable, 'id'>, actor);
      setShowPrior(false);
      setPriorForm({ name: '', condition: 'trisomy_21', active: true, source: '' });
      setPriors(await listPriorRiskTables());
      // open CSV import for the new table
      if (t) { alert(`Created "${t.name}". Use the CSV import below to add points (maternalAge,gaDays,risk).`); }
    } catch (err) { setError((err as Error).message); }
  };

  const doImportCsv = async (tableId: string) => {
    setError(null);
    try {
      const res = await importPriorRiskCSV(tableId, csvText);
      alert(`Imported ${res.imported} rows. ${res.errors.length ? 'Errors: ' + res.errors.join('; ') : ''}`);
      setCsvText('');
      setPriors(await listPriorRiskTables());
    } catch (err) { setError((err as Error).message); }
  };

  const submitProtocol = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    try {
      const markerIds = protocolForm.markerIdsCsv.split(',').map((s) => s.trim()).filter(Boolean);
      await saveProtocol({ name: protocolForm.name, workflow: protocolForm.workflow, condition: protocolForm.condition, markerIds, active: protocolForm.active }, actor);
      setShowProtocol(false);
      setProtocolForm({ name: '', workflow: 'first_trimester', condition: 'trisomy_21', active: true, markerIdsCsv: '' });
      setProtocols(await listProtocols());
    } catch (err) { setError((err as Error).message); }
  };

  const markerName = (id: string) => biomarkers.find((b) => b.id === id)?.name ?? id;

  return (
    <div>
      <PageHeader title="Risk configuration" subtitle="User-supplied LR distributions, prior-risk tables, protocols" />
      <div className="flex gap-2 mb-4">
        {(['lr', 'prior', 'protocols'] as const).map((t) => (
          <button key={t} className={`px-3 py-1.5 rounded-md text-sm ${tab === t ? 'bg-navy-700 text-white' : 'bg-white border border-navy-200 text-navy-700'}`} onClick={() => setTab(t)}>
            {t === 'lr' ? 'LR distributions' : t === 'prior' ? 'Prior-risk tables' : 'Protocols'}
          </button>
        ))}
      </div>
      {error && <div className="card p-3 mb-3 text-sm text-red-700 bg-red-50">{error}</div>}

      {tab === 'lr' && (
        <Card title="Likelihood-ratio distributions (Gaussian on log10 MoM)" actions={<button className="btn btn-secondary" onClick={() => setShowLr(true)}>Add</button>}>
          {lrs.length === 0 ? <EmptyState message="No LR distributions. Add marker×condition distributions to enable risk calculation." /> : (
            <table className="table-pro">
              <thead><tr><th>Marker</th><th>Condition</th><th>Aff. μ</th><th>Aff. σ</th><th>Unaff. μ</th><th>Unaff. σ</th><th>Active</th></tr></thead>
              <tbody>
                {lrs.map((d) => (
                  <tr key={d.id}>
                    <td className="text-xs">{markerName(d.markerId)}</td>
                    <td>{d.condition}</td>
                    <td className="font-mono">{d.affectedLog10Mean}</td>
                    <td className="font-mono">{d.affectedLog10Sd}</td>
                    <td className="font-mono">{d.unaffectedLog10Mean}</td>
                    <td className="font-mono">{d.unaffectedLog10Sd}</td>
                    <td>{d.active ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {showLr && (
            <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
              <div className="card max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
                <div className="card-header">Add LR distribution</div>
                <form onSubmit={submitLr} className="p-4 grid grid-cols-2 gap-3">
                  <Field label="Marker"><select className="input" value={lrForm.markerId} onChange={(e) => setLrForm({ ...lrForm, markerId: e.target.value })} required>{biomarkers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
                  <Field label="Condition"><select className="input" value={lrForm.condition} onChange={(e) => setLrForm({ ...lrForm, condition: e.target.value as ConditionKey })}>{CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
                  <Field label="Affected log10 mean"><input type="number" step="any" className="input" value={lrForm.affectedLog10Mean} onChange={(e) => setLrForm({ ...lrForm, affectedLog10Mean: parseFloat(e.target.value) })} required /></Field>
                  <Field label="Affected log10 SD"><input type="number" step="any" min="0" className="input" value={lrForm.affectedLog10Sd} onChange={(e) => setLrForm({ ...lrForm, affectedLog10Sd: parseFloat(e.target.value) })} required /></Field>
                  <Field label="Unaffected log10 mean"><input type="number" step="any" className="input" value={lrForm.unaffectedLog10Mean} onChange={(e) => setLrForm({ ...lrForm, unaffectedLog10Mean: parseFloat(e.target.value) })} required /></Field>
                  <Field label="Unaffected log10 SD"><input type="number" step="any" min="0" className="input" value={lrForm.unaffectedLog10Sd} onChange={(e) => setLrForm({ ...lrForm, unaffectedLog10Sd: parseFloat(e.target.value) })} required /></Field>
                  <div className="col-span-2"><Field label="Source"><input className="input" value={lrForm.source} onChange={(e) => setLrForm({ ...lrForm, source: e.target.value })} required /></Field></div>
                  <div className="col-span-2 flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setShowLr(false)}>Cancel</button><button type="submit" className="btn">Add</button></div>
                </form>
              </div>
            </div>
          )}
        </Card>
      )}

      {tab === 'prior' && (
        <Card title="Prior-risk tables (maternal age × gestational age)" actions={<button className="btn btn-secondary" onClick={() => setShowPrior(true)}>Add table</button>}>
          {priors.length === 0 ? <EmptyState message="No prior-risk tables." /> : (
            <div className="space-y-3">
              {priors.map((t) => (
                <div key={t.id} className="border border-navy-100 rounded p-3">
                  <div className="flex justify-between items-center">
                    <div><span className="font-medium">{t.name}</span> · {t.condition} · {t.points.length} points · {t.active ? <Badge status="ok">active</Badge> : <Badge status="warn">inactive</Badge>}</div>
                    <div className="text-xs text-navy-500">{t.source}</div>
                  </div>
                  <details className="mt-2">
                    <summary className="text-xs text-navy-600 cursor-pointer">CSV import ({t.points.length} points)</summary>
                    <textarea className="input font-mono text-xs mt-2" rows={3} placeholder="maternalAge,gaDays,risk&#10;30,77,0.001&#10;35,77,0.003" value={csvText} onChange={(e) => setCsvText(e.target.value)} />
                    <button className="btn btn-secondary mt-2" onClick={() => doImportCsv(t.id)}>Import into this table</button>
                  </details>
                </div>
              ))}
            </div>
          )}
          {showPrior && (
            <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
              <div className="card max-w-md w-full mx-4">
                <div className="card-header">New prior-risk table</div>
                <form onSubmit={submitPrior} className="p-4 space-y-3">
                  <Field label="Name"><input className="input" value={priorForm.name} onChange={(e) => setPriorForm({ ...priorForm, name: e.target.value })} required /></Field>
                  <Field label="Condition"><select className="input" value={priorForm.condition} onChange={(e) => setPriorForm({ ...priorForm, condition: e.target.value as ConditionKey })}>{CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
                  <Field label="Active (only one active per condition)"><select className="input" value={priorForm.active ? '1' : '0'} onChange={(e) => setPriorForm({ ...priorForm, active: e.target.value === '1' })}><option value="1">Yes</option><option value="0">No</option></select></Field>
                  <Field label="Source"><input className="input" value={priorForm.source} onChange={(e) => setPriorForm({ ...priorForm, source: e.target.value })} required /></Field>
                  <div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setShowPrior(false)}>Cancel</button><button type="submit" className="btn">Create</button></div>
                </form>
              </div>
            </div>
          )}
        </Card>
      )}

      {tab === 'protocols' && (
        <Card title="Screening protocols" actions={<button className="btn btn-secondary" onClick={() => setShowProtocol(true)}>Add</button>}>
          {protocols.length === 0 ? <EmptyState message="No protocols. (Risk calculation works without protocols — they are optional groupings.)" /> : (
            <table className="table-pro">
              <thead><tr><th>Name</th><th>Workflow</th><th>Condition</th><th>Markers</th><th>Active</th></tr></thead>
              <tbody>
                {protocols.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td><td>{p.workflow}</td><td>{p.condition}</td>
                    <td className="text-xs">{p.markerIds.map(markerName).join(', ')}</td>
                    <td>{p.active ? <Badge status="ok">Yes</Badge> : <Badge status="warn">No</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {showProtocol && (
            <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
              <div className="card max-w-md w-full mx-4">
                <div className="card-header">New protocol</div>
                <form onSubmit={submitProtocol} className="p-4 space-y-3">
                  <Field label="Name"><input className="input" value={protocolForm.name} onChange={(e) => setProtocolForm({ ...protocolForm, name: e.target.value })} required /></Field>
                  <Field label="Workflow"><input className="input" value={protocolForm.workflow} onChange={(e) => setProtocolForm({ ...protocolForm, workflow: e.target.value })} required /></Field>
                  <Field label="Condition"><select className="input" value={protocolForm.condition} onChange={(e) => setProtocolForm({ ...protocolForm, condition: e.target.value as ConditionKey })}>{CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
                  <Field label="Marker IDs (comma-separated biomarker IDs)"><input className="input" value={protocolForm.markerIdsCsv} onChange={(e) => setProtocolForm({ ...protocolForm, markerIdsCsv: e.target.value })} /></Field>
                  <Field label="Active"><select className="input" value={protocolForm.active ? '1' : '0'} onChange={(e) => setProtocolForm({ ...protocolForm, active: e.target.value === '1' })}><option value="1">Yes</option><option value="0">No</option></select></Field>
                  <div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setShowProtocol(false)}>Cancel</button><button type="submit" className="btn">Create</button></div>
                </form>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
