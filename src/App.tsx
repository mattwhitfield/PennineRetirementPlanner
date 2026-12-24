import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Layers,
  SlidersHorizontal,
  Table2,
  Wallet,
  X,
} from 'lucide-react';
import { DEFAULT_PLAN } from './data/defaultPlan';
import { runFullSimulation } from './lib/simulation';
import {
  AppScreenId,
  WorkspaceTabId,
  loadActiveSession,
  loadSavedScenariosWithStatus,
  loadWizardDraft,
  needsInflationDefaultMigration,
  requestPersistentStorage,
  saveActiveSession,
  saveScenarios,
  saveWizardDraft,
} from './lib/storage';
import {
  MAX_SAVED_SCENARIOS,
  buildScenarioSnapshot,
  exportAllScenarios,
  exportSinglePlan,
  mergeImportedScenarios,
  parseImportedBackup,
} from './lib/backup';
import {
  AccountItem,
  PartnerProfile,
  RetirementPlan,
  SavedScenario,
  WithdrawalStrategyId,
  WizardDraft,
} from './types/plan';
import { OverviewView } from './components/views/OverviewView';
import { PlanAgesView } from './components/views/PlanAgesView';
import { AccountsView } from './components/views/AccountsView';
import { StrategiesView } from './components/views/StrategiesView';
import { LedgerView } from './components/views/LedgerView';
import { WelcomeView } from './components/views/WelcomeView';
import { NewPlanWizard } from './components/views/NewPlanWizard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SegmentedControl } from './components/ui/Controls';
import { formatGBP } from './lib/ukFinance';

const NAV_ITEMS: { id: WorkspaceTabId; label: string; shortLabel: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: BarChart3 },
  { id: 'plan', label: 'Plan & Ages', shortLabel: 'Ages', icon: SlidersHorizontal },
  { id: 'accounts', label: 'Accounts', shortLabel: 'Accounts', icon: Wallet },
  { id: 'strategies', label: 'Strategies', shortLabel: 'Strategies', icon: Layers },
  { id: 'ledger', label: 'Ledger', shortLabel: 'Ledger', icon: Table2 },
];

export default function App() {
  // Restore exact screen/session if user switched away and browser reloaded
  const [wizardDraft, setWizardDraft] = useState<WizardDraft | null>(() => loadWizardDraft());
  const [wizardKey, setWizardKey] = useState(0);

  const initialSession = useMemo(() => {
    const migrate = needsInflationDefaultMigration();
    const s = loadActiveSession();
    if (s && s.plan && migrate) {
      return {
        ...s,
        plan: {
          ...s.plan,
          settings: { ...s.plan.settings, showRealTerms: false },
        },
      };
    }
    return s;
  }, []);

  const [screen, setScreen] = useState<AppScreenId>(() => {
    if (initialSession?.screen === 'wizard' && loadWizardDraft()) return 'wizard';
    if (initialSession?.screen === 'workspace' && initialSession.plan) return 'workspace';
    return 'welcome';
  });

  const [activeTab, setActiveTab] = useState<WorkspaceTabId>(
    () => initialSession?.activeTab ?? 'overview'
  );
  const [plan, setPlan] = useState<RetirementPlan | null>(() =>
    initialSession?.plan ? initialSession.plan : null
  );
  const [isSamplePlan, setIsSamplePlan] = useState<boolean>(
    () => initialSession?.isSamplePlan ?? false
  );
  const initialScenariosLoad = useMemo(() => loadSavedScenariosWithStatus(), []);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>(
    () => initialScenariosLoad.scenarios
  );
  const [storageError, setStorageError] = useState<string | null>(
    () => (initialScenariosLoad.ok ? null : initialScenariosLoad.error ?? null)
  );
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [scenarioNameInput, setScenarioNameInput] = useState('');
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Request best-effort persistent storage so mobile browsers avoid evicting saved plans
  useEffect(() => {
    requestPersistentStorage();
  }, []);

  // Explicitly persist savedScenarios only on real mutations — never overwrite stored data on startup
  const persistScenarios = useCallback((next: SavedScenario[]) => {
    setSavedScenarios(next);
    const res = saveScenarios(next);
    if (res.ok) {
      setStorageError(null);
    } else if (res.error) {
      setToast(res.error);
    }
  }, []);

  // Save active screen/tab/plan continuously so refocus/reload restores right where user left off
  useEffect(() => {
    saveActiveSession({
      screen,
      activeTab,
      plan,
      isSamplePlan,
    });
  }, [screen, activeTab, plan, isSamplePlan]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const summary = useMemo(() => (plan ? runFullSimulation(plan) : null), [plan]);

  const handleDraftChange = useCallback((nextDraft: WizardDraft) => {
    setWizardDraft(nextDraft);
    saveWizardDraft(nextDraft);
  }, []);

  const saveSnapshot = (targetPlan: RetirementPlan, label?: string) => {
    const cleanName = (label ?? targetPlan.name).trim() || `Plan ${savedScenarios.length + 1}`;
    const snap = buildScenarioSnapshot(targetPlan, cleanName);
    const next = [snap, ...savedScenarios].slice(0, MAX_SAVED_SCENARIOS);
    persistScenarios(next);
    return cleanName;
  };

  const triggerImportPicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleImportFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseImportedBackup(text);
      if (result.error) {
        setToast(result.error);
        return;
      }
      const { merged, addedCount, skippedCount } = mergeImportedScenarios(
        savedScenarios,
        result.scenarios
      );
      if (addedCount > 0) {
        persistScenarios(merged);
        setToast(
          `Imported ${addedCount} plan${addedCount === 1 ? '' : 's'}${
            skippedCount > 0 ? ` (${skippedCount} duplicate skipped)` : ''
          }`
        );
      } else {
        setToast('All plans in that backup are already saved here');
      }
    };
    reader.onerror = () => {
      setToast('Could not read that file. Please try selecting it again.');
    };
    reader.readAsText(file);
  };

  const handleExportAll = () => {
    if (savedScenarios.length === 0) {
      setToast('No saved plans to export yet');
      return;
    }
    exportAllScenarios(savedScenarios);
    setToast(`Exported ${savedScenarios.length} saved plan${savedScenarios.length === 1 ? '' : 's'}`);
  };

  const handleExportSaved = (sc: SavedScenario) => {
    exportSinglePlan(sc.plan, sc.name);
    setToast(`Exported "${sc.name}"`);
  };

  const handleExportCurrentPlan = () => {
    if (!plan) return;
    exportSinglePlan(plan, plan.name);
    setToast(`Exported "${plan.name}"`);
  };

  const handleStartNewPlan = () => {
    if (wizardDraft) {
      // Prompt cleanly before overwriting an existing in-progress draft
      setShowDiscardConfirm(true);
      return;
    }
    setWizardDraft(null);
    saveWizardDraft(null);
    setWizardKey((k) => k + 1);
    setScreen('wizard');
  };

  const confirmStartFresh = () => {
    setShowDiscardConfirm(false);
    setWizardDraft(null);
    saveWizardDraft(null);
    setWizardKey((k) => k + 1);
    setScreen('wizard');
  };

  const handleResumeDraft = () => {
    if (!wizardDraft) return;
    setWizardKey((k) => k + 1);
    setScreen('wizard');
  };

  const handleDiscardDraft = () => {
    setWizardDraft(null);
    saveWizardDraft(null);
    setToast('In-progress draft discarded');
  };

  const handleWizardComplete = (newPlan: RetirementPlan) => {
    setWizardDraft(null);
    saveWizardDraft(null);
    setPlan(newPlan);
    setIsSamplePlan(false);
    setActiveTab('overview');
    setScreen('workspace');
    saveSnapshot(newPlan, newPlan.name);
    setToast(`Created & saved "${newPlan.name}"`);
  };

  const handleViewSample = () => {
    const sample = JSON.parse(JSON.stringify(DEFAULT_PLAN)) as RetirementPlan;
    setPlan(sample);
    setIsSamplePlan(true);
    setActiveTab('overview');
    setScreen('workspace');
    setToast('Viewing sample plan (Alex & Sam)');
  };

  const handleOpenSaved = (sc: SavedScenario) => {
    const loaded = JSON.parse(JSON.stringify(sc.plan)) as RetirementPlan;
    setPlan(loaded);
    setIsSamplePlan(false);
    setActiveTab('overview');
    setScreen('workspace');
    setToast(`Opened "${sc.name}"`);
  };

  const deleteScenario = (id: string) => {
    persistScenarios(savedScenarios.filter((s) => s.id !== id));
    setToast('Saved plan removed');
  };

  const updateSettings = (patch: Partial<RetirementPlan['settings']>) => {
    setPlan((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev
    );
  };

  const updatePartner = (id: 'A' | 'B', patch: Partial<PartnerProfile>) => {
    setPlan((prev) =>
      prev
        ? {
            ...prev,
            partners: {
              ...prev.partners,
              [id]: { ...prev.partners[id], ...patch },
            },
          }
        : prev
    );
  };

  const addAccount = (acc: Omit<AccountItem, 'id'>) => {
    const newItem: AccountItem = {
      ...acc,
      id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setPlan((prev) => (prev ? { ...prev, accounts: [...prev.accounts, newItem] } : prev));
    setToast(`Added ${acc.name}`);
  };

  const updateAccount = (id: string, patch: Partial<AccountItem>) => {
    setPlan((prev) =>
      prev
        ? {
            ...prev,
            accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
          }
        : prev
    );
    setToast('Account updated');
  };

  const deleteAccount = (id: string) => {
    setPlan((prev) =>
      prev ? { ...prev, accounts: prev.accounts.filter((a) => a.id !== id) } : prev
    );
    setToast('Account removed');
  };

  const selectStrategy = (id: WithdrawalStrategyId) => {
    updateSettings({ withdrawalStrategy: id });
    setToast('Withdrawal strategy applied');
  };

  const openSaveScenario = () => {
    if (!plan) return;
    const defaultLabel = isSamplePlan
      ? `${plan.partners.A.retirementAge}${
          plan.settings.planningMode === 'couple' ? `/${plan.partners.B.retirementAge}` : ''
        } · ${formatGBP(plan.settings.targetNetIncome, true)}/yr`
      : plan.name;
    setScenarioNameInput(defaultLabel);
    setShowSaveModal(true);
  };

  const confirmSaveScenario = (e: FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    const name = saveSnapshot(plan, scenarioNameInput);
    setShowSaveModal(false);
    setToast(`Saved "${name}"`);
  };

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept=".json,application/json"
      onChange={handleImportFileChange}
      className="hidden"
      aria-hidden="true"
      tabIndex={-1}
    />
  );

  // Start Screen (Welcome)
  if (screen === 'welcome') {
    return (
      <>
        {hiddenFileInput}
        <WelcomeView
          inProgressDraft={wizardDraft}
          savedScenarios={savedScenarios}
          storageError={storageError}
          onResumeDraft={handleResumeDraft}
          onDiscardDraft={handleDiscardDraft}
          onCreateNew={handleStartNewPlan}
          onOpenSaved={handleOpenSaved}
          onDeleteSaved={deleteScenario}
          onExportSaved={handleExportSaved}
          onExportAll={handleExportAll}
          onImportBackup={triggerImportPicker}
          onViewSample={handleViewSample}
        />

        {showDiscardConfirm && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-2xl">
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#D0D5DD] sm:hidden" />
              <h2 className="text-base font-semibold text-[#101828]">Start a fresh plan?</h2>
              <p className="mt-2 text-sm text-[#475467] leading-relaxed">
                You already have an in-progress plan saved. Starting fresh will replace that draft.
              </p>
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowDiscardConfirm(false)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#D0D5DD] bg-white px-4 text-sm font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResumeDraft}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#0F5A4B] bg-[#EFF8F6] px-4 text-sm font-medium text-[#0F5A4B] hover:bg-[#D6EDE8] cursor-pointer"
                >
                  Resume draft
                </button>
                <button
                  type="button"
                  onClick={confirmStartFresh}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#DC2626] px-4 text-sm font-medium text-white hover:bg-[#B91C1C] cursor-pointer"
                >
                  Start fresh
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-[#101828] px-4 py-2 text-xs font-medium text-white shadow-lg whitespace-nowrap"
          >
            {toast}
          </div>
        )}

        <OfflineIndicator />
      </>
    );
  }

  // Guided New Plan Wizard (auto-saves every single change & restores exact step!)
  if (screen === 'wizard') {
    return (
      <>
        <NewPlanWizard
          key={wizardKey}
          initialDraft={wizardDraft}
          onDraftChange={handleDraftChange}
          onComplete={handleWizardComplete}
          onCancel={() => {
            setScreen('welcome');
            setToast('Progress saved — resume anytime');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!plan || !summary) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#101828] flex flex-col lg:flex-row">
      {hiddenFileInput}
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E4E7EC] bg-white z-30">
        <div className="px-6 py-5 border-b border-[#F2F4F7]">
          <button
            type="button"
            onClick={() => setScreen('welcome')}
            className="text-xl font-bold tracking-tight text-[#101828] whitespace-nowrap cursor-pointer hover:text-[#0F5A4B] transition-colors"
          >
            Pennine
          </button>
          <div className="mt-1 text-xs text-[#667085] truncate" title={plan.name}>
            {isSamplePlan ? 'Sample plan · Alex & Sam' : plan.name}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 min-h-[42px] px-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#EFF8F6] text-[#0F5A4B]'
                    : 'text-[#475467] hover:bg-[#F9FAFB] hover:text-[#101828]'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#F2F4F7] space-y-3">
          <div className="space-y-1.5">
            <div className="px-1 text-[11px] font-medium text-[#667085]">Planning mode</div>
            <SegmentedControl
              fullWidth
              options={[
                { value: 'couple', label: 'Couple' },
                { value: 'single', label: 'Single' },
              ]}
              value={plan.settings.planningMode}
              onChange={(v) => updateSettings({ planningMode: v })}
            />
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setScreen('welcome')}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[38px] rounded-lg px-3 text-xs font-medium text-[#475467] hover:bg-[#F9FAFB] hover:text-[#101828] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Switch or create plan</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Top App Bar (<= 56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 pt-safe px-4 border-b border-[#E4E7EC] bg-white/95 backdrop-blur-md flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setScreen('welcome')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#101828] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 text-[#475467]" />
          <span>Pennine</span>
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <SegmentedControl
            options={[
              { value: 'couple', label: 'Couple' },
              { value: 'single', label: 'Single' },
            ]}
            value={plan.settings.planningMode}
            onChange={(v) => updateSettings({ planningMode: v })}
          />
          <PWAInstallButton compact />
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8 lg:px-10">
          {/* Quiet inline notice when viewing the sample plan */}
          {isSamplePlan && (
            <div className="mb-5 rounded-xl border border-[#D6EDE8] bg-[#EFF8F6] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#0B463A]">
              <span>
                You are viewing the sample plan (Alex &amp; Sam). Any changes can be saved as your own scenario.
              </span>
              <button
                type="button"
                onClick={handleStartNewPlan}
                className="self-start sm:self-auto font-semibold text-[#0F5A4B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create my own plan
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              plan={plan}
              summary={summary}
              onUpdateSettings={updateSettings}
              onUpdatePartner={updatePartner}
              onSaveScenario={openSaveScenario}
              onExportPlan={handleExportCurrentPlan}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'plan' && (
            <PlanAgesView
              plan={plan}
              onUpdatePartner={updatePartner}
              onUpdateSettings={updateSettings}
            />
          )}
          {activeTab === 'accounts' && (
            <AccountsView
              plan={plan}
              summary={summary}
              onAddAccount={addAccount}
              onUpdateAccount={updateAccount}
              onDeleteAccount={deleteAccount}
            />
          )}
          {activeTab === 'strategies' && (
            <StrategiesView
              plan={plan}
              savedScenarios={savedScenarios}
              onSelectStrategy={selectStrategy}
              onUpdateSettings={updateSettings}
              onSaveScenario={openSaveScenario}
              onLoadScenario={handleOpenSaved}
              onDeleteScenario={deleteScenario}
              onExportScenario={handleExportSaved}
              onExportAll={handleExportAll}
              onImportBackup={triggerImportPicker}
            />
          )}
          {activeTab === 'ledger' && (
            <LedgerView
              plan={plan}
              summary={summary}
              onUpdateSettings={updateSettings}
            />
          )}

          {/* Quiet Footer */}
          <footer className="mt-10 pt-5 border-t border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#667085]">
            <p>
              UK tax bands and State Pension rules modelled for 2026/27 baseline. Projections use historical market returns (1928–2024) for educational planning, not regulated financial advice.
            </p>
            <button
              type="button"
              onClick={() => setScreen('welcome')}
              className="lg:hidden self-start text-xs font-medium text-[#475467] hover:text-[#101828] underline cursor-pointer"
            >
              Switch or create plan
            </button>
          </footer>
        </div>
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Navigation Bar (64px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#E4E7EC] bg-white/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center min-h-[48px] gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#0F5A4B]' : 'text-[#667085] hover:text-[#344054]'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} />
                <span className={`text-[11px] leading-none whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Save Scenario Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]">
          <form
            onSubmit={confirmSaveScenario}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#D0D5DD] sm:hidden" />
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-[#101828]">Save Plan Snapshot</h2>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[#667085]">
              Saved locally so you can reopen it from the start screen or compare it in Strategies.
            </p>

            <label className="mt-4 block space-y-1.5">
              <span className="text-xs font-medium text-[#475467]">Plan name</span>
              <input
                type="text"
                value={scenarioNameInput}
                onChange={(e) => setScenarioNameInput(e.target.value)}
                autoFocus
                placeholder="e.g. Retire 2 years earlier"
                className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm text-[#101828] outline-none focus:border-[#0F5A4B] focus:ring-2 focus:ring-[#0F5A4B]/15"
              />
            </label>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#D0D5DD] bg-white px-4 text-sm font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#0F5A4B] px-4 text-sm font-medium text-white hover:bg-[#0B463A] cursor-pointer"
              >
                Save plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Subtle Action Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-[#101828] px-4 py-2 text-xs font-medium text-white shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
