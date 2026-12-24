import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Compass,
  Download,
  FolderOpen,
  PlayCircle,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SavedScenario, WizardDraft } from '../../types/plan';
import { formatGBP, formatPct } from '../../lib/ukFinance';
import { formatRelativeTime } from '../../lib/storage';
import { PWAInstallButton } from '../PWAInstallButton';

interface WelcomeViewProps {
  inProgressDraft: WizardDraft | null;
  savedScenarios: SavedScenario[];
  storageError?: string | null;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onCreateNew: () => void;
  onOpenSaved: (scenario: SavedScenario) => void;
  onDeleteSaved: (id: string) => void;
  onExportSaved: (scenario: SavedScenario) => void;
  onExportAll: () => void;
  onImportBackup: () => void;
  onViewSample: () => void;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  inProgressDraft,
  savedScenarios,
  storageError,
  onResumeDraft,
  onDiscardDraft,
  onCreateNew,
  onOpenSaved,
  onDeleteSaved,
  onExportSaved,
  onExportAll,
  onImportBackup,
  onViewSample,
}) => {
  const [showSavedList, setShowSavedList] = useState(false);

  const draftTotalSteps = inProgressDraft
    ? inProgressDraft.draftPlan.settings.planningMode === 'couple'
      ? 6
      : 5
    : 6;
  const draftStepNum = inProgressDraft
    ? Math.min(draftTotalSteps, inProgressDraft.stepIdx + 1)
    : 1;
  const draftName = (() => {
    if (!inProgressDraft) return 'Untitled retirement plan';
    const explicitName = inProgressDraft.draftPlan.name.trim();
    if (explicitName && explicitName !== 'My Retirement Plan') return explicitName;
    const nameA = inProgressDraft.draftPlan.partners.A.name.trim();
    const nameB = inProgressDraft.draftPlan.partners.B.name.trim();
    if (inProgressDraft.draftPlan.settings.planningMode === 'couple') {
      if (nameA || nameB) return `${nameA || 'Partner 1'} & ${nameB || 'Partner 2'}`;
      return 'Untitled couple plan';
    }
    return nameA ? `${nameA}'s plan` : 'Untitled retirement plan';
  })();

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#101828] flex flex-col">
      {/* Minimal clean header */}
      <header className="w-full max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <span className="text-xl font-bold tracking-tight text-[#101828] whitespace-nowrap shrink-0">
          Pennine
        </span>
        <PWAInstallButton compact />
      </header>

      {/* Main centred welcome choices */}
      <main className="flex-1 flex flex-col justify-center w-full max-w-5xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-[42px] font-semibold tracking-tight leading-[1.12] text-[#101828] [text-wrap:balance]">
            Plan your UK retirement with clarity.
          </h1>
          <p className="mt-4 text-base sm:text-[17px] leading-relaxed text-[#475467]">
            Model pensions, ISAs, cash savings, and UK State Pension ages for you or as a couple—with tax-aware drawdown strategies and historical market simulations.
          </p>
        </div>

        {/* Storage read warning (never silently overwrites unreadable saved data) */}
        {storageError && (
          <div
            role="alert"
            className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 flex items-start gap-3 text-sm text-amber-950"
          >
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-semibold">Existing saved data could not be read</p>
              <p className="mt-0.5 text-xs text-amber-900 leading-relaxed">{storageError}</p>
            </div>
          </div>
        )}

        {/* Resume Planning Banner (only shown when an in-progress draft exists) */}
        {inProgressDraft && (
          <section
            aria-label="In-progress plan"
            className="mt-8 rounded-2xl border border-[#AFDBD2] bg-[#EFF8F6] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F5A4B] text-white shrink-0">
                <PlayCircle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#08352C]">Resume planning</h2>
                <p className="mt-0.5 text-sm text-[#0B463A] truncate">
                  {draftName}
                  <span aria-hidden="true" className="mx-2 text-[#7CC4B5]">·</span>
                  <span className="font-mono text-xs tabular-nums">
                    Step {draftStepNum} of {draftTotalSteps}
                  </span>
                  <span aria-hidden="true" className="mx-2 text-[#7CC4B5]">·</span>
                  <span className="text-xs">
                    Saved {formatRelativeTime(inProgressDraft.updatedAt)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onDiscardDraft}
                className="min-h-[42px] rounded-xl px-3.5 text-xs font-medium text-[#475467] hover:bg-white/80 hover:text-[#DC2626] transition-colors cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={onResumeDraft}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-[#0F5A4B] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0B463A] active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <span>Resume</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* Three Clear Choices */}
        <div
          className={`${
            inProgressDraft ? 'mt-5' : 'mt-10'
          } grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch`}
        >
          {/* 1. Create a new plan */}
          <button
            type="button"
            onClick={onCreateNew}
            className={`group text-left rounded-2xl p-6 flex flex-col justify-between gap-8 transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 cursor-pointer min-h-[210px] ${
              inProgressDraft
                ? 'border border-[#E4E7EC] bg-white hover:border-[#98A2B3] focus-visible:ring-[#0F5A4B]/15'
                : 'bg-[#0F5A4B] text-white hover:bg-[#0B463A] focus-visible:ring-[#0F5A4B]/25'
            }`}
          >
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                inProgressDraft ? 'bg-[#EFF8F6] text-[#0F5A4B]' : 'bg-white/15 text-white'
              }`}
            >
              <Plus className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div>
              <h2
                className={`text-lg font-semibold tracking-tight ${
                  inProgressDraft ? 'text-[#101828]' : 'text-white'
                }`}
              >
                Create a new plan
              </h2>
              <p
                className={`mt-1.5 text-sm leading-relaxed ${
                  inProgressDraft ? 'text-[#475467]' : 'text-[#D6EDE8]'
                }`}
              >
                {inProgressDraft
                  ? 'Start a fresh blank setup (replaces your current in-progress draft).'
                  : 'Step-by-step setup for your ages, work, contributions, savings, and retirement income goal.'}
              </p>
              <div
                className={`mt-4 inline-flex items-center gap-1.5 text-sm font-medium ${
                  inProgressDraft ? 'text-[#0F5A4B]' : 'text-white'
                }`}
              >
                <span>Start fresh</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>
          </button>

          {/* 2. Open a saved plan */}
          <button
            type="button"
            onClick={() => setShowSavedList(true)}
            disabled={savedScenarios.length === 0}
            className={`group text-left rounded-2xl border p-6 flex flex-col justify-between gap-8 transition-all min-h-[210px] ${
              savedScenarios.length > 0
                ? 'border-[#E4E7EC] bg-white hover:border-[#98A2B3] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0F5A4B]/15 cursor-pointer'
                : 'border-[#E4E7EC] bg-white/70 opacity-75 cursor-not-allowed'
            }`}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F2F4F7] text-[#344054]">
              <FolderOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[#101828]">
                Open a saved plan
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475467]">
                {savedScenarios.length === 0
                  ? 'No plans saved on this device yet. Create a new plan to get started.'
                  : `Continue working on ${savedScenarios.length} saved plan${savedScenarios.length === 1 ? '' : 's'} stored locally on this device.`}
              </p>
              <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#101828]">
                <span>
                  {savedScenarios.length === 0
                    ? '0 saved plans'
                    : `Browse ${savedScenarios.length} saved`}
                </span>
                {savedScenarios.length > 0 && (
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                )}
              </div>
            </div>
          </button>

          {/* 3. View a sample plan */}
          <button
            type="button"
            onClick={onViewSample}
            className="group text-left rounded-2xl border border-[#E4E7EC] bg-white p-6 flex flex-col justify-between gap-8 transition-all hover:border-[#98A2B3] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0F5A4B]/15 cursor-pointer min-h-[210px]"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF8F6] text-[#0F5A4B]">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[#101828]">
                View a sample plan
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475467]">
                Explore a pre-filled UK couple scenario (Alex &amp; Sam) to see projections, taxes, and drawdown options.
              </p>
              <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5A4B]">
                <span>Explore example</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>
          </button>
        </div>

        {/* Backup & Restore Bar (works even with 0 saved plans) */}
        <div className="mt-8 pt-6 border-t border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-[#667085] leading-relaxed max-w-xl">
            Plans are stored locally on this device. Export a backup file anytime to keep a safe copy or move your plans to another browser or device.
          </p>
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onImportBackup}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium text-[#344054] transition-colors hover:bg-[#F9FAFB] whitespace-nowrap cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import backup</span>
            </button>
            {savedScenarios.length > 0 && (
              <button
                type="button"
                onClick={onExportAll}
                className="inline-flex items-center gap-1.5 min-h-[40px] rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium text-[#344054] transition-colors hover:bg-[#F9FAFB] whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export all</span>
              </button>
            )}
          </div>
        </div>

        <p className="mt-5 text-[11px] text-[#98A2B3] leading-relaxed">
          UK tax bands &amp; State Pension rules modelled on 2026/27 baseline · For educational planning, not regulated financial advice.
        </p>
      </main>

      {/* Saved Plans Picker Modal / Bottom Sheet */}
      {showSavedList && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#D0D5DD] sm:hidden" />
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#F2F4F7]">
              <div>
                <h2 className="text-lg font-semibold text-[#101828]">Open a saved plan</h2>
                <p className="text-xs text-[#667085] mt-0.5">
                  Select a plan stored on this device.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSavedList(false)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-[#F2F4F7] overflow-y-auto clean-scroll flex-1 my-1">
              {savedScenarios.map((sc) => (
                <div
                  key={sc.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowSavedList(false);
                      onOpenSaved(sc);
                    }}
                    className="flex-1 text-left min-w-0 group cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-[#101828] group-hover:text-[#0F5A4B] truncate">
                      {sc.name}
                    </div>
                    <div className="mt-0.5 text-xs text-[#667085] tabular-nums">
                      {formatGBP(sc.summary.startingPortfolio, true)} pot · {formatGBP(sc.summary.targetNetIncome)}/yr target · {formatPct(sc.summary.successRate, 0)} success
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#98A2B3]">Saved {sc.savedAt}</div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExportSaved(sc)}
                      aria-label={`Export ${sc.name}`}
                      title="Export plan JSON"
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-[#667085] hover:bg-[#EFF8F6] hover:text-[#0F5A4B] cursor-pointer"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSaved(sc.id)}
                      aria-label={`Delete ${sc.name}`}
                      title="Delete plan"
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-[#667085] hover:bg-red-50 hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#F2F4F7] flex items-center gap-2.5">
              <button
                type="button"
                onClick={onImportBackup}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-[#D0D5DD] bg-white px-4 text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import</span>
              </button>
              <button
                type="button"
                onClick={onExportAll}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-[#D0D5DD] bg-white px-4 text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export all</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSavedList(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#D0D5DD] bg-white px-4 text-sm font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
