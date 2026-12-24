import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import {
  AccountItem,
  PartnerProfile,
  QuickAccountDraft,
  RetirementPlan,
  WithdrawalStrategyId,
  WizardDraft,
} from '../../types/plan';
import { createBlankPlan } from '../../data/defaultPlan';
import {
  UK_CONSTANTS,
  WITHDRAWAL_STRATEGIES,
  calculateAnnualStatePension,
  calculateNMPA,
  calculateUKStatePensionAge,
  formatGBP,
  formatMonthYear,
  formatSpaLabel,
  getPartnerCurrentAge,
  inflateAmount,
} from '../../lib/ukFinance';
import { NumberInput, SegmentedControl, SliderField } from '../ui/Controls';

interface NewPlanWizardProps {
  initialDraft: WizardDraft | null;
  onDraftChange: (draft: WizardDraft) => void;
  onComplete: (plan: RetirementPlan) => void;
  onCancel: () => void;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type WizardStepId =
  | 'basics'
  | 'partnerA'
  | 'partnerB'
  | 'contributions'
  | 'accounts'
  | 'goal';

const DEFAULT_QUICK_ACCOUNTS: QuickAccountDraft[] = [
  {
    id: 'wiz-pen-a',
    name: '',
    type: 'pension',
    owner: 'A',
    balance: 0,
    equityPct: 75,
    bondPct: 20,
    cashPct: 5,
    annualFeePct: 0.4,
  },
  {
    id: 'wiz-isa-a',
    name: '',
    type: 'isa',
    owner: 'A',
    balance: 0,
    equityPct: 80,
    bondPct: 15,
    cashPct: 5,
    annualFeePct: 0.35,
  },
  {
    id: 'wiz-pen-b',
    name: '',
    type: 'pension',
    owner: 'B',
    balance: 0,
    equityPct: 75,
    bondPct: 20,
    cashPct: 5,
    annualFeePct: 0.4,
  },
  {
    id: 'wiz-isa-b',
    name: '',
    type: 'isa',
    owner: 'B',
    balance: 0,
    equityPct: 80,
    bondPct: 15,
    cashPct: 5,
    annualFeePct: 0.35,
  },
  {
    id: 'wiz-cash-j',
    name: 'Savings / Cash',
    type: 'cash',
    owner: 'joint',
    balance: 0,
    equityPct: 0,
    bondPct: 0,
    cashPct: 100,
    annualFeePct: 0,
  },
];

const OptionalCurrencyInput: React.FC<{
  label: string;
  value: number;
  placeholder?: string;
  helperText?: string;
  onChange: (value: number) => void;
}> = ({ label, value, placeholder = '0', helperText, onChange }) => (
  <label className="block space-y-1.5">
    <span className="block text-xs font-medium text-[#475467]">{label}</span>
    <div className="flex items-center rounded-lg border border-[#D0D5DD] bg-white transition-colors focus-within:border-[#0F5A4B] focus-within:ring-2 focus-within:ring-[#0F5A4B]/15">
      <span className="pl-3 pr-1 text-sm font-mono text-[#667085] select-none">£</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        value={value === 0 ? '' : value}
        placeholder={placeholder}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          onChange(Number.isNaN(parsed) ? 0 : Math.max(0, parsed));
        }}
        className="w-full min-h-[44px] bg-transparent pl-1 pr-3 font-mono text-sm font-medium text-[#101828] tabular-nums outline-none placeholder:text-[#98A2B3]"
      />
    </div>
    {helperText && <span className="block text-[11px] text-[#667085] leading-tight">{helperText}</span>}
  </label>
);

export const NewPlanWizard: React.FC<NewPlanWizardProps> = ({
  initialDraft,
  onDraftChange,
  onComplete,
  onCancel,
}) => {
  const [draftPlan, setDraftPlan] = useState<RetirementPlan>(
    () => initialDraft?.draftPlan ?? createBlankPlan()
  );
  const [stepIdx, setStepIdx] = useState<number>(() => initialDraft?.stepIdx ?? 0);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isCouple = draftPlan.settings.planningMode === 'couple';

  const [quickAccounts, setQuickAccounts] = useState<QuickAccountDraft[]>(
    () => initialDraft?.quickAccounts ?? DEFAULT_QUICK_ACCOUNTS
  );

  // Persist immediately on every field or step change
  const latestDraftRef = useRef<WizardDraft>({
    draftPlan,
    quickAccounts,
    stepIdx,
    updatedAt: new Date().toISOString(),
  });
  const finishedRef = useRef(false);

  useEffect(() => {
    if (finishedRef.current) return;
    const nextDraft: WizardDraft = {
      draftPlan,
      quickAccounts,
      stepIdx,
      updatedAt: new Date().toISOString(),
    };
    latestDraftRef.current = nextDraft;
    onDraftChange(nextDraft);
  }, [draftPlan, quickAccounts, stepIdx, onDraftChange]);

  // Also flush on tab switch / app backgrounding on Android
  useEffect(() => {
    const flush = () => {
      if (!finishedRef.current) {
        onDraftChange({
          ...latestDraftRef.current,
          updatedAt: new Date().toISOString(),
        });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, [onDraftChange]);

  const steps: { id: WizardStepId; title: string; short: string }[] = useMemo(() => {
    const list: { id: WizardStepId; title: string; short: string }[] = [
      { id: 'basics', title: 'About your plan', short: 'Basics' },
      { id: 'partnerA', title: isCouple ? 'Partner 1: Details & work' : 'Your details & work', short: isCouple ? 'Partner 1' : 'You' },
    ];
    if (isCouple) {
      list.push({ id: 'partnerB', title: 'Partner 2: Details & work', short: 'Partner 2' });
    }
    list.push(
      { id: 'contributions', title: 'Annual contributions until retirement', short: 'Savings' },
      { id: 'accounts', title: 'Current pensions, ISAs & cash', short: 'Balances' },
      { id: 'goal', title: 'Retirement income & review', short: 'Goal' }
    );
    return list;
  }, [isCouple]);

  const safeStepIdx = Math.min(stepIdx, steps.length - 1);
  const currentStep = steps[safeStepIdx];
  const progressPct = ((safeStepIdx + 1) / steps.length) * 100;

  const displayName = (id: 'A' | 'B') => {
    const raw = draftPlan.partners[id].name.trim();
    if (raw) return raw;
    if (!isCouple && id === 'A') return 'You';
    return id === 'A' ? 'Partner 1' : 'Partner 2';
  };

  const updatePartner = (id: 'A' | 'B', patch: Partial<PartnerProfile>) => {
    setDraftPlan((prev) => ({
      ...prev,
      partners: {
        ...prev.partners,
        [id]: { ...prev.partners[id], ...patch },
      },
    }));
  };

  const updateSettings = (patch: Partial<RetirementPlan['settings']>) => {
    setDraftPlan((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const visibleAccounts = useMemo(
    () => quickAccounts.filter((a) => isCouple || a.owner !== 'B'),
    [quickAccounts, isCouple]
  );

  const totalStartingBalances = useMemo(
    () => visibleAccounts.reduce((s, a) => s + (a.balance || 0), 0),
    [visibleAccounts]
  );

  const totalAnnualContribs = useMemo(() => {
    const a = draftPlan.partners.A.employmentStatus === 'retired'
      ? 0
      : draftPlan.partners.A.annualPensionContrib +
        draftPlan.partners.A.annualIsaContrib +
        draftPlan.partners.A.annualCashContrib;
    const b = !isCouple || draftPlan.partners.B.employmentStatus === 'retired'
      ? 0
      : draftPlan.partners.B.annualPensionContrib +
        draftPlan.partners.B.annualIsaContrib +
        draftPlan.partners.B.annualCashContrib;
    return a + b;
  }, [draftPlan.partners, isCouple]);

  const handleNext = () => {
    setValidationError(null);
    if (currentStep.id === 'partnerA' && !draftPlan.partners.A.name.trim()) {
      setValidationError('Please enter a name for yourself or Partner 1.');
      return;
    }
    if (currentStep.id === 'partnerB' && !draftPlan.partners.B.name.trim()) {
      setValidationError('Please enter a name for Partner 2.');
      return;
    }
    if (safeStepIdx < steps.length - 1) {
      setStepIdx(safeStepIdx + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      handleFinish();
    }
  };

  const handleBack = () => {
    setValidationError(null);
    if (safeStepIdx > 0) {
      setStepIdx(safeStepIdx - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      onCancel();
    }
  };

  const handleFinish = () => {
    const finalNameA = draftPlan.partners.A.name.trim() || (isCouple ? 'Partner 1' : 'You');
    const finalNameB = draftPlan.partners.B.name.trim() || 'Partner 2';

    const finalAccounts: AccountItem[] = visibleAccounts
      .filter((a) => a.balance > 0)
      .map((a) => {
        const ownerName =
          a.owner === 'joint' ? 'Joint' : a.owner === 'A' ? finalNameA : finalNameB;
        const typeLabel =
          a.type === 'pension' ? 'Pension' : a.type === 'isa' ? 'ISA' : 'Cash Savings';
        return {
          id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: a.name.trim() || `${ownerName} ${typeLabel}`,
          type: a.type,
          owner: isCouple ? a.owner : a.owner === 'joint' ? 'joint' : 'A',
          balance: a.balance,
          equityPct: a.equityPct,
          bondPct: a.bondPct,
          cashPct: a.cashPct,
          annualFeePct: a.annualFeePct,
        };
      });

    // If user left all balances £0, add one £0 placeholder cash account so Accounts view stays clean
    if (finalAccounts.length === 0) {
      finalAccounts.push({
        id: `acc-${Date.now()}-cash`,
        name: 'Cash Savings',
        type: 'cash',
        owner: isCouple ? 'joint' : 'A',
        balance: 0,
        equityPct: 0,
        bondPct: 0,
        cashPct: 100,
        annualFeePct: 0,
      });
    }

    const planName =
      draftPlan.name.trim() ||
      (isCouple ? `${finalNameA} & ${finalNameB} Plan` : `${finalNameA}'s Retirement Plan`);

    const finalPlan: RetirementPlan = {
      ...draftPlan,
      id: `plan-${Date.now()}`,
      name: planName,
      partners: {
        A: {
          ...draftPlan.partners.A,
          name: finalNameA,
          annualPensionContrib:
            draftPlan.partners.A.employmentStatus === 'retired'
              ? 0
              : draftPlan.partners.A.annualPensionContrib,
          annualIsaContrib:
            draftPlan.partners.A.employmentStatus === 'retired'
              ? 0
              : draftPlan.partners.A.annualIsaContrib,
          annualCashContrib:
            draftPlan.partners.A.employmentStatus === 'retired'
              ? 0
              : draftPlan.partners.A.annualCashContrib,
        },
        B: {
          ...draftPlan.partners.B,
          name: finalNameB,
          annualPensionContrib:
            draftPlan.partners.B.employmentStatus === 'retired'
              ? 0
              : draftPlan.partners.B.annualPensionContrib,
          annualIsaContrib:
            draftPlan.partners.B.employmentStatus === 'retired'
              ? 0
              : draftPlan.partners.B.annualIsaContrib,
          annualCashContrib:
            draftPlan.partners.B.employmentStatus === 'retired'
              ? 0
              : draftPlan.partners.B.annualCashContrib,
        },
      },
      accounts: finalAccounts,
    };

    finishedRef.current = true;
    onComplete(finalPlan);
  };

  const addExtraAccount = () => {
    setQuickAccounts((prev) => [
      ...prev,
      {
        id: `wiz-extra-${Date.now()}`,
        name: '',
        type: 'pension',
        owner: 'A',
        balance: 0,
        equityPct: 75,
        bondPct: 20,
        cashPct: 5,
        annualFeePct: 0.4,
      },
    ]);
  };

  const updateQuickAccount = (id: string, patch: Partial<QuickAccountDraft>) => {
    setQuickAccounts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
    );
  };

  const removeQuickAccount = (id: string) => {
    setQuickAccounts((prev) => prev.filter((a) => a.id !== id));
  };

  const renderPartnerStep = (id: 'A' | 'B') => {
    const p = draftPlan.partners[id];
    const curAge = getPartnerCurrentAge(p.birthYear, p.birthMonth);
    const spa = calculateUKStatePensionAge(
      p.birthYear,
      p.birthMonth,
      draftPlan.settings.assumeProposedSpa68
    );
    const nmpa = calculateNMPA(p.birthYear, p.birthMonth);
    const spAnnual = calculateAnnualStatePension(p, draftPlan.settings.fullStatePensionAnnual);
    const drawdownBeforeNmpa = p.pensionDrawdownAge < nmpa;
    const isRetired = p.employmentStatus === 'retired';
    const retireYear = UK_CONSTANTS.currentYear + Math.max(0, p.retirementAge - curAge);
    const drawdownYear = UK_CONSTANTS.currentYear + Math.max(0, p.pensionDrawdownAge - curAge);

    return (
      <div key={id} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-[#475467]">
              {!isCouple && id === 'A' ? 'Your first name' : id === 'A' ? 'Partner 1 first name' : 'Partner 2 first name'}
            </span>
            <input
              type="text"
              autoFocus
              value={p.name}
              placeholder={id === 'A' ? 'e.g. Sarah' : 'e.g. David'}
              onChange={(e) => {
                setValidationError(null);
                updatePartner(id, { name: e.target.value });
              }}
              className="w-full min-h-[46px] rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm font-medium text-[#101828] outline-none focus:border-[#0F5A4B] focus:ring-2 focus:ring-[#0F5A4B]/15 placeholder:text-[#98A2B3]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#475467]">Birth month</span>
            <select
              value={p.birthMonth}
              onChange={(e) => updatePartner(id, { birthMonth: Number(e.target.value) })}
              className="w-full min-h-[44px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm text-[#101828] outline-none focus:border-[#0F5A4B] cursor-pointer"
            >
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <NumberInput
            label="Birth year"
            value={p.birthYear}
            min={1948}
            max={2006}
            step={1}
            helperText="Between 1948 and 2006"
            onChange={(v) => updatePartner(id, { birthYear: Math.round(v) })}
          />
        </div>

        {/* Live UK State Pension Preview */}
        <div className="rounded-xl bg-[#EFF8F6] border border-[#D6EDE8] px-4 py-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#0B463A]">
              Calculated UK State Pension age (currently age {curAge})
            </div>
            <div className="text-xs text-[#475467] mt-0.5">
              {spa.ruleNote} · Estimated {formatGBP(spAnnual)}/yr in today’s money
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="font-mono text-base font-semibold text-[#0F5A4B] tabular-nums">
              {formatSpaLabel(spa.ageYears, spa.ageMonths)}
            </div>
            <div className="text-[11px] text-[#0B463A]">
              {formatMonthYear(spa.spaMonth, spa.spaYear)}
            </div>
          </div>
        </div>

        {/* Work & Employment */}
        <div className="space-y-4 pt-1 border-t border-[#F2F4F7]">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#475467]">Current work status</span>
            <SegmentedControl
              fullWidth
              size="md"
              options={[
                { value: 'working', label: 'Working' },
                { value: 'part-time', label: 'Part-time' },
                { value: 'retired', label: 'Already retired' },
              ]}
              value={p.employmentStatus ?? 'working'}
              onChange={(status) => {
                updatePartner(id, {
                  employmentStatus: status,
                  retirementAge: status === 'retired' ? curAge : Math.max(curAge + 1, p.retirementAge),
                });
              }}
            />
          </div>

          {!isRetired && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <OptionalCurrencyInput
                label="Current annual gross salary (optional)"
                value={p.annualSalary ?? 0}
                placeholder="e.g. 55000"
                helperText="For context only — retirement spending uses your target income"
                onChange={(v) => updatePartner(id, { annualSalary: v })}
              />
              <div className="flex flex-col justify-center">
                <SliderField
                  label="Planned retirement age"
                  value={p.retirementAge}
                  min={Math.max(50, curAge)}
                  max={75}
                  displayValue={`Age ${p.retirementAge} (${retireYear})`}
                  helperText={`${Math.max(0, p.retirementAge - curAge)} working year(s) left`}
                  onChange={(v) => updatePartner(id, { retirementAge: v })}
                />
              </div>
            </div>
          )}
        </div>

        {/* Pension Drawdown & NI Years */}
        <div className="space-y-5 pt-2 border-t border-[#F2F4F7]">
          <SliderField
            label="When do you want to start pension drawdown?"
            value={p.pensionDrawdownAge}
            min={55}
            max={75}
            displayValue={`Age ${p.pensionDrawdownAge} (${drawdownYear})`}
            helperText={
              p.pensionDrawdownAge > p.retirementAge
                ? `Bridges ${p.pensionDrawdownAge - p.retirementAge} yr(s) using ISAs & cash first`
                : `Legal UK minimum pension access age (NMPA) is ${nmpa}`
            }
            onChange={(v) => updatePartner(id, { pensionDrawdownAge: v })}
          />

          {drawdownBeforeNmpa && (
            <div className="flex items-start gap-2.5 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                UK Normal Minimum Pension Age rises to <strong>57 from 6 April 2028</strong>. Most private pensions cannot be accessed before age {nmpa}.
              </span>
            </div>
          )}

          <SliderField
            label="Expected UK National Insurance qualifying years"
            value={p.qualifyingNiYears}
            min={0}
            max={35}
            displayValue={`${p.qualifyingNiYears} / 35 yrs`}
            helperText={
              p.qualifyingNiYears < 10
                ? 'Minimum 10 years needed to qualify for UK State Pension'
                : `${Math.round((p.qualifyingNiYears / 35) * 100)}% of full new State Pension (${formatGBP(spAnnual)}/yr)`
            }
            onChange={(v) => updatePartner(id, { qualifyingNiYears: v })}
          />
        </div>
      </div>
    );
  };

  const spaA = calculateUKStatePensionAge(
    draftPlan.partners.A.birthYear,
    draftPlan.partners.A.birthMonth,
    draftPlan.settings.assumeProposedSpa68
  );
  const spaB = calculateUKStatePensionAge(
    draftPlan.partners.B.birthYear,
    draftPlan.partners.B.birthMonth,
    draftPlan.settings.assumeProposedSpa68
  );
  const spAnnualA = calculateAnnualStatePension(draftPlan.partners.A, draftPlan.settings.fullStatePensionAnnual);
  const spAnnualB = isCouple
    ? calculateAnnualStatePension(draftPlan.partners.B, draftPlan.settings.fullStatePensionAnnual)
    : 0;

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#101828] flex flex-col">
      {/* Top Wizard Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4E7EC] bg-white/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475467] hover:text-[#101828] whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Save &amp; exit</span>
          </button>
          <div className="flex items-center gap-2 text-xs text-[#667085] whitespace-nowrap">
            <span className="hidden sm:inline">Auto-saved</span>
            <span aria-hidden="true" className="hidden sm:inline text-[#D0D5DD]">·</span>
            <span className="font-mono font-medium tabular-nums">
              Step {safeStepIdx + 1} of {steps.length}
            </span>
          </div>
        </div>
        <div className="h-1 w-full bg-[#EAECF0]">
          <div
            className="h-full bg-[#0F5A4B] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Form Body */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-32">
        {/* Compact Step Breadcrumbs on larger screens */}
        <div className="hidden sm:flex items-center gap-2 text-xs text-[#667085] mb-5 flex-wrap">
          {steps.map((s, idx) => (
            <React.Fragment key={s.id}>
              <button
                type="button"
                onClick={() => idx <= safeStepIdx && setStepIdx(idx)}
                className={`whitespace-nowrap ${
                  idx === safeStepIdx
                    ? 'font-semibold text-[#0F5A4B]'
                    : idx < safeStepIdx
                    ? 'text-[#344054] hover:underline cursor-pointer'
                    : 'text-[#98A2B3] cursor-default'
                }`}
              >
                {idx + 1}. {s.short}
              </button>
              {idx < steps.length - 1 && (
                <span aria-hidden="true" className="text-[#D0D5DD]">·</span>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-8 shadow-xs">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#101828]">
            {currentStep.title}
          </h1>

          <div className="mt-6">
            {/* Step 1: Basics */}
            {currentStep.id === 'basics' && (
              <div className="space-y-6">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#475467]">Plan name (optional)</span>
                  <input
                    type="text"
                    value={draftPlan.name === 'My Retirement Plan' ? '' : draftPlan.name}
                    placeholder="e.g. Our Early Retirement Plan"
                    onChange={(e) =>
                      setDraftPlan((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    className="w-full min-h-[46px] rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-sm font-medium text-[#101828] outline-none focus:border-[#0F5A4B] focus:ring-2 focus:ring-[#0F5A4B]/15 placeholder:text-[#98A2B3]"
                  />
                </label>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#475467]">Who are you planning for?</span>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { value: 'couple' as const, title: 'A couple', desc: 'Independent ages, contributions & UK tax bands for two' },
                      { value: 'single' as const, title: 'Just me', desc: 'Individual pension, ISA, cash & State Pension plan' },
                    ].map((opt) => {
                      const active = draftPlan.settings.planningMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateSettings({ planningMode: opt.value })}
                          className={`text-left rounded-xl border p-4 transition-all cursor-pointer ${
                            active
                              ? 'border-[#0F5A4B] bg-[#EFF8F6]/70 ring-1 ring-[#0F5A4B]'
                              : 'border-[#E4E7EC] bg-white hover:border-[#98A2B3]'
                          }`}
                        >
                          <div className="text-sm font-semibold text-[#101828]">{opt.title}</div>
                          <div className="mt-1 text-xs text-[#667085] leading-snug">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#475467]">Where do you pay UK Income Tax?</span>
                  <SegmentedControl
                    fullWidth
                    size="md"
                    options={[
                      { value: 'ewni', label: 'England / Wales / NI' },
                      { value: 'scotland', label: 'Scotland' },
                    ]}
                    value={draftPlan.settings.taxRegion}
                    onChange={(v) => updateSettings({ taxRegion: v })}
                  />
                  <p className="text-xs text-[#667085]">
                    {draftPlan.settings.taxRegion === 'ewni'
                      ? 'Personal Allowance £12,570 · Basic 20% to £50,270 · Higher 40% · Additional 45%'
                      : 'Uses Scottish Income Tax bands (19% / 20% / 21% / 42% / 45% / 48%).'}
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#475467]">State Pension age assumption</span>
                  <SegmentedControl
                    fullWidth
                    size="md"
                    options={[
                      { value: 'legislated', label: 'Current law (67)' },
                      { value: 'spa68', label: 'Proposed rise (68)' },
                    ]}
                    value={draftPlan.settings.assumeProposedSpa68 ? 'spa68' : 'legislated'}
                    onChange={(v) => updateSettings({ assumeProposedSpa68: v === 'spa68' })}
                  />
                  <p className="text-xs text-[#667085]">
                    Only affects people born after April 1977.
                  </p>
                </div>
              </div>
            )}

            {/* Step 2 & 3: Partner Details */}
            {currentStep.id === 'partnerA' && renderPartnerStep('A')}
            {currentStep.id === 'partnerB' && renderPartnerStep('B')}

            {/* Step 4: Annual Contributions */}
            {currentStep.id === 'contributions' && (
              <div className="space-y-6">
                <p className="text-sm text-[#475467]">
                  Enter how much you plan to contribute each year while still working. Contributions stay fixed at the exact £ amount you enter (not increased with inflation, respecting frozen £60k pension and £20k ISA limits) and stop automatically at retirement.
                </p>

                {(['A', ...(isCouple ? ['B'] : [])] as ('A' | 'B')[]).map((pid) => {
                  const p = draftPlan.partners[pid];
                  const retired = p.employmentStatus === 'retired';
                  const subtotal = retired
                    ? 0
                    : p.annualPensionContrib + p.annualIsaContrib + p.annualCashContrib;
                  return (
                    <div
                      key={pid}
                      className="space-y-4 pt-4 first:pt-0 border-t first:border-t-0 border-[#F2F4F7]"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-semibold text-[#101828]">{displayName(pid)}</h2>
                          <p className="text-xs text-[#667085]">
                            {retired
                              ? 'Marked as already retired — no ongoing contributions'
                              : `Contributes until retiring at age ${p.retirementAge}`}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#0F5A4B] tabular-nums">
                          {formatGBP(subtotal)}/yr
                        </span>
                      </div>

                      {!retired && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          <OptionalCurrencyInput
                            label="Pension (gross/yr)"
                            value={p.annualPensionContrib}
                            helperText="Incl. employer + tax relief (£60k AA)"
                            onChange={(v) => updatePartner(pid, { annualPensionContrib: v })}
                          />
                          <OptionalCurrencyInput
                            label="ISA (/yr)"
                            value={p.annualIsaContrib}
                            helperText="Max £20,000/yr allowance"
                            onChange={(v) => updatePartner(pid, { annualIsaContrib: v })}
                          />
                          <OptionalCurrencyInput
                            label="Cash savings (/yr)"
                            value={p.annualCashContrib}
                            helperText="Added each working year"
                            onChange={(v) => updatePartner(pid, { annualCashContrib: v })}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="rounded-xl bg-[#F9FAFB] border border-[#E4E7EC] px-4 py-3 flex items-center justify-between text-sm">
                  <span className="text-[#475467]">Combined annual contributions</span>
                  <span className="font-mono font-semibold text-[#101828] tabular-nums">
                    {formatGBP(totalAnnualContribs)} / yr
                  </span>
                </div>
              </div>
            )}

            {/* Step 5: Starting Accounts & Balances */}
            {currentStep.id === 'accounts' && (
              <div className="space-y-5">
                <p className="text-sm text-[#475467]">
                  Add your current pension pots, ISAs, and cash savings. You can refine exact funds, asset mixes, and fees later in the Accounts tab.
                </p>

                <div className="space-y-3">
                  {visibleAccounts.map((acc) => {
                    const ownerLabel =
                      acc.owner === 'joint'
                        ? 'Joint'
                        : displayName(acc.owner);
                    const defaultLabel =
                      acc.type === 'pension'
                        ? `${ownerLabel} Pension`
                        : acc.type === 'isa'
                        ? `${ownerLabel} ISA`
                        : 'Cash Savings';

                    return (
                      <div
                        key={acc.id}
                        className="rounded-xl border border-[#E4E7EC] p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                      >
                        <label className="sm:col-span-5 block space-y-1">
                          <span className="text-xs font-medium text-[#475467]">
                            {acc.type === 'pension' ? 'Pension name' : acc.type === 'isa' ? 'ISA name' : 'Cash account'} ({ownerLabel})
                          </span>
                          <input
                            type="text"
                            value={acc.name}
                            placeholder={defaultLabel}
                            onChange={(e) => updateQuickAccount(acc.id, { name: e.target.value })}
                            className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm text-[#101828] outline-none focus:border-[#0F5A4B]"
                          />
                        </label>

                        <div className="sm:col-span-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-[#475467]">Type / Owner</span>
                            <select
                              value={`${acc.type}:${acc.owner}`}
                              onChange={(e) => {
                                const [t, o] = e.target.value.split(':') as ['pension' | 'isa' | 'cash', 'A' | 'B' | 'joint'];
                                updateQuickAccount(acc.id, {
                                  type: t,
                                  owner: o,
                                  equityPct: t === 'cash' ? 0 : 75,
                                  bondPct: t === 'cash' ? 0 : 20,
                                  cashPct: t === 'cash' ? 100 : 5,
                                  annualFeePct: t === 'cash' ? 0 : 0.38,
                                });
                              }}
                              className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-2.5 text-xs font-medium text-[#101828] outline-none focus:border-[#0F5A4B] cursor-pointer"
                            >
                              <option value="pension:A">Pension · {displayName('A')}</option>
                              {isCouple && <option value="pension:B">Pension · {displayName('B')}</option>}
                              <option value="isa:A">ISA · {displayName('A')}</option>
                              {isCouple && <option value="isa:B">ISA · {displayName('B')}</option>}
                              <option value="cash:joint">Cash · Joint</option>
                              <option value="cash:A">Cash · {displayName('A')}</option>
                              {isCouple && <option value="cash:B">Cash · {displayName('B')}</option>}
                            </select>
                          </label>
                        </div>

                        <div className="sm:col-span-3">
                          <OptionalCurrencyInput
                            label="Current balance"
                            value={acc.balance}
                            onChange={(v) => updateQuickAccount(acc.id, { balance: v })}
                          />
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => removeQuickAccount(acc.id)}
                            aria-label="Remove account"
                            className="flex h-[42px] w-[42px] items-center justify-center rounded-lg text-[#667085] hover:bg-red-50 hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={addExtraAccount}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add another pot or account</span>
                  </button>
                  <div className="font-mono text-sm font-semibold text-[#101828] tabular-nums">
                    Total entered: {formatGBP(totalStartingBalances)}
                  </div>
                </div>
              </div>
            )}

            {/* Step 6: Goal & Review */}
            {currentStep.id === 'goal' && (() => {
              const curAgeA = getPartnerCurrentAge(draftPlan.partners.A.birthYear, draftPlan.partners.A.birthMonth);
              const curAgeB = isCouple
                ? getPartnerCurrentAge(draftPlan.partners.B.birthYear, draftPlan.partners.B.birthMonth)
                : curAgeA;
              const yrsToRetireA = Math.max(0, draftPlan.partners.A.retirementAge - curAgeA);
              const yrsToRetireB = isCouple
                ? Math.max(0, draftPlan.partners.B.retirementAge - curAgeB)
                : yrsToRetireA;
              const yrsToFullRetire = Math.max(yrsToRetireA, yrsToRetireB);
              const fullRetireYear = UK_CONSTANTS.currentYear + yrsToFullRetire;
              const inflatedAtRetire = inflateAmount(
                draftPlan.settings.targetNetIncome,
                draftPlan.settings.inflationRatePct,
                yrsToFullRetire
              );
              const inflatedPlus15 = inflateAmount(
                draftPlan.settings.targetNetIncome,
                draftPlan.settings.inflationRatePct,
                yrsToFullRetire + 15
              );

              return (
              <div className="space-y-6">
                <div className="space-y-3">
                  <SliderField
                    label="Target annual net income (in today's £, after tax)"
                    value={draftPlan.settings.targetNetIncome}
                    min={15000}
                    max={120000}
                    step={1000}
                    displayValue={`${formatGBP(draftPlan.settings.targetNetIncome)} / yr`}
                    helperText={`${formatGBP(Math.round(draftPlan.settings.targetNetIncome / 12))} / month in today's purchasing power`}
                    onChange={(v) => updateSettings({ targetNetIncome: v })}
                  />

                  <div className="rounded-xl bg-[#EFF8F6] border border-[#D6EDE8] px-4 py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-[#0B463A]">
                        In {fullRetireYear} (full retirement · {yrsToFullRetire} yr{yrsToFullRetire === 1 ? '' : 's'} away)
                      </div>
                      <div className="mt-0.5 font-mono text-base font-semibold text-[#0F5A4B] tabular-nums">
                        {formatGBP(inflatedAtRetire)} / yr
                      </div>
                      <div className="text-[11px] text-[#475467]">
                        {formatGBP(Math.round(inflatedAtRetire / 12))}/mo needed to match today’s lifestyle
                      </div>
                    </div>
                    <div className="sm:border-l sm:border-[#D6EDE8] sm:pl-4">
                      <div className="text-[#0B463A]">
                        In {fullRetireYear + 15} (15 yrs into retirement)
                      </div>
                      <div className="mt-0.5 font-mono text-base font-semibold text-[#0F5A4B] tabular-nums">
                        {formatGBP(inflatedPlus15)} / yr
                      </div>
                      <div className="text-[11px] text-[#475467]">
                        Rising yearly at {draftPlan.settings.inflationRatePct.toFixed(1)}% CPI inflation
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <SliderField
                    label="Expected inflation rate (CPI)"
                    value={draftPlan.settings.inflationRatePct}
                    min={0.5}
                    max={6}
                    step={0.1}
                    displayValue={`${draftPlan.settings.inflationRatePct.toFixed(1)}% / yr`}
                    helperText="Applied every year to your target income & State Pension"
                    onChange={(v) => updateSettings({ inflationRatePct: v })}
                  />

                  <SliderField
                    label="Plan funds to last until age"
                    value={draftPlan.settings.horizonAge}
                    min={85}
                    max={105}
                    displayValue={`Age ${draftPlan.settings.horizonAge}`}
                    helperText="Applied to youngest partner"
                    onChange={(v) => updateSettings({ horizonAge: v })}
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#475467]">25% tax-free pension cash</span>
                  <SegmentedControl
                    fullWidth
                    size="md"
                    options={[
                      { value: 'ufpls', label: 'UFPLS (yearly)' },
                      { value: 'upfront', label: 'Upfront lump sum' },
                    ]}
                    value={draftPlan.settings.lumpSumMode}
                    onChange={(v) => updateSettings({ lumpSumMode: v })}
                  />
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#475467]">Starting withdrawal strategy</span>
                  <select
                    value={draftPlan.settings.withdrawalStrategy}
                    onChange={(e) =>
                      updateSettings({ withdrawalStrategy: e.target.value as WithdrawalStrategyId })
                    }
                    className="w-full min-h-[44px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm font-medium text-[#101828] outline-none focus:border-[#0F5A4B] cursor-pointer"
                  >
                    {WITHDRAWAL_STRATEGIES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Plain-language Summary */}
                <div className="rounded-xl bg-[#F9FAFB] border border-[#E4E7EC] p-4 sm:p-5 space-y-3">
                  <div className="text-xs font-semibold text-[#101828]">Ready to simulate your plan</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="text-[#667085]">Starting pot</div>
                      <div className="mt-0.5 font-mono font-semibold text-[#101828] tabular-nums">
                        {formatGBP(totalStartingBalances, true)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#667085]">Annual saving</div>
                      <div className="mt-0.5 font-mono font-semibold text-[#101828] tabular-nums">
                        {formatGBP(totalAnnualContribs, true)}/yr
                      </div>
                    </div>
                    <div>
                      <div className="text-[#667085]">State Pension</div>
                      <div className="mt-0.5 font-mono font-semibold text-[#101828] tabular-nums">
                        {formatGBP(spAnnualA + spAnnualB, true)}/yr
                      </div>
                    </div>
                    <div>
                      <div className="text-[#667085]">State Pension age</div>
                      <div className="mt-0.5 font-mono font-semibold text-[#101828] tabular-nums">
                        {isCouple
                          ? `${formatSpaLabel(spaA.ageYears, spaA.ageMonths)} & ${formatSpaLabel(spaB.ageYears, spaB.ageMonths)}`
                          : formatSpaLabel(spaA.ageYears, spaA.ageMonths)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              );
            })()}

            {validationError && (
              <p role="alert" className="mt-4 text-xs font-medium text-[#DC2626]">
                {validationError}
              </p>
            )}
          </div>
        </div>
      </main>

      {/* Sticky Bottom Action Bar (Thumb-zone friendly) */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E4E7EC] bg-white/95 backdrop-blur-md pb-safe">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-[#D0D5DD] bg-white px-5 text-sm font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{safeStepIdx === 0 ? 'Cancel' : 'Back'}</span>
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#0F5A4B] px-6 text-sm font-medium text-white hover:bg-[#0B463A] active:scale-[0.99] transition-all cursor-pointer"
          >
            {safeStepIdx === steps.length - 1 ? (
              <>
                <Check className="h-4 w-4" />
                <span>Launch plan</span>
              </>
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
};
