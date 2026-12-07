// Local report generation. Builds an HTML report (printable / PDF via browser
// print) from local data only. Clinical interpretation is NEVER auto-generated.
import { getDB } from '@/database/db';
import { getEncrypted } from '@/database/encryptedRepo';
import { putEncrypted } from '@/database/encryptedRepo';
import { uid, nowISO } from '@/utils/id';
import { audit } from './auditService';
import { listResultsForEpisode } from './resultService';
import { listBiomarkers } from './configService';
import { RAW_RATIO_LABEL } from '@/domain/clinicalEngine';
import { latestRiskForEpisode } from './riskService';
import type { ConditionRiskResult } from '@/types/risk';
import type { ReportRecord, Patient, Pregnancy, Sample, ScreeningEpisode } from '@/types/domain';

function escapeHtml(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#39;';
      default: return c;
    }
  });
}

export interface ReportContext {
  patientId?: string;
  pregnancyId?: string;
  sampleId?: string;
  episodeId?: string;
}

function fmt(v: number | null | undefined, digits = 4): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return v.toFixed(digits);
}

/** Build the calculated-risk section of the report from stored risk results. */
function riskSectionHtml(
  results: ConditionRiskResult[],
  bmName: (id: string) => string,
): string {
  if (results.length === 0) {
    return `<div class="warn"><strong>No calculated risk available.</strong><br>
      Risk has not been computed for this episode. Use the Risk calculator module after
      configuring LR distributions and prior-risk tables (Risk config module).
      See docs/CLINICAL_VALIDATION.md.</div>`;
  }
  const cards = results.map((r) => {
    const markerRows = r.markers.map((m) => `
      <tr>
        <td>${escapeHtml(bmName(m.markerId))}</td>
        <td>${fmt(m.measuredValue, 3)}</td>
        <td>${m.referenceMedian != null ? fmt(m.referenceMedian, 4) : '—'}</td>
        <td>${m.rawRatio != null ? fmt(m.rawRatio, 4) : '—'}</td>
        <td>${m.correctionApplied ? escapeHtml(m.correctionApplied.name) + ' (×' + m.correctionApplied.factor.toFixed(4) + ')' : 'none'}</td>
        <td>${m.correctedMoM != null ? fmt(m.correctedMoM, 4) : '—'}</td>
        <td>${m.log10MoM != null ? fmt(m.log10MoM, 4) : '—'}</td>
        <td>${m.lr != null ? fmt(m.lr, 4) : '—'}</td>
      </tr>`).join('');
    const warnings = r.warnings.length
      ? `<ul>${r.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`
      : '';
    return `
      <h3>${escapeHtml(r.condition)} ${r.configured ? '' : '(unconfigured)'}</h3>
      <table>
        <tr><th>Prior risk</th><td>${fmt(r.priorRisk, 6)}</td><th>Combined LR</th><td>${fmt(r.combinedLr, 4)}</td></tr>
        <tr><th>Posterior odds</th><td>${fmt(r.posteriorOdds, 4)}</td><th>Posterior risk</th><td><strong>${fmt(r.posteriorRisk, 6)}</strong></td></tr>
        <tr><th>Risk ratio</th><td colspan="3"><strong>${escapeHtml(r.riskRatio ?? '—')}</strong></td></tr>
      </table>
      ${r.markers.length ? `<table><thead><tr><th>Marker</th><th>Measured</th><th>Ref median</th><th>Raw ratio</th><th>Correction</th><th>Corrected MoM</th><th>log10 MoM</th><th>LR</th></tr></thead><tbody>${markerRows}</tbody></table>` : ''}
      ${warnings}
    `;
  }).join('');
  return `<h2>Calculated risk</h2>
    <p class="meta">Computed from user-supplied reference medians, correction factors, LR distributions and prior-risk tables. Parameters are laboratory-controlled.</p>
    ${cards}`;
}

export async function generateScreeningReport(
  ctx: ReportContext & { episodeId: string },
  actor?: { id?: string; username?: string },
): Promise<{ html: string; record: ReportRecord }> {
  const episode = await getEncrypted<ScreeningEpisode>(getDB().episodes, ctx.episodeId);
  if (!episode) throw new Error('Episode not found.');
  const patient = episode.patientId ? await getEncrypted<Patient>(getDB().patients, episode.patientId) : undefined;
  const pregnancy = episode.pregnancyId ? await getEncrypted<Pregnancy>(getDB().pregnancies, episode.pregnancyId) : undefined;
  const sample = episode.sampleId ? await getEncrypted<Sample>(getDB().samples, episode.sampleId) : undefined;
  // Results for this episode.
  const results = await listResultsForEpisode(episode.id);
  // Latest stored risk calculations (may be empty if not yet computed).
  const riskResults = await latestRiskForEpisode(episode.id);
  // Biomarker names.
  const biomarkers = await listBiomarkers(true);
  const bmName = (id: string) => biomarkers.find((b) => b.id === id)?.name ?? id;

  const rows = results
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(bmName(r.biomarkerId))}</td>
        <td>${escapeHtml(String(r.measuredValue))}</td>
        <td>${escapeHtml(r.unit)}</td>
        <td>${r.referenceMedianValue != null ? escapeHtml(String(r.referenceMedianValue)) : '—'}</td>
        <td>${r.rawRatio != null && Number.isFinite(r.rawRatio) ? escapeHtml(r.rawRatio.toFixed(3)) : '—'}</td>
        <td>${escapeHtml(r.status)}</td>
      </tr>`,
    )
    .join('');

  const gaStr =
    episode.gaAtEpisodeWeeks != null
      ? `${episode.gaAtEpisodeWeeks}w${episode.gaAtEpisodeDays ?? 0}d`
      : pregnancy?.gaWeeks != null
      ? `${pregnancy.gaWeeks}w${pregnancy?.gaDays ?? 0}d`
      : '—';

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Screening Report</title>
<style>
  body{font-family:Arial,Helvetica,sans-serif;color:#1d2e50;margin:32px;}
  h1{color:#1d2e50;border-bottom:3px solid #3c609e;padding-bottom:8px;}
  h2{color:#243a66;margin-top:24px;}
  table{border-collapse:collapse;width:100%;margin-top:8px;}
  th,td{border:1px solid #b9cce4;padding:6px 10px;text-align:left;font-size:13px;}
  th{background:#f0f4fa;}
  .meta{color:#3c609e;font-size:12px;margin-bottom:16px;}
  .warn{background:#fff7e0;border-left:4px solid #d9a300;padding:8px 12px;margin:12px 0;font-size:12px;}
  .footer{margin-top:32px;font-size:11px;color:#5e80ba;border-top:1px solid #b9cce4;padding-top:8px;}
</style></head><body>
<h1>M-Screen R — Prenatal Screening Report</h1>
<div class="meta">Generated ${escapeHtml(nowISO())} · Local report (no data transmitted)</div>

<h2>Patient</h2>
<table>
  <tr><th>MRN</th><td>${escapeHtml(patient?.medicalRecordNumber ?? '—')}</td></tr>
  <tr><th>Initials</th><td>${escapeHtml((patient?.firstName?.[0] ?? '') + ' ' + (patient?.lastName?.[0] ?? ''))}</td></tr>
  <tr><th>DOB</th><td>${escapeHtml(patient?.dateOfBirth ?? '—')}</td></tr>
</table>

<h2>Pregnancy</h2>
<table>
  <tr><th>Gestational age</th><td>${escapeHtml(gaStr)}</td></tr>
  <tr><th>GA source</th><td>${escapeHtml(pregnancy?.gaSource ?? '—')}${pregnancy?.gaApproved ? ' (approved)' : ' (NOT approved)'}</td></tr>
  <tr><th>Pregnancy type</th><td>${escapeHtml(pregnancy?.pregnancyType ?? '—')}</td></tr>
  <tr><th>Fetal count</th><td>${escapeHtml(String(pregnancy?.fetalCount ?? '—'))}</td></tr>
  <tr><th>Maternal age at LMP</th><td>${pregnancy?.maternalAgeAtLmp != null ? escapeHtml(String(pregnancy.maternalAgeAtLmp)) : '—'}</td></tr>
  <tr><th>BMI</th><td>${pregnancy?.bmi != null ? escapeHtml(String(pregnancy.bmi)) : '—'}</td></tr>
</table>

<h2>Sample</h2>
<table>
  <tr><th>Accession</th><td>${escapeHtml(sample?.accessionNumber ?? '—')}</td></tr>
  <tr><th>Type</th><td>${escapeHtml(sample?.sampleType ?? '—')}</td></tr>
  <tr><th>Collection</th><td>${escapeHtml(sample?.collectionDate ?? '—')}</td></tr>
  <tr><th>Status</th><td>${escapeHtml(sample?.status ?? '—')}</td></tr>
</table>

<h2>Episode</h2>
<table>
  <tr><th>Workflow</th><td>${escapeHtml(episode.workflow)}</td></tr>
  <tr><th>Date</th><td>${escapeHtml(episode.episodeDate)}</td></tr>
  <tr><th>Status</th><td>${escapeHtml(episode.status)}</td></tr>
</table>

<h2>Results — Raw Ratios</h2>
<table>
  <thead><tr><th>Biomarker</th><th>Measured</th><th>Unit</th><th>Ref. median</th><th>Raw ratio</th><th>Status</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="6">No results recorded.</td></tr>'}</tbody>
</table>

<div class="warn">
  <strong>${escapeHtml(RAW_RATIO_LABEL)}</strong>
</div>

${riskSectionHtml(riskResults, bmName)}

<div class="footer">
  M-Screen R · Local-first prenatal screening laboratory platform ·
  Generated on this device; no patient data was transmitted.
</div>
</body></html>`;

  const record: ReportRecord = {
    id: uid('rep'),
    episodeId: episode.id,
    sampleId: episode.sampleId,
    patientId: episode.patientId,
    pregnancyId: episode.pregnancyId,
    reportType: 'screening',
    title: `Screening report — episode ${episode.id}`,
    generatedAt: nowISO(),
    generatedBy: actor?.id,
    payloadRef: `report:${uid('rp')}`,
    status: 'generated',
  };
  await putEncrypted(getDB().reports, record.id, { ...record, html }, () => ({
    episodeId: record.episodeId ?? '',
    sampleId: record.sampleId ?? '',
    patientId: record.patientId ?? '',
    reportType: record.reportType,
  }));
  await audit('report', 'generate', `Generated screening report for episode ${episode.id}`, {
    actorId: actor?.id,
    actorUsername: actor?.username,
    entityType: 'report',
    entityId: record.id,
  });
  return { html, record };
}
