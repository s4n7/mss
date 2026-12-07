// Quality control page: controls + observations + Levey-Jennings chart.
import { useEffect, useState, useMemo } from 'react';
import { listQCControls, saveQCControl, listQCObservations, recordQCObservation, listBiomarkers } from '@/services/configService';
import type { QCControl, QCObservation, Biomarker, QCControlLevel } from '@/types/domain';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';

export function QualityControlPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [controls, setControls] = useState<QCControl[]>([]);
  const [biomarkers, setBiomarkers] = useState<Biomarker[]>([]);
  const [observations, setObservations] = useState<QCObservation[]>([]);
  const [selectedControl, setSelectedControl] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', markerId: '', level: 'normal' as QCControlLevel, targetMean: 0, standardDeviation: 0, unit: '', lotNumber: '' });
  const [obsValue, setObsValue] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = () => listQCControls().then(setControls);
  useEffect(() => { void load(); listBiomarkers().then(setBiomarkers); }, []);
  useEffect(() => { if (selectedControl) listQCObservations(selectedControl).then(setObservations); else setObservations([]); }, [selectedControl]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await saveQCControl({ ...form, active: true });
      setShowForm(false);
      setForm({ name: '', markerId: '', level: 'normal', targetMean: 0, standardDeviation: 0, unit: '', lotNumber: '' });
      void load();
    } catch (err) { setError((err as Error).message); }
  };

  const recordObs = async () => {
    setError(null);
    try {
      const ctrl = controls.find((c) => c.id === selectedControl);
      if (!ctrl) throw new Error('Select a control.');
      await recordQCObservation({ controlId: selectedControl, observedValue: obsValue, unit: ctrl.unit }, undefined, actor);
      setObsValue(0);
      listQCObservations(selectedControl).then(setObservations);
    } catch (err) { setError((err as Error).message); }
  };

  // Levey-Jennings chart data (last 20 observations, oldest-first).
  const chartData = useMemo(() => {
    const ctrl = controls.find((c) => c.id === selectedControl);
    if (!ctrl) return null;
    const data = [...observations].reverse().slice(-20);
    if (data.length === 0) return { ctrl, data: [] as QCObservation[] };
    const min = Math.min(...data.map((o) => o.observedValue), ctrl.targetMean - 4 * ctrl.standardDeviation);
    const max = Math.max(...data.map((o) => o.observedValue), ctrl.targetMean + 4 * ctrl.standardDeviation);
    return { ctrl, data, min, max };
  }, [controls, selectedControl, observations]);

  return (
    <div>
      <PageHeader title="Quality control" subtitle="Westgard rules — limits are user-supplied, never invented" actions={<button className="btn" onClick={() => setShowForm(true)}>New control</button>} />
      <Card title="Controls">
        {controls.length === 0 ? <EmptyState message="No controls." /> : (
          <table className="table-pro">
            <thead><tr><th>Name</th><th>Marker</th><th>Level</th><th>Target</th><th>SD</th><th>Unit</th><th></th></tr></thead>
            <tbody>
              {controls.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td className="text-xs">{c.markerId}</td>
                  <td>{c.level}</td>
                  <td>{c.targetMean}</td>
                  <td>{c.standardDeviation}</td>
                  <td>{c.unit}</td>
                  <td><button className="text-xs text-navy-600 hover:underline" onClick={() => setSelectedControl(c.id)}>Observations</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {selectedControl && chartData && (
        <Card title={`Levey-Jennings — ${chartData.ctrl.name}`} className="mt-4">
          <div className="flex gap-3 items-end mb-3">
            <Field label="Observed value"><input type="number" step="any" className="input" value={obsValue} onChange={(e) => setObsValue(parseFloat(e.target.value))} /></Field>
            <button className="btn" onClick={recordObs}>Record</button>
          </div>
          {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
          {/* SVG Levey-Jennings chart */}
          {chartData.data.length === 0 ? <EmptyState message="No observations yet." /> : (
            <div className="overflow-x-auto">
              <svg width="600" height="240" className="bg-white border border-navy-100">
                {(() => {
                  const W = 600, H = 240, pad = 30;
                  const { ctrl, data, min, max } = chartData as { ctrl: QCControl; data: QCObservation[]; min: number; max: number };
                  const range = (max as number) - (min as number) || 1;
                  const x = (i: number) => pad + (i * (W - 2 * pad)) / Math.max(1, data.length - 1);
                  const y = (v: number) => H - pad - ((v - (min as number)) / range) * (H - 2 * pad);
                  const lines = [-3, -2, 2, 3].map((s) => (
                    <line key={s} x1={pad} x2={W - pad} y1={y(ctrl.targetMean + s * ctrl.standardDeviation)} y2={y(ctrl.targetMean + s * ctrl.standardDeviation)} stroke={Math.abs(s) === 3 ? '#dc2626' : '#d9a300'} strokeWidth="1" strokeDasharray="4 4" />
                  ));
                  const mean = <line x1={pad} x2={W - pad} y1={y(ctrl.targetMean)} y2={y(ctrl.targetMean)} stroke="#1d2e50" strokeWidth="1.5" />;
                  const pts = data.map((o, i) => `${x(i)},${y(o.observedValue)}`).join(' ');
                  const dots = data.map((o, i) => <circle key={o.id} cx={x(i)} cy={y(o.observedValue)} r="3" fill={o.evaluation === 'reject' ? '#dc2626' : o.evaluation === 'review' ? '#d9a300' : '#1d2e50'} />);
                  return <g>{lines}{mean}<polyline points={pts} fill="none" stroke="#3c609e" strokeWidth="1.5" />{dots}</g>;
                })()}
              </svg>
            </div>
          )}
          <table className="table-pro mt-3">
            <thead><tr><th>Date</th><th>Value</th><th>Z</th><th>Evaluation</th><th>Rules</th></tr></thead>
            <tbody>
              {observations.slice(0, 20).map((o) => {
                const ctrl = chartData.ctrl;
                const z = (o.observedValue - ctrl.targetMean) / ctrl.standardDeviation;
                return (
                  <tr key={o.id}>
                    <td className="text-xs">{new Date(o.observationDate).toLocaleString()}</td>
                    <td>{o.observedValue}</td>
                    <td>{z.toFixed(2)}</td>
                    <td><Badge status={o.evaluation === 'accept' ? 'ok' : o.evaluation === 'review' ? 'warn' : 'err'}>{o.evaluation}</Badge></td>
                    <td className="text-xs">{o.violatedRules.join(', ') || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="card max-w-lg w-full mx-4">
            <div className="card-header">New QC control</div>
            <form onSubmit={submit} className="p-4 grid grid-cols-2 gap-3">
              <div className="col-span-2"><Field label="Name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field></div>
              <Field label="Marker"><select className="input" value={form.markerId} onChange={(e) => setForm({ ...form, markerId: e.target.value })} required>{biomarkers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="Level"><select className="input" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value as QCControlLevel })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></Field>
              <Field label="Target mean"><input type="number" step="any" className="input" value={form.targetMean} onChange={(e) => setForm({ ...form, targetMean: parseFloat(e.target.value) })} required /></Field>
              <Field label="Standard deviation"><input type="number" step="any" min="0" className="input" value={form.standardDeviation} onChange={(e) => setForm({ ...form, standardDeviation: parseFloat(e.target.value) })} required /></Field>
              <Field label="Unit"><input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required /></Field>
              <Field label="Lot number"><input className="input" value={form.lotNumber} onChange={(e) => setForm({ ...form, lotNumber: e.target.value })} /></Field>
              {error && <p className="col-span-2 text-sm text-red-600">{error}</p>}
              <div className="col-span-2 flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="btn">Create</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
