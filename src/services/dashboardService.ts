// Dashboard statistics. All numbers derive from local DB records.
import { getDB } from '@/database/db';
import { getAllEncrypted } from '@/database/encryptedRepo';
import { listAuditEvents } from './auditService';
import type { Patient, Pregnancy, Sample, ScreeningEpisode, LaboratoryResult, QCObservation } from '@/types/domain';

export interface DashboardStats {
  patientCount: number;
  activePatientCount: number;
  pregnancyCount: number;
  sampleCount: number;
  pendingLabWork: number; // samples registered/received/in_progress
  completedTests: number; // episodes authorized or amended
  pendingApprovals: number; // results technically_reviewed (awaiting authorization)
  qcRejectCount: number; // QC observations rejected in last 30d
  recentActivity: Array<{ id: string; summary: string; createdAt: string; category: string }>;
  generatedAt: string;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [patients, pregnancies, samples, episodes, results, qcObs] = await Promise.all([
    getAllEncrypted<Patient>(getDB().patients),
    getAllEncrypted<Pregnancy>(getDB().pregnancies),
    getAllEncrypted<Sample>(getDB().samples),
    getAllEncrypted<ScreeningEpisode>(getDB().episodes),
    getAllEncrypted<LaboratoryResult>(getDB().results),
    getDB().qcObservations.toArray() as Promise<QCObservation[]>,
  ]);
  const pendingLabWork = samples.filter(
    (s) => s.status === 'registered' || s.status === 'received' || s.status === 'in_progress',
  ).length;
  const completedTests = episodes.filter(
    (e) => e.status === 'authorized' || e.status === 'amended',
  ).length;
  const pendingApprovals = results.filter((r) => r.status === 'technically_reviewed').length;
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const qcRejectCount = qcObs.filter(
    (o) => o.evaluation === 'reject' && new Date(o.observationDate).getTime() >= cutoff,
  ).length;
  const recentAudit = await listAuditEvents(10);
  return {
    patientCount: patients.length,
    activePatientCount: patients.filter((p) => !p.archived).length,
    pregnancyCount: pregnancies.length,
    sampleCount: samples.length,
    pendingLabWork,
    completedTests,
    pendingApprovals,
    qcRejectCount,
    recentActivity: recentAudit.map((a) => ({
      id: a.id,
      summary: a.summary,
      createdAt: a.createdAt,
      category: a.category,
    })),
    generatedAt: new Date().toISOString(),
  };
}
