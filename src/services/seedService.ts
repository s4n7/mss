// Seed default biomarkers and configuration on first run.
// NO clinical reference medians are seeded — those must come from validated,
// approved datasets supplied by the laboratory.
import { saveBiomarker, saveInstrument, saveAssay } from './configService';
import type { Biomarker, SampleType } from '@/types/domain';

const DEFAULT_BIOMARKERS: Array<{ key: string; name: string; shortName: string; unit: string; specimen: SampleType; category: Biomarker['category'] }> = [
  { key: 'papp_a', name: 'PAPP-A', shortName: 'PAPP-A', unit: 'mIU/mL', specimen: 'serum', category: 'first_trimester' },
  { key: 'free_beta_hcg', name: 'Free beta-hCG', shortName: 'fb-hCG', unit: 'ng/mL', specimen: 'serum', category: 'first_trimester' },
  { key: 'total_hcg', name: 'Total hCG', shortName: 'hCG', unit: 'IU/L', specimen: 'serum', category: 'second_trimester' },
  { key: 'afp', name: 'Alpha-fetoprotein', shortName: 'AFP', unit: 'IU/mL', specimen: 'serum', category: 'second_trimester' },
  { key: 'ue3', name: 'Unconjugated estriol', shortName: 'uE3', unit: 'nmol/L', specimen: 'serum', category: 'second_trimester' },
  { key: 'inhibin_a', name: 'Inhibin-A', shortName: 'Inhibin', unit: 'pg/mL', specimen: 'serum', category: 'second_trimester' },
  { key: 'plgf', name: 'PlGF', shortName: 'PlGF', unit: 'pg/mL', specimen: 'serum', category: 'first_trimester' },
  { key: 'ita', name: 'ITA', shortName: 'ITA', unit: 'U/mL', specimen: 'serum', category: 'other' },
  { key: 'afp_amniotic', name: 'Amniotic fluid AFP', shortName: 'AF-AFP', unit: 'IU/mL', specimen: 'amniotic_fluid', category: 'other' },
];

export async function seedDefaults(): Promise<void> {
  for (const bm of DEFAULT_BIOMARKERS) {
    await saveBiomarker({
      key: bm.key,
      name: bm.name,
      shortName: bm.shortName,
      unit: bm.unit,
      specimenType: bm.specimen,
      active: true,
      category: bm.category,
    });
  }
  await saveInstrument({ name: 'Default analyzer', manufacturer: 'Unspecified', active: true });
  await saveAssay({ name: 'Default immunoassay', method: 'immunoassay', active: true });
}
