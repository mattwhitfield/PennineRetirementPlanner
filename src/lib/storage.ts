import { RetirementPlan, SavedScenario, WizardDraft } from '../types/plan';

export const STORAGE_SCENARIOS_KEY = 'pennine_saved_scenarios_v1';
export const STORAGE_SCENARIOS_BACKUP_KEY = 'pennine_saved_scenarios_corrupt_backup_v1';
export const STORAGE_DRAFT_KEY = 'pennine_wizard_draft_v1';
export const STORAGE_SESSION_KEY = 'pennine_active_session_v1';
const STORAGE_DISPLAY_MIGRATED_KEY = 'pennine_inflation_default_v2';

export type AppScreenId = 'welcome' | 'wizard' | 'workspace';
export type WorkspaceTabId = 'overview' | 'plan' | 'accounts' | 'strategies' | 'ledger';

export interface ActiveSession {
  screen: AppScreenId;
  activeTab: WorkspaceTabId;
  plan: RetirementPlan | null;
  isSamplePlan: boolean;
}

export interface LoadScenariosResult {
  scenarios: SavedScenario[];
  ok: boolean;
  error?: string;
}

export interface StorageWriteResult {
  ok: boolean;
  error?: string;
}

export function needsInflationDefaultMigration(): boolean {
  try {
    if (!localStorage.getItem(STORAGE_DISPLAY_MIGRATED_KEY)) {
      localStorage.setItem(STORAGE_DISPLAY_MIGRATED_KEY, '1');
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isValidPlanStructure(value: unknown): value is RetirementPlan {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  if (typeof p.name !== 'string') return false;
  if (!p.partners || typeof p.partners !== 'object') return false;
  const partners = p.partners as Record<string, unknown>;
  if (!partners.A || typeof partners.A !== 'object') return false;
  if (!partners.B || typeof partners.B !== 'object') return false;
  if (!Array.isArray(p.accounts)) return false;
  if (!p.settings || typeof p.settings !== 'object') return false;
  const settings = p.settings as Record<string, unknown>;
  if (typeof settings.targetNetIncome !== 'number' || !Number.isFinite(settings.targetNetIncome)) {
    return false;
  }
  return true;
}

export function loadSavedScenariosWithStatus(): LoadScenariosResult {
  try {
    const raw = localStorage.getItem(STORAGE_SCENARIOS_KEY);
    if (!raw) {
      return { scenarios: [], ok: true };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      try {
        localStorage.setItem(STORAGE_SCENARIOS_BACKUP_KEY, raw);
      } catch {
        // ignore backup error
      }
      return {
        scenarios: [],
        ok: false,
        error: 'Saved plans data on this device was unreadable and has been preserved without overwriting.',
      };
    }
    const valid = parsed.filter(
      (item): item is SavedScenario =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedScenario).id === 'string' &&
        typeof (item as SavedScenario).name === 'string' &&
        isValidPlanStructure((item as SavedScenario).plan)
    );
    return { scenarios: valid, ok: true };
  } catch {
    try {
      const raw = localStorage.getItem(STORAGE_SCENARIOS_KEY);
      if (raw) {
        localStorage.setItem(STORAGE_SCENARIOS_BACKUP_KEY, raw);
      }
    } catch {
      // ignore backup error
    }
    return {
      scenarios: [],
      ok: false,
      error: 'Saved plans data on this device could not be read and was kept untouched so nothing is overwritten.',
    };
  }
}

export function loadSavedScenarios(): SavedScenario[] {
  return loadSavedScenariosWithStatus().scenarios;
}

export function saveScenarios(scenarios: SavedScenario[]): StorageWriteResult {
  try {
    localStorage.setItem(STORAGE_SCENARIOS_KEY, JSON.stringify(scenarios));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not save to this browser’s storage. Use Export to keep a backup file.',
    };
  }
}

export function requestPersistentStorage(): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist().catch(() => {});
    }
  } catch {
    // ignore unsupported environments
  }
}

export function loadWizardDraft(): WizardDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WizardDraft;
    if (
      parsed &&
      isValidPlanStructure(parsed.draftPlan) &&
      Array.isArray(parsed.quickAccounts)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveWizardDraft(draft: WizardDraft | null): void {
  try {
    if (draft === null) {
      localStorage.removeItem(STORAGE_DRAFT_KEY);
    } else {
      localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(draft));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadActiveSession(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveSession;
    if (
      parsed &&
      (parsed.screen === 'welcome' || parsed.screen === 'wizard' || parsed.screen === 'workspace') &&
      (parsed.plan === null || isValidPlanStructure(parsed.plan))
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveSession(session: ActiveSession): void {
  try {
    localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
