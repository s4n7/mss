// MoM workbench: compute raw ratio for a given measured value against an
// approved reference median. Clinical corrections are explicitly NOT applied.
import { useEffect, useState } from 'react';
import { listBiomarkers, findReferenceMedian } from '@/services/configService';
import { computeRawRatio, RAW_RATIO_LABEL } from '@/domain/clinicalEngine';
import type { Biomarker, SampleType } from '@/types/domain';
import { Card, PageHeader, Field, Badge } from '@/components/ui';

export function MomWorkbenchPage() {
  const [biomarkers, setBiomarkers] = useState<Biomarker[]>([]);
  const [markerId, setMarkerId] = useState('');
  const [unit, setUnit] = useState('');
  const [specimen, setSpecimen] = useState<SampleType>('serum');
  const [measured, setMeasured] = useState(0);
  const [gaDays, setGaDays] = useState(91);
  const [result, setResult] = useState<null | { rawRatio: number; warnings: string[]; median?: number; dataset?: { name: string; approvalStatus: string } }>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { listBiomarkers().then(setBiomarkers); }, []);

  const compute = async () => {
    setError(null);
    setResult(null);
    try {
      const bm = biomarkers.find((b) => b.id === markerId);
      const u = unit || bm?.unit || '';
      if (!u) throw new Error('Unit required.');
      const ref = await findReferenceMedian({ markerId, unit: u, specimen, gaDays });
      const r = computeRawRatio({ measuredValue: measured, referenceMedian: ref.median?.medianValue ?? 0 });
      if (!r) { setError('Could not compute raw ratio.'); return; }
      setResult({
        rawRatio: r.rawRatio,
        warnings: [...r.warnings, ...ref.warnings],
        median: ref.median?.medianValue,
        dataset: ref.dataset ? { name: ref.dataset.name, approvalStatus: ref.dataset.approvalStatus } : undefined,
      });
    } catch (err) { setError((err as Error).message); }
  };

  return (
    <div>
      <PageHeader title="MoM workbench" subtitle="Intermediate raw-ratio computation" />
      <Card title="Inputs">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Biomarker">
            <select className="input" value={markerId} onChange={(e) => { setMarkerId(e.target.value); const bm = biomarkers.find((b) => b.id === e.target.value); if (bm) setUnit(bm.unit); }}>
              <option value="">— Select —</option>
              {biomarkers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Unit"><input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>
          <Field label="Specimen"><select className="input" value={specimen} onChange={(e) => setSpecimen(e.target.value as SampleType)}><option value="serum">Serum</option><option value="plasma">Plasma</option><option value="whole_blood">Whole blood</option><option value="amniotic_fluid">Amniotic fluid</option></select></Field>
          <Field label="GA (days)"><input type="number" className="input" value={gaDays} onChange={(e) => setGaDays(parseInt(e.target.value, 10))} /></Field>
          <Field label="Measured value"><input type="number" step="any" className="input" value={measured} onChange={(e) => setMeasured(parseFloat(e.target.value))} /></Field>
          <div className="flex items-end"><button className="btn" onClick={compute}>Compute raw ratio</button></div>
        </div>
      </Card>

      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
      {result && (
        <Card title="Result" className="mt-4">
          <dl className="text-sm space-y-2">
            <div className="flex justify-between"><dt className="text-navy-500">Reference median</dt><dd>{result.median ?? '— (no approved match)'}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Reference source</dt><dd>{result.dataset?.name ?? '—'} {result.dataset && <Badge status={result.dataset.approvalStatus === 'approved' ? 'ok' : 'warn'}>{result.dataset.approvalStatus}</Badge>}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Raw ratio</dt><dd className="font-mono text-lg">{Number.isFinite(result.rawRatio) ? result.rawRatio.toFixed(4) : 'NaN'}</dd></div>
          </dl>
          <div className="mt-3 p-3 bg-amber-50 border-l-4 border-amber-400 text-xs text-amber-900">
            <strong>{RAW_RATIO_LABEL}</strong>
            <p className="mt-1">Clinical corrections are DISABLED. This value must not be reported as a clinical MoM.</p>
          </div>
          {result.warnings.length > 0 && (
            <ul className="mt-3 text-xs text-amber-700 list-disc list-inside">
              {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
