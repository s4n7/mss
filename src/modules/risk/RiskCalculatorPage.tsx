// Risk calculator page: pick an episode, compute risk for selected conditions,
// show the full pipeline (raw ratio → corrected MoM → LR → prior → posterior).
import { useEffect, useState } from 'react';
import { listEpisodes } from '@/services/episodeService';
import { calculateEpisodeRisk, latestRiskForEpisode } from '@/services/riskService';
import { ALL_CONDITIONS } from '@/domain/riskEngine';
import type { ScreeningEpisode } from '@/types/domain';
import type { ConditionRiskResult, ConditionKey } from '@/types/risk';
import { Card, PageHeader, Field, EmptyState, Badge } from '@/components/ui';
import { useAuth } from '@/app/auth';

const CONDITION_LABELS: Record<ConditionKey, string> = {
  trisomy_21: 'Trisomy 21', trisomy_18: 'Trisomy 18', trisomy_13: 'Trisomy 13',
  turner: 'Turner', sex_chromosome: 'Sex chromosome', neural_tube_defect: 'Neural tube defect',
  pre_eclampsia: 'Pre-eclampsia', custom: 'Custom',
};

function fmt(v: number | null, digits = 4): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return v.toFixed(digits);
}

export function RiskCalculatorPage() {
  const { user } = useAuth();
  const actor = { id: user?.id, username: user?.username };
  const [episodes, setEpisodes] = useState<ScreeningEpisode[]>([]);
  const [selected, setSelected] = useState('');
  const [conditions, setConditions] = useState<ConditionKey[]>(['trisomy_21', 'trisomy_18']);
  const [results, setResults] = useState<ConditionRiskResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { listEpisodes({}).then(setEpisodes); }, []);

  const toggleCondition = (c: ConditionKey) => {
    setConditions((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const compute = async () => {
    setError(null); setLoading(true); setResults(null);
    try {
      const res = await calculateEpisodeRisk({ episodeId: selected, conditions }, actor);
      setResults(res.results);
    } catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  };

  const loadLatest = async () => {
    setError(null);
    try {
      const latest = await latestRiskForEpisode(selected);
      setResults(latest.length ? latest : null);
    } catch (err) { setError((err as Error).message); }
  };

  return (
    <div>
      <PageHeader title="Risk calculator" subtitle="User-parameterized multianalyte serum screening risk" />
      <Card title="Inputs">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Screening episode">
            <select className="input" value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option value="">— Select —</option>
              {episodes.map((e) => <option key={e.id} value={e.id}>{e.workflow} · {e.episodeDate}</option>)}
            </select>
          </Field>
          <Field label="Conditions to compute">
            <div className="flex flex-wrap gap-2 mt-1">
              {ALL_CONDITIONS.map((c) => (
                <label key={c} className="flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={conditions.includes(c)} onChange={() => toggleCondition(c)} />
                  {CONDITION_LABELS[c]}
                </label>
              ))}
            </div>
          </Field>
        </div>
        <div className="flex justify-end gap-2 mt-3">
          <button className="btn btn-secondary" disabled={!selected} onClick={loadLatest}>Load latest</button>
          <button className="btn" disabled={!selected || conditions.length === 0 || loading} onClick={compute}>
            {loading ? 'Computing…' : 'Compute risk'}
          </button>
        </div>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      </Card>

      {!results ? <EmptyState message="Select an episode and compute risk." /> : (
        <div className="mt-4 space-y-4">
          {results.map((r) => (
            <Card key={r.condition} title={`${CONDITION_LABELS[r.condition]} — ${r.configured ? 'computed' : 'unconfigured'}`}>
              {!r.configured && <Badge status="warn">Unconfigured — see warnings</Badge>}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-2">
                <div className="card p-3"><div className="text-xs text-navy-500">Prior risk</div><div className="text-lg font-semibold">{fmt(r.priorRisk, 6)}</div></div>
                <div className="card p-3"><div className="text-xs text-navy-500">Combined LR</div><div className="text-lg font-semibold">{fmt(r.combinedLr, 4)}</div></div>
                <div className="card p-3"><div className="text-xs text-navy-500">Posterior odds</div><div className="text-lg font-semibold">{fmt(r.posteriorOdds, 4)}</div></div>
                <div className="card p-3"><div className="text-xs text-navy-500">Posterior risk</div><div className="text-lg font-semibold text-navy-800">{fmt(r.posteriorRisk, 6)}</div></div>
                <div className="card p-3 bg-navy-50"><div className="text-xs text-navy-500">Risk ratio</div><div className="text-lg font-semibold">{r.riskRatio ?? '—'}</div></div>
              </div>
              {r.markers.length > 0 && (
                <table className="table-pro mt-3">
                  <thead><tr><th>Marker</th><th>Measured</th><th>Ref median</th><th>Raw ratio</th><th>Correction</th><th>Corrected MoM</th><th>log10 MoM</th><th>LR</th></tr></thead>
                  <tbody>
                    {r.markers.map((m) => (
                      <tr key={m.markerId}>
                        <td className="font-mono text-xs">{m.markerId}</td>
                        <td>{fmt(m.measuredValue, 3)}</td>
                        <td>{m.referenceMedian != null ? fmt(m.referenceMedian, 4) : '—'}</td>
                        <td>{m.rawRatio != null ? fmt(m.rawRatio, 4) : '—'}</td>
                        <td className="text-xs">{m.correctionApplied ? `${m.correctionApplied.name} (×${m.correctionApplied.factor.toFixed(4)})` : 'none'}</td>
                        <td>{m.correctedMoM != null ? fmt(m.correctedMoM, 4) : '—'}</td>
                        <td>{m.log10MoM != null ? fmt(m.log10MoM, 4) : '—'}</td>
                        <td>{m.lr != null ? fmt(m.lr, 4) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {r.warnings.length > 0 && (
                <ul className="mt-2 text-xs text-amber-700 list-disc list-inspace">
                  {r.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              )}
              {r.markers.flatMap((m) => m.warnings).length > 0 && (
                <details className="mt-2 text-xs text-amber-700">
                  <summary>Per-marker warnings</summary>
                  <ul className="list-disc list-inside">
                    {r.markers.flatMap((m, i) => m.warnings.map((w, j) => <li key={`${i}-${j}`}>{m.markerId}: {w}</li>))}
                  </ul>
                </details>
              )}
            </Card>
          ))}
        </div>
      )}
      <p className="text-xs text-navy-500 mt-3">
        All statistical parameters (reference medians, correction factors, LR distributions, prior-risk
        tables) are user-supplied. With no configuration the result is "unconfigured" rather than a number.
        See <code>docs/CLINICAL_VALIDATION.md</code>.
      </p>
    </div>
  );
}
