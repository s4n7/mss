// React Router setup. Uses HashRouter for GitHub Pages compatibility
// (subpath deployment without server-side routing rewrites).
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { AppShell } from './AppShell';
import { LockScreen } from './LockScreen';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { PatientsPage } from '@/modules/patients/PatientsPage';
import { PregnanciesPage } from '@/modules/pregnancies/PregnanciesPage';
import { SamplesPage } from '@/modules/samples/SamplesPage';
import { ScreeningPage } from '@/modules/screening/ScreeningPage';
import { LaboratoryPage } from '@/modules/laboratory/LaboratoryPage';
import { BiomarkersPage } from '@/modules/biomarkers/BiomarkersPage';
import { ReferenceDataPage } from '@/modules/reference-data/ReferenceDataPage';
import { MomWorkbenchPage } from '@/modules/mom-workbench/MomWorkbenchPage';
import { CorrectionFactorsPage } from '@/modules/correction-factors/CorrectionFactorsPage';
import { QualityControlPage } from '@/modules/quality-control/QualityControlPage';
import { RiskCalculatorPage } from '@/modules/risk/RiskCalculatorPage';
import { RiskConfigPage } from '@/modules/risk/RiskConfigPage';
import { ReportsPage } from '@/modules/reports/ReportsPage';
import { AuditPage } from '@/modules/audit/AuditPage';
import { SettingsPage } from '@/modules/settings/SettingsPage';

function Protected() {
  const { vaultInitialized, unlocked } = useAuth();
  if (!vaultInitialized || !unlocked) return <LockScreen />;
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/patients" element={<PatientsPage />} />
        <Route path="/pregnancies" element={<PregnanciesPage />} />
        <Route path="/samples" element={<SamplesPage />} />
        <Route path="/screening" element={<ScreeningPage />} />
        <Route path="/laboratory" element={<LaboratoryPage />} />
        <Route path="/biomarkers" element={<BiomarkersPage />} />
        <Route path="/reference-data" element={<ReferenceDataPage />} />
        <Route path="/mom-workbench" element={<MomWorkbenchPage />} />
        <Route path="/correction-factors" element={<CorrectionFactorsPage />} />
        <Route path="/quality-control" element={<QualityControlPage />} />
        <Route path="/risk" element={<RiskCalculatorPage />} />
        <Route path="/risk-config" element={<RiskConfigPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/audit" element={<AuditPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Protected />
      </HashRouter>
    </AuthProvider>
  );
}
