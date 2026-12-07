// Risk configuration service: manages LR distributions, prior-risk tables,
// screening protocols, and the new CorrectionFactorParams shape (with the
// multiplicative factor + weight bands used by the risk engine).
// All parameters are USER-SUPPLIED; nothing is seeded.
import { getDB } from '@/database/db';
import { uid, nowISO } from '@/utils/id';
import { audit } from './auditService';
import { putEncrypted, getEncrypted, getAllEncrypted } from '@/database/encryptedRepo';
import type {
  LRDistribution,
  PriorRiskTable,
  ScreeningProtocol,
  ConditionKey,
} from '@/types/risk';
import type { CorrectionFactor } from '@/types/domain';

// ---------- LR distributions ----------

export async function listLRDistributions(markerId?: string, condition?: ConditionKey): Promise<LRDistribution[]> {
  const all = await getDB().lrDistributions.toArray();
  return all
    .filter((d) => (!markerId || d.markerId === markerId) && (!condition || d.condition === condition))
    .sort((a, b) => (a.markerId < b.markerId ? -1 : 1));
}

export async function saveLRDistribution(
  input: Omit<LRDistribution, 'id'> & { id?: string },
  actor?: { id?: string; username?: string },
): Promise<LRDistribution> {
  if (input.id) {
    const ex = await getDB().lrDistributions.get(input.id);
    if (!ex) throw new Error('LR distribution not found.');
    const u: LRDistribution = { ...ex, ...input, id: ex.id } as LRDistribution;
    await getDB().lrDistributions.put(u);
    await audit('reference', 'lr_update', `Updated LR distribution ${u.id}`, {
      actorId: actor?.id, actorUsername: actor?.username, entityType: 'lr', entityId: u.id,
    });
    return u;
  }
  const d: LRDistribution = { ...(input as Omit<LRDistribution, 'id'>), id: uid('lrd') } as LRDistribution;
  await getDB().lrDistributions.put(d);
  await audit('reference', 'lr_create', `Created LR distribution ${d.id}`, {
    actorId: actor?.id, actorUsername: actor?.username, entityType: 'lr', entityId: d.id,
  });
  return d;
}

// ---------- Prior-risk tables ----------

export async function listPriorRiskTables(condition?: ConditionKey): Promise<PriorRiskTable[]> {
  const all = await getDB().priorRiskTables.toArray();
  return all
    .filter((t) => !condition || t.condition === condition)
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

export async function getActivePriorRiskTable(condition: ConditionKey): Promise<PriorRiskTable | undefined> {
  const all = await getDB().priorRiskTables.toArray();
  return all.find((t) => t.condition === condition && t.active);
}

export async function savePriorRiskTable(
  input: Omit<PriorRiskTable, 'id'> & { id?: string },
  actor?: { id?: string; username?: string },
): Promise<PriorRiskTable> {
  // Only one active table per condition.
  if (input.active) {
    const existing = await getDB().priorRiskTables.toArray();
    for (const t of existing) {
      if (t.condition === input.condition && t.active && t.id !== input.id) {
        t.active = false;
        await getDB().priorRiskTables.put(t);
      }
    }
  }
  if (input.id) {
    const ex = await getDB().priorRiskTables.get(input.id);
    if (!ex) throw new Error('Prior-risk table not found.');
    const u: PriorRiskTable = { ...ex, ...input, id: ex.id } as PriorRiskTable;
    await getDB().priorRiskTables.put(u);
    await audit('reference', 'prior_update', `Updated prior-risk table ${u.name}`, {
      actorId: actor?.id, actorUsername: actor?.username, entityType: 'prior', entityId: u.id,
    });
    return u;
  }
  const t: PriorRiskTable = { ...(input as Omit<PriorRiskTable, 'id'>), id: uid('prt') } as PriorRiskTable;
  await getDB().priorRiskTables.put(t);
  await audit('reference', 'prior_create', `Created prior-risk table ${t.name}`, {
    actorId: actor?.id, actorUsername: actor?.username, entityType: 'prior', entityId: t.id,
  });
  return t;
}

/** CSV import for prior-risk tables. Header: maternalAge,gaDays,risk */
export async function importPriorRiskCSV(
  tableId: string,
  csv: string,
): Promise<{ imported: number; errors: string[] }> {
  const errors: string[] = [];
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error('CSV must have a header and at least one row.');
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const ageIdx = header.indexOf('maternalage');
  const gaIdx = header.indexOf('gadays');
  const riskIdx = header.indexOf('risk');
  if (ageIdx < 0 || gaIdx < 0 || riskIdx < 0) {
    throw new Error('CSV header must include maternalAge, gaDays, risk.');
  }
  const table = await getDB().priorRiskTables.get(tableId);
  if (!table) throw new Error('Prior-risk table not found.');
  const before = table.points.length;
  const pts = [...table.points];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const age = parseFloat(cols[ageIdx]);
    const ga = parseInt(cols[gaIdx], 10);
    const risk = parseFloat(cols[riskIdx]);
    if (!Number.isFinite(age) || age <= 0) { errors.push(`Row ${i + 1}: invalid age.`); continue; }
    if (!Number.isFinite(ga) || ga <= 0) { errors.push(`Row ${i + 1}: invalid gaDays.`); continue; }
    if (!Number.isFinite(risk) || risk < 0 || risk > 1) { errors.push(`Row ${i + 1}: invalid risk (must be 0..1).`); continue; }
    pts.push({ maternalAge: age, gaDays: ga, risk });
  }
  table.points = pts;
  await getDB().priorRiskTables.put(table);
  return { imported: pts.length - before, errors };
}

// ---------- Screening protocols ----------

export async function listProtocols(condition?: ConditionKey): Promise<ScreeningProtocol[]> {
  const all = await getDB().screeningProtocols.toArray();
  return all
    .filter((p) => !condition || p.condition === condition)
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

export async function saveProtocol(
  input: Omit<ScreeningProtocol, 'id'> & { id?: string },
  actor?: { id?: string; username?: string },
): Promise<ScreeningProtocol> {
  if (input.id) {
    const ex = await getDB().screeningProtocols.get(input.id);
    if (!ex) throw new Error('Protocol not found.');
    const u: ScreeningProtocol = { ...ex, ...input, id: ex.id } as ScreeningProtocol;
    await getDB().screeningProtocols.put(u);
    return u;
  }
  const p: ScreeningProtocol = { ...(input as Omit<ScreeningProtocol, 'id'>), id: uid('pro') } as ScreeningProtocol;
  await getDB().screeningProtocols.put(p);
  await audit('screening', 'protocol_save', `Saved protocol ${p.name}`, {
    actorId: actor?.id, actorUsername: actor?.username, entityType: 'protocol', entityId: p.id,
  });
  return p;
}

// ---------- Correction factors (extended shape) ----------
// The risk engine consumes CorrectionFactorParams (with `factor` and optional
// weight bands). We store the extended parameters in the existing
// correctionFactors table's `parametersJson` field and project them through
// this helper.

export function toCorrectionFactorParams(cf: CorrectionFactor): import('@/types/risk').CorrectionFactorParams {
  let parsed: { factor?: number; weightBands?: Array<{ minKg: number; maxKg: number; factor: number }> } = {};
  try { parsed = JSON.parse(cf.parametersJson || '{}'); } catch { /* ignore */ }
  return {
    id: cf.id,
    name: cf.name,
    markerId: cf.markerId ?? '',
    factorType: cf.factorType,
    factor: typeof parsed.factor === 'number' ? parsed.factor : 1.0,
    weightBands: Array.isArray(parsed.weightBands) ? parsed.weightBands : undefined,
    active: cf.active,
    source: cf.source,
    validationEvidence: cf.validationEvidence,
  };
}

export async function listCorrectionFactorParams(): Promise<import('@/types/risk').CorrectionFactorParams[]> {
  const all = await getDB().correctionFactors.toArray();
  return all.map(toCorrectionFactorParams);
}

// ---------- Risk calculation persistence (encrypted) ----------

export interface RiskCalculationRecord {
  id: string;
  episodeId?: string;
  patientId?: string;
  pregnancyId?: string;
  sampleId?: string;
  condition: ConditionKey;
  result: import('@/types/risk').ConditionRiskResult;
  createdAt: string;
}

function projector(r: RiskCalculationRecord): Record<string, string | number | boolean> {
  return {
    episodeId: r.episodeId ?? '',
    patientId: r.patientId ?? '',
    condition: r.condition,
  };
}

export async function saveRiskCalculation(rec: Omit<RiskCalculationRecord, 'id' | 'createdAt'> & { id?: string }): Promise<RiskCalculationRecord> {
  const now = nowISO();
  const full: RiskCalculationRecord = {
    ...rec,
    id: rec.id ?? uid('rsk'),
    createdAt: now,
  };
  await putEncrypted(getDB().riskCalculations, full.id, full, projector);
  return full;
}

export async function listRiskCalculations(episodeId?: string): Promise<RiskCalculationRecord[]> {
  const all = await getAllEncrypted<RiskCalculationRecord>(getDB().riskCalculations);
  return (episodeId ? all.filter((r) => r.episodeId === episodeId) : all)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getRiskCalculation(id: string): Promise<RiskCalculationRecord | undefined> {
  return getEncrypted<RiskCalculationRecord>(getDB().riskCalculations, id);
}
