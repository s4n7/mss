// Configuration services for biomarkers, instruments, assays, reagent lots,
// reference datasets/medians, correction factors, QC controls/observations.
// These are NON-PII laboratory configuration tables; stored in plain Dexie.
import { getDB } from '@/database/db';
import { uid, nowISO } from '@/utils/id';
import { audit } from './auditService';
import { evaluateQC, DEFAULT_WESTGARD_CONFIG, type WestgardConfig } from '@/domain/qcEngine';
import { matchReferenceMedian } from '@/domain/clinicalEngine';
import type {
  Biomarker,
  Instrument,
  Assay,
  ReagentLot,
  ReferenceDataset,
  ReferenceMedian,
  CorrectionFactor,
  QCControl,
  QCObservation,
  Setting,
  SampleType,
} from '@/types/domain';

// ---------- Biomarkers ----------

export async function listBiomarkers(includeInactive = false): Promise<Biomarker[]> {
  const all = await getDB().biomarkers.toArray();
  return all
    .filter((b) => includeInactive || b.active)
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

export async function getBiomarker(id: string): Promise<Biomarker | undefined> {
  return getDB().biomarkers.get(id);
}

export async function saveBiomarker(
  input: Omit<Biomarker, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor?: { id?: string; username?: string },
): Promise<Biomarker> {
  const now = nowISO();
  if (input.id) {
    const existing = await getDB().biomarkers.get(input.id);
    if (!existing) throw new Error('Biomarker not found.');
    const updated: Biomarker = { ...existing, ...input, updatedAt: now };
    await getDB().biomarkers.put(updated);
    await audit('settings', 'biomarker_update', `Updated biomarker ${updated.name}`, {
      actorId: actor?.id,
      actorUsername: actor?.username,
      entityType: 'biomarker',
      entityId: updated.id,
    });
    return updated;
  }
  const bm: Biomarker = {
    ...input,
    id: uid('bio'),
    createdAt: now,
    updatedAt: now,
  } as Biomarker;
  await getDB().biomarkers.put(bm);
  await audit('settings', 'biomarker_create', `Created biomarker ${bm.name}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'biomarker',
    entityId: bm.id,
  });
  return bm;
}

// ---------- Instruments / Assays / Reagent lots ----------

export async function listInstruments(): Promise<Instrument[]> {
  return (await getDB().instruments.toArray()).sort((a, b) => (a.name < b.name ? -1 : 1));
}
export async function saveInstrument(input: Omit<Instrument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<Instrument> {
  const now = nowISO();
  if (input.id) {
    const ex = await getDB().instruments.get(input.id);
    if (!ex) throw new Error('Instrument not found.');
    const u: Instrument = { ...ex, ...input, updatedAt: now };
    await getDB().instruments.put(u);
    return u;
  }
  const it: Instrument = { ...(input as Omit<Instrument, 'id' | 'createdAt' | 'updatedAt'>), id: uid('ins'), createdAt: now, updatedAt: now } as Instrument;
  await getDB().instruments.put(it);
  return it;
}

export async function listAssays(): Promise<Assay[]> {
  return (await getDB().assays.toArray()).sort((a, b) => (a.name < b.name ? -1 : 1));
}
export async function saveAssay(input: Omit<Assay, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<Assay> {
  const now = nowISO();
  if (input.id) {
    const ex = await getDB().assays.get(input.id);
    if (!ex) throw new Error('Assay not found.');
    const u: Assay = { ...ex, ...input, updatedAt: now };
    await getDB().assays.put(u);
    return u;
  }
  const a: Assay = { ...(input as Omit<Assay, 'id' | 'createdAt' | 'updatedAt'>), id: uid('asy'), createdAt: now, updatedAt: now } as Assay;
  await getDB().assays.put(a);
  return a;
}

export async function listReagentLots(): Promise<ReagentLot[]> {
  return (await getDB().reagentLots.toArray()).sort((a, b) => (a.lotNumber < b.lotNumber ? -1 : 1));
}
export async function saveReagentLot(input: Omit<ReagentLot, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<ReagentLot> {
  const now = nowISO();
  if (input.id) {
    const ex = await getDB().reagentLots.get(input.id);
    if (!ex) throw new Error('Reagent lot not found.');
    const u: ReagentLot = { ...ex, ...input, updatedAt: now };
    await getDB().reagentLots.put(u);
    return u;
  }
  const r: ReagentLot = { ...(input as Omit<ReagentLot, 'id' | 'createdAt' | 'updatedAt'>), id: uid('lot'), createdAt: now, updatedAt: now } as ReagentLot;
  await getDB().reagentLots.put(r);
  return r;
}

// ---------- Reference datasets & medians ----------

export async function listReferenceDatasets(): Promise<ReferenceDataset[]> {
  return (await getDB().referenceDatasets.toArray()).sort((a, b) => (a.name < b.name ? -1 : 1));
}
export async function getReferenceDataset(id: string): Promise<ReferenceDataset | undefined> {
  return getDB().referenceDatasets.get(id);
}
export async function saveReferenceDataset(
  input: Omit<ReferenceDataset, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor?: { id?: string; username?: string },
): Promise<ReferenceDataset> {
  const now = nowISO();
  if (input.id) {
    const ex = await getDB().referenceDatasets.get(input.id);
    if (!ex) throw new Error('Reference dataset not found.');
    const u: ReferenceDataset = { ...ex, ...input, version: ex.version + 1, updatedAt: now };
    await getDB().referenceDatasets.put(u);
    await audit('reference', 'update', `Updated reference dataset ${u.name}`, {
      actorId: actor?.id,
      actorUsername: actor?.username,
      entityType: 'reference',
      entityId: u.id,
    });
    return u;
  }
  const ds: ReferenceDataset = {
    ...(input as Omit<ReferenceDataset, 'id' | 'createdAt' | 'updatedAt'>),
    id: uid('ref'),
    version: 1,
    createdAt: now,
    updatedAt: now,
  } as ReferenceDataset;
  await getDB().referenceDatasets.put(ds);
  await audit('reference', 'create', `Created reference dataset ${ds.name}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'reference',
    entityId: ds.id,
  });
  return ds;
}

export async function setReferenceDatasetStatus(
  id: string,
  status: ReferenceDataset['approvalStatus'],
  actor?: { id?: string; username?: string },
): Promise<void> {
  const ds = await getReferenceDataset(id);
  if (!ds) throw new Error('Reference dataset not found.');
  ds.approvalStatus = status;
  if (status === 'approved') ds.approvalDate = nowISO().slice(0, 10);
  ds.updatedAt = nowISO();
  await getDB().referenceDatasets.put(ds);
  await audit('reference', 'status', `Reference dataset ${ds.name} → ${status}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'reference',
    entityId: id,
  });
}

export async function listReferenceMedians(datasetId?: string): Promise<ReferenceMedian[]> {
  const all = await getDB().referenceMedians.toArray();
  return (datasetId ? all.filter((m) => m.datasetId === datasetId) : all).sort((a, b) => a.gaDays - b.gaDays);
}

export async function addReferenceMedian(input: Omit<ReferenceMedian, 'id' | 'createdAt' | 'updatedAt'>): Promise<ReferenceMedian> {
  const now = nowISO();
  const m: ReferenceMedian = { ...input, id: uid('med'), createdAt: now, updatedAt: now };
  await getDB().referenceMedians.put(m);
  return m;
}

export async function bulkAddReferenceMedians(medians: Array<Omit<ReferenceMedian, 'id' | 'createdAt' | 'updatedAt'>>): Promise<number> {
  const now = nowISO();
  const records = medians.map((m) => ({ ...m, id: uid('med'), createdAt: now, updatedAt: now }));
  await getDB().referenceMedians.bulkPut(records);
  return records.length;
}

/**
 * CSV import of reference medians for a dataset.
 * Expected columns: gaDays, medianValue (header row required).
 * Returns the number of imported rows. Throws on validation failure.
 */
export async function importReferenceMediansCSV(
  datasetId: string,
  csv: string,
  shared: { markerId: string; unit: string; specimen: SampleType; pregnancyType?: string; fetalCount?: number; instrumentId?: string; assayId?: string },
): Promise<{ imported: number; errors: string[] }> {
  const errors: string[] = [];
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must contain a header row and at least one data row.');
  }
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const gaIdx = header.indexOf('gadays');
  const medIdx = header.indexOf('medianvalue');
  if (gaIdx < 0 || medIdx < 0) {
    throw new Error('CSV header must include "gaDays" and "medianValue".');
  }
  const records: Array<Omit<ReferenceMedian, 'id' | 'createdAt' | 'updatedAt'>> = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const ga = parseInt(cols[gaIdx], 10);
    const med = parseFloat(cols[medIdx]);
    if (!Number.isFinite(ga) || ga < 0 || ga > 365) {
      errors.push(`Row ${i + 1}: invalid gaDays "${cols[gaIdx]}".`);
      continue;
    }
    if (!Number.isFinite(med) || med <= 0) {
      errors.push(`Row ${i + 1}: invalid medianValue "${cols[medIdx]}".`);
      continue;
    }
    records.push({
      datasetId,
      markerId: shared.markerId,
      unit: shared.unit,
      pregnancyType: shared.pregnancyType as ReferenceMedian['pregnancyType'],
      fetalCount: shared.fetalCount,
      instrumentId: shared.instrumentId,
      assayId: shared.assayId,
      specimen: shared.specimen,
      gaDays: ga,
      medianValue: med,
    });
  }
  if (records.length > 0) await bulkAddReferenceMedians(records);
  return { imported: records.length, errors };
}

/**
 * Find the matching reference median for a given set of conditions.
 * See clinicalEngine.matchReferenceMedian for the strict compatibility rules.
 */
export async function findReferenceMedian(input: {
  markerId: string;
  unit: string;
  specimen: SampleType;
  pregnancyType?: string;
  fetalCount?: number;
  instrumentId?: string;
  assayId?: string;
  gaDays: number;
}): Promise<{ median: ReferenceMedian | null; warnings: string[]; dataset?: ReferenceDataset }> {
  const allMedians = await getDB().referenceMedians.toArray();
  const datasetIds = [...new Set(allMedians.map((m) => m.datasetId))];
  const datasets = await getDB().referenceDatasets.bulkGet(datasetIds);
  const datasetMap = new Map(datasets.filter(Boolean).map((d) => [d!.id, d!]));

  const candidates = allMedians.map((m) => {
    const ds = datasetMap.get(m.datasetId);
    return {
      id: m.id,
      datasetId: m.datasetId,
      markerId: m.markerId,
      unit: m.unit,
      specimen: m.specimen,
      pregnancyType: m.pregnancyType,
      fetalCount: m.fetalCount,
      instrumentId: m.instrumentId,
      assayId: m.assayId,
      gaDays: m.gaDays,
      medianValue: m.medianValue,
      datasetApprovalStatus: ds?.approvalStatus ?? 'draft',
      datasetEffectiveFrom: ds?.effectiveFrom,
      datasetEffectiveTo: ds?.effectiveTo,
    };
  });

  const result = matchReferenceMedian(input, candidates);
  if (!result.matched) return { median: null, warnings: result.warnings };
  const median = allMedians.find((m) => m.id === result.matched!.id)!;
  return { median, warnings: result.warnings, dataset: datasetMap.get(median.datasetId) };
}

// ---------- Correction factors ----------

export async function listCorrectionFactors(): Promise<CorrectionFactor[]> {
  return (await getDB().correctionFactors.toArray()).sort((a, b) => (a.name < b.name ? -1 : 1));
}
export async function saveCorrectionFactor(
  input: Omit<CorrectionFactor, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  actor?: { id?: string; username?: string },
): Promise<CorrectionFactor> {
  const now = nowISO();
  // CRITICAL: correction factors are INACTIVE by default.
  if (!input.id && input.active) {
    throw new Error('New correction factors must be created inactive (clinical safety).');
  }
  if (input.id) {
    const ex = await getDB().correctionFactors.get(input.id);
    if (!ex) throw new Error('Correction factor not found.');
    const u: CorrectionFactor = { ...ex, ...input, updatedAt: now };
    await getDB().correctionFactors.put(u);
    await audit('correction', 'update', `Updated correction factor ${u.name}`, {
      actorId: actor?.id,
      actorUsername: actor?.username,
      entityType: 'correction',
      entityId: u.id,
    });
    return u;
  }
  const cf: CorrectionFactor = {
    ...(input as Omit<CorrectionFactor, 'id' | 'createdAt' | 'updatedAt'>),
    id: uid('cor'),
    createdAt: now,
    updatedAt: now,
  } as CorrectionFactor;
  await getDB().correctionFactors.put(cf);
  await audit('correction', 'create', `Created correction factor ${cf.name} (inactive)`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'correction',
    entityId: cf.id,
  });
  return cf;
}

// ---------- QC controls & observations ----------

export async function listQCControls(): Promise<QCControl[]> {
  return (await getDB().qcControls.toArray()).sort((a, b) => (a.name < b.name ? -1 : 1));
}
export async function saveQCControl(input: Omit<QCControl, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<QCControl> {
  const now = nowISO();
  if (input.id) {
    const ex = await getDB().qcControls.get(input.id);
    if (!ex) throw new Error('QC control not found.');
    const u: QCControl = { ...ex, ...input, updatedAt: now };
    await getDB().qcControls.put(u);
    return u;
  }
  if (!Number.isFinite(input.targetMean) || !Number.isFinite(input.standardDeviation) || input.standardDeviation <= 0) {
    throw new Error('QC control requires finite target mean and positive SD.');
  }
  const c: QCControl = { ...(input as Omit<QCControl, 'id' | 'createdAt' | 'updatedAt'>), id: uid('qcc'), createdAt: now, updatedAt: now } as QCControl;
  await getDB().qcControls.put(c);
  return c;
}

export async function listQCObservations(controlId?: string): Promise<QCObservation[]> {
  const all = await getDB().qcObservations.toArray();
  return (controlId ? all.filter((o) => o.controlId === controlId) : all).sort((a, b) =>
    a.observationDate < b.observationDate ? 1 : -1,
  );
}

export async function recordQCObservation(
  input: {
    controlId: string;
    observedValue: number;
    unit: string;
    observationDate?: string;
    instrumentId?: string;
    reagentLotId?: string;
    operatorId?: string;
    notes?: string;
  },
  westgardConfig: WestgardConfig = DEFAULT_WESTGARD_CONFIG,
  actor?: { id?: string; username?: string },
): Promise<QCObservation> {
  const ctrl = await getDB().qcControls.get(input.controlId);
  if (!ctrl) throw new Error('QC control not found.');
  if (!Number.isFinite(input.observedValue)) throw new Error('Observed value must be finite.');
  // Fetch prior observations for trend rules.
  const priors = (await listQCObservations(input.controlId))
    .sort((a, b) => (a.observationDate < b.observationDate ? -1 : 1))
    .map((o) => o.observedValue);
  const ev = evaluateQC({
    observed: input.observedValue,
    targetMean: ctrl.targetMean,
    sd: ctrl.standardDeviation,
    priorObservations: priors,
    config: westgardConfig,
  });
  const obs: QCObservation = {
    id: uid('qco'),
    controlId: input.controlId,
    markerId: ctrl.markerId,
    observedValue: input.observedValue,
    unit: input.unit,
    observationDate: input.observationDate ?? nowISO(),
    instrumentId: input.instrumentId,
    reagentLotId: input.reagentLotId,
    operatorId: input.operatorId,
    evaluation: ev.status,
    violatedRules: ev.violatedRules,
    notes: input.notes,
    createdAt: nowISO(),
  };
  await getDB().qcObservations.put(obs);
  await audit('qc', 'observe', `QC observation: ${ev.status} (${ev.violatedRules.join(',') || 'ok'})`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'qc',
    entityId: obs.id,
    severity: ev.status === 'reject' ? 'error' : ev.status === 'review' ? 'warning' : 'info',
  });
  return obs;
}

// ---------- Settings ----------

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await getDB().settings.get(key);
  if (!s) return fallback;
  try {
    return JSON.parse(s.value) as T;
  } catch {
    return fallback;
  }
}
export async function setSetting<T>(key: string, value: T): Promise<void> {
  const s: Setting = { key, value: JSON.stringify(value), updatedAt: nowISO() };
  await getDB().settings.put(s);
}
