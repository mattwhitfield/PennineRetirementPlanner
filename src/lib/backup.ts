import { RetirementPlan, SavedScenario } from '../types/plan';
import { runFullSimulation } from './simulation';
import { isValidPlanStructure } from './storage';

const BACKUP_FORMAT = 'pennine-retirement-backup';
const SINGLE_PLAN_FORMAT = 'pennine-retirement-plan';
const BACKUP_VERSION = 1;
export const MAX_SAVED_SCENARIOS = 50;

export interface PennineBackupBundle {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  scenarios: SavedScenario[];
}

export interface PennineSinglePlanExport {
  format: typeof SINGLE_PLAN_FORMAT;
  version: number;
  exportedAt: string;
  name: string;
  plan: RetirementPlan;
}

function getDateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function slugifyName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'plan';
}

function triggerJsonDownload(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildScenarioSnapshot(
  targetPlan: RetirementPlan,
  label?: string,
  options?: { id?: string; savedAt?: string }
): SavedScenario {
  const clonedPlan = JSON.parse(JSON.stringify(targetPlan)) as RetirementPlan;
  const sim = runFullSimulation(clonedPlan);
  const cleanName = (label ?? clonedPlan.name).trim() || 'Untitled retirement plan';
  return {
    id: options?.id ?? `sc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    savedAt:
      options?.savedAt ??
      new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    plan: clonedPlan,
    summary: {
      successRate: sim.successRatePct,
      medianFinalEstateReal: sim.medianFinalEstateReal,
      medianRunOutAge: sim.medianRunOutAge,
      totalTaxPaidReal: sim.totalTaxPaidReal,
      startingPortfolio: sim.startingPortfolio,
      targetNetIncome: clonedPlan.settings.targetNetIncome,
      strategy: clonedPlan.settings.withdrawalStrategy,
    },
  };
}

export function exportAllScenarios(scenarios: SavedScenario[]): void {
  const bundle: PennineBackupBundle = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    scenarios,
  };
  triggerJsonDownload(`pennine-plans-backup-${getDateStamp()}.json`, bundle);
}

export function exportSinglePlan(plan: RetirementPlan, label?: string): void {
  const name = (label ?? plan.name).trim() || 'Retirement plan';
  const payload: PennineSinglePlanExport = {
    format: SINGLE_PLAN_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    name,
    plan: JSON.parse(JSON.stringify(plan)) as RetirementPlan,
  };
  triggerJsonDownload(`pennine-${slugifyName(name)}-${getDateStamp()}.json`, payload);
}

export interface ImportResult {
  scenarios: SavedScenario[];
  error?: string;
}

export function parseImportedBackup(rawText: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      scenarios: [],
      error: 'That file is not valid JSON. Choose a backup file exported from Pennine.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      scenarios: [],
      error: 'That file does not contain a recognised Pennine plan or backup.',
    };
  }

  // 1. Raw array of SavedScenario objects
  if (Array.isArray(parsed)) {
    const imported: SavedScenario[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object' && isValidPlanStructure((item as SavedScenario).plan)) {
        const s = item as SavedScenario;
        imported.push(
          buildScenarioSnapshot(s.plan, typeof s.name === 'string' ? s.name : s.plan.name, {
            id: typeof s.id === 'string' && s.id ? s.id : undefined,
            savedAt: typeof s.savedAt === 'string' && s.savedAt ? s.savedAt : undefined,
          })
        );
      }
    }
    if (imported.length === 0) {
      return { scenarios: [], error: 'No valid retirement plans were found in that file.' };
    }
    return { scenarios: imported };
  }

  const obj = parsed as Record<string, unknown>;

  // 2. Full backup bundle ({ format: 'pennine-retirement-backup', scenarios: [...] })
  if (Array.isArray(obj.scenarios)) {
    const imported: SavedScenario[] = [];
    for (const item of obj.scenarios) {
      if (item && typeof item === 'object' && isValidPlanStructure((item as SavedScenario).plan)) {
        const s = item as SavedScenario;
        imported.push(
          buildScenarioSnapshot(s.plan, typeof s.name === 'string' ? s.name : s.plan.name, {
            id: typeof s.id === 'string' && s.id ? s.id : undefined,
            savedAt: typeof s.savedAt === 'string' && s.savedAt ? s.savedAt : undefined,
          })
        );
      }
    }
    if (imported.length === 0) {
      return { scenarios: [], error: 'The backup file did not contain any valid saved plans.' };
    }
    return { scenarios: imported };
  }

  // 3. Single exported plan ({ format: 'pennine-retirement-plan', name, plan })
  if (isValidPlanStructure(obj.plan)) {
    const label = typeof obj.name === 'string' ? obj.name : obj.plan.name;
    return {
      scenarios: [buildScenarioSnapshot(obj.plan, label)],
    };
  }

  // 4. Raw RetirementPlan object
  if (isValidPlanStructure(obj)) {
    return {
      scenarios: [buildScenarioSnapshot(obj, obj.name)],
    };
  }

  return {
    scenarios: [],
    error: 'Unrecognised file format. Export a plan or backup from Pennine and try again.',
  };
}

export function mergeImportedScenarios(
  existing: SavedScenario[],
  incoming: SavedScenario[]
): { merged: SavedScenario[]; addedCount: number; skippedCount: number } {
  const next = [...existing];
  const existingKeys = new Set(existing.map((s) => `${s.id}::${s.savedAt}::${s.name}`));
  const existingIds = new Set(existing.map((s) => s.id));
  let addedCount = 0;
  let skippedCount = 0;

  for (const item of incoming) {
    const exactKey = `${item.id}::${item.savedAt}::${item.name}`;
    if (existingKeys.has(exactKey)) {
      skippedCount += 1;
      continue;
    }
    const safeId = existingIds.has(item.id)
      ? `sc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      : item.id;
    const entry: SavedScenario = { ...item, id: safeId };
    next.unshift(entry);
    existingIds.add(safeId);
    existingKeys.add(exactKey);
    addedCount += 1;
  }

  return {
    merged: next.slice(0, MAX_SAVED_SCENARIOS),
    addedCount,
    skippedCount,
  };
}
