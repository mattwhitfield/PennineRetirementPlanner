import React, { useMemo, useState } from 'react';
import { ArrowRight, BookmarkPlus, Download } from 'lucide-react';
import { RetirementPlan, SimulationSummary, WithdrawalStrategyId } from '../../types/plan';
import {
  UK_CONSTANTS,
  WITHDRAWAL_STRATEGIES,
  calculateAnnualStatePension,
  calculateUKStatePensionAge,
  formatGBP,
  formatMonthYear,
  formatPct,
  formatSpaLabel,
  getPartnerCurrentAge,
  inflateAmount,
} from '../../lib/ukFinance';
import { SegmentedControl, SliderField, SuccessRing } from '../ui/Controls';
import {
  BalanceCompositionChart,
  IncomeMixChart,
  PortfolioFanChart,
} from '../charts/ProjectionCharts';

interface OverviewViewProps {
  plan: RetirementPlan;
  summary: SimulationSummary;
  onUpdateSettings: (patch: Partial<RetirementPlan['settings']>) => void;
  onUpdatePartner: (id: 'A' | 'B', patch: Partial<RetirementPlan['partners']['A']>) => void;
  onSaveScenario: () => void;
  onExportPlan: () => void;
  onNavigate: (tab: 'overview' | 'plan' | 'accounts' | 'strategies' | 'ledger') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  plan,
  summary,
  onUpdateSettings,
  onUpdatePartner,
  onSaveScenario,
  onExportPlan,
  onNavigate,
}) => {
  const [chartTab, setChartTab] = useState<'fan' | 'income' | 'wrappers'>('fan');
  const isCouple = plan.settings.planningMode === 'couple';
  const real = plan.settings.showRealTerms;

  const spaA = calculateUKStatePensionAge(
    plan.partners.A.birthYear,
    plan.partners.A.birthMonth,
    plan.settings.assumeProposedSpa68
  );
  const spaB = calculateUKStatePensionAge(
    plan.partners.B.birthYear,
    plan.partners.B.birthMonth,
    plan.settings.assumeProposedSpa68
  );
  const spA = calculateAnnualStatePension(plan.partners.A, plan.settings.fullStatePensionAnnual);
  const spB = isCouple ? calculateAnnualStatePension(plan.partners.B, plan.settings.fullStatePensionAnnual) : 0;

  const finalRow = summary.deterministicRows[summary.deterministicRows.length - 1];
  const displayFactorEnd = real ? 1 : finalRow?.inflationFactor ?? 1;

  const milestones = useMemo(() => {
    const items: { year: number; title: string; detail: string; ageLabel: string; kind: string }[] = [];
    const curAgeA = getPartnerCurrentAge(plan.partners.A.birthYear, plan.partners.A.birthMonth);
    const curAgeB = getPartnerCurrentAge(plan.partners.B.birthYear, plan.partners.B.birthMonth);

    items.push({
      year: UK_CONSTANTS.currentYear + Math.max(0, plan.partners.A.retirementAge - curAgeA),
      title: `${plan.partners.A.name} retires`,
      detail: 'Contributions stop',
      ageLabel: `Age ${plan.partners.A.retirementAge}`,
      kind: 'retire',
    });
    items.push({
      year: UK_CONSTANTS.currentYear + Math.max(0, plan.partners.A.pensionDrawdownAge - curAgeA),
      title: `${plan.partners.A.name} pension drawdown`,
      detail: plan.settings.lumpSumMode === 'upfront' ? '25% tax-free cash taken' : 'UFPLS drawdown begins',
      ageLabel: `Age ${plan.partners.A.pensionDrawdownAge}`,
      kind: 'drawdown',
    });
    items.push({
      year: spaA.spaYear,
      title: `${plan.partners.A.name} State Pension`,
      detail: `${formatGBP(spA)}/yr real`,
      ageLabel: formatSpaLabel(spaA.ageYears, spaA.ageMonths),
      kind: 'spa',
    });

    if (isCouple) {
      items.push({
        year: UK_CONSTANTS.currentYear + Math.max(0, plan.partners.B.retirementAge - curAgeB),
        title: `${plan.partners.B.name} retires`,
        detail: 'Contributions stop',
        ageLabel: `Age ${plan.partners.B.retirementAge}`,
        kind: 'retire',
      });
      items.push({
        year: UK_CONSTANTS.currentYear + Math.max(0, plan.partners.B.pensionDrawdownAge - curAgeB),
        title: `${plan.partners.B.name} pension drawdown`,
        detail: plan.settings.lumpSumMode === 'upfront' ? '25% tax-free cash taken' : 'UFPLS drawdown begins',
        ageLabel: `Age ${plan.partners.B.pensionDrawdownAge}`,
        kind: 'drawdown',
      });
      items.push({
        year: spaB.spaYear,
        title: `${plan.partners.B.name} State Pension`,
        detail: `${formatGBP(spB)}/yr real`,
        ageLabel: formatSpaLabel(spaB.ageYears, spaB.ageMonths),
        kind: 'spa',
      });
    }

    return items.sort((a, b) => a.year - b.year);
  }, [plan, spaA, spaB, spA, spB, isCouple]);

  const activeStrategy = WITHDRAWAL_STRATEGIES.find((s) => s.id === plan.settings.withdrawalStrategy);

  const survivalBuckets = useMemo(() => {
    const cohorts = [...summary.cohorts].sort((a, b) => a.startYear - b.startYear);
    return cohorts;
  }, [summary.cohorts]);

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#101828] [text-wrap:balance]">
            Retirement Outlook
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            {isCouple ? `${plan.partners.A.name} & ${plan.partners.B.name}` : plan.partners.A.name}
            <span aria-hidden="true" className="mx-2 text-[#D0D5DD]">·</span>
            {activeStrategy?.shortName}
            <span aria-hidden="true" className="mx-2 text-[#D0D5DD]">·</span>
            {plan.settings.simulationMode === 'historical'
              ? `${summary.totalRuns} rolling historical cycles (1928–2024)`
              : `${summary.totalRuns} historical bootstrap paths`}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <SegmentedControl
            options={[
              { value: 'nominal', label: 'With inflation' },
              { value: 'real', label: "Today's £" },
            ]}
            value={real ? 'real' : 'nominal'}
            onChange={(v) => onUpdateSettings({ showRealTerms: v === 'real' })}
          />
          <button
            type="button"
            onClick={onExportPlan}
            title="Export current plan as JSON backup"
            className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-xs font-medium text-[#344054] transition-colors hover:bg-[#F9FAFB] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={onSaveScenario}
            className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium text-[#344054] transition-colors hover:bg-[#F9FAFB] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
            <span>Save scenario</span>
          </button>
        </div>
      </div>

      {/* Hero Focal Split: Success Probability + Interactive Levers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 rounded-2xl border border-[#E4E7EC] bg-white p-6 flex flex-col justify-between gap-6">
          <div className="flex items-center gap-5">
            <SuccessRing pct={summary.successRatePct} size={116} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#667085]">Probability of success</div>
              <div className="mt-1 text-base font-semibold text-[#101828] leading-snug">
                {summary.successRatePct >= 85
                  ? `Funded through to age ${plan.settings.horizonAge}`
                  : summary.successRatePct >= 70
                  ? 'Sensitive to poor early markets'
                  : 'Shortfall risk in historical cycles'}
              </div>
              <p className="mt-1.5 text-xs text-[#475467] leading-relaxed">
                {summary.successfulRuns} of {summary.totalRuns} historical return paths met{' '}
                <span className="font-mono font-medium text-[#101828] tabular-nums">
                  {formatGBP(plan.settings.targetNetIncome)}/yr
                </span>{' '}
                net after UK Income Tax.
              </p>
            </div>
          </div>

          <div className="border-t border-[#F2F4F7] pt-4 grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-[#667085]">Median longevity</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#101828] tabular-nums">
                {summary.medianRunOutAge === null
                  ? `Age ${plan.settings.horizonAge}+`
                  : `Age ${summary.medianRunOutAge}`}
              </div>
            </div>
            <div>
              <div className="text-[#667085]">10th percentile stress</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#101828] tabular-nums">
                {summary.p10RunOutAge === null
                  ? `Age ${plan.settings.horizonAge}+`
                  : `Runs out at ${summary.p10RunOutAge}`}
              </div>
            </div>
          </div>
        </div>

        {/* Fast Interactive Planning Levers */}
        <div className="lg:col-span-7 rounded-2xl border border-[#E4E7EC] bg-white p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#101828]">Key Retirement Levers</h2>
            <SegmentedControl
              options={[
                { value: 'bootstrap', label: 'Monte Carlo' },
                { value: 'historical', label: 'Historical Cycles' },
              ]}
              value={plan.settings.simulationMode}
              onChange={(v) => onUpdateSettings({ simulationMode: v })}
            />
          </div>

          <div className="space-y-5">
            {(() => {
              const curAgeA = getPartnerCurrentAge(plan.partners.A.birthYear, plan.partners.A.birthMonth);
              const curAgeB = isCouple
                ? getPartnerCurrentAge(plan.partners.B.birthYear, plan.partners.B.birthMonth)
                : curAgeA;
              const yrsToRetire = Math.max(
                Math.max(0, plan.partners.A.retirementAge - curAgeA),
                isCouple ? Math.max(0, plan.partners.B.retirementAge - curAgeB) : 0
              );
              const retireYear = UK_CONSTANTS.currentYear + yrsToRetire;
              const inflatedTarget = inflateAmount(
                plan.settings.targetNetIncome,
                plan.settings.inflationRatePct,
                yrsToRetire
              );
              return (
                <SliderField
                  id="target-income-slider"
                  label="Target net income (enter in today's £, rises with inflation)"
                  value={plan.settings.targetNetIncome}
                  min={15000}
                  max={120000}
                  step={1000}
                  displayValue={`${formatGBP(plan.settings.targetNetIncome)} / yr`}
                  helperText={`${formatGBP(Math.round(plan.settings.targetNetIncome / 12))}/mo today · ≈ ${formatGBP(inflatedTarget)}/yr in ${retireYear} at ${plan.settings.inflationRatePct.toFixed(1)}% inflation`}
                  lockable
                  onChange={(v) => onUpdateSettings({ targetNetIncome: v })}
                />
              );
            })()}

            <div className={`grid grid-cols-1 ${isCouple ? 'sm:grid-cols-2' : ''} gap-5`}>
              <SliderField
                id="retire-a-slider"
                label={`${plan.partners.A.name} retires at`}
                value={plan.partners.A.retirementAge}
                min={50}
                max={75}
                displayValue={`Age ${plan.partners.A.retirementAge}`}
                lockable
                onChange={(v) => onUpdatePartner('A', { retirementAge: v })}
              />
              {isCouple && (
                <SliderField
                  id="retire-b-slider"
                  label={`${plan.partners.B.name} retires at`}
                  value={plan.partners.B.retirementAge}
                  min={50}
                  max={75}
                  displayValue={`Age ${plan.partners.B.retirementAge}`}
                  lockable
                  onChange={(v) => onUpdatePartner('B', { retirementAge: v })}
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#475467]">Withdrawal strategy</span>
                <select
                  value={plan.settings.withdrawalStrategy}
                  onChange={(e) =>
                    onUpdateSettings({ withdrawalStrategy: e.target.value as WithdrawalStrategyId })
                  }
                  className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm font-medium text-[#101828] outline-none focus:border-[#0F5A4B] focus:ring-2 focus:ring-[#0F5A4B]/15 cursor-pointer"
                >
                  {WITHDRAWAL_STRATEGIES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#475467]">
                  {plan.partners.A.name} pension drawdown starts
                </span>
                <select
                  value={plan.partners.A.pensionDrawdownAge}
                  onChange={(e) =>
                    onUpdatePartner('A', { pensionDrawdownAge: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 font-mono text-sm font-medium text-[#101828] outline-none focus:border-[#0F5A4B] focus:ring-2 focus:ring-[#0F5A4B]/15 cursor-pointer"
                >
                  {Array.from({ length: 21 }, (_, idx) => 55 + idx).map((age) => {
                    const curAge = getPartnerCurrentAge(plan.partners.A.birthYear, plan.partners.A.birthMonth);
                    const yr = UK_CONSTANTS.currentYear + Math.max(0, age - curAge);
                    return (
                      <option key={age} value={age}>
                        Age {age} ({yr})
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#667085]">Starting portfolio</div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold text-[#101828] tabular-nums">
            {formatGBP(summary.startingPortfolio, true)}
          </div>
          <div className="mt-1 text-xs text-[#667085] truncate">
            {formatGBP(summary.startingPensionTotal, true)} pension · {formatGBP(summary.startingIsaTotal, true)} ISA
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#667085]">
            Median balance at {plan.settings.horizonAge}
          </div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold text-[#101828] tabular-nums">
            {formatGBP(summary.medianFinalEstateReal * displayFactorEnd, true)}
          </div>
          <div className="mt-1 text-xs text-[#667085]">
            {real ? "Constant today's £" : `With ${plan.settings.inflationRatePct.toFixed(1)}% annual inflation`}
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#667085]">Combined State Pension</div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold text-[#101828] tabular-nums">
            {formatGBP(spA + spB)}
          </div>
          <div className="mt-1 text-xs text-[#667085] truncate">
            {isCouple
              ? `Today's £ · SPA ${formatSpaLabel(spaA.ageYears, spaA.ageMonths)} & ${formatSpaLabel(spaB.ageYears, spaB.ageMonths)}`
              : `Today's £ · starts ${formatMonthYear(spaA.spaMonth, spaA.spaYear)}`}
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4 sm:p-5">
          <div className="text-xs font-medium text-[#667085]">Effective retirement tax</div>
          <div className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold text-[#101828] tabular-nums">
            {formatPct(summary.firstRetirementTaxRatePct)}
          </div>
          <div className="mt-1 text-xs text-[#667085] truncate">
            {formatGBP(
              real
                ? summary.totalTaxPaidReal
                : summary.deterministicRows.reduce((s, r) => s + r.taxPaidTotal * r.inflationFactor, 0),
              true
            )}{' '}
            lifetime tax est.
          </div>
        </div>
      </div>

      {/* Main Interactive Chart Section */}
      <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#101828]">
              {chartTab === 'fan'
                ? 'Projected Portfolio Range'
                : chartTab === 'income'
                ? 'Annual Retirement Income Sources'
                : 'Wealth by Tax Wrapper'}
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              {chartTab === 'fan'
                ? `10th–90th percentile outcomes across ${summary.totalRuns} paths (${real ? "constant today's £" : `future £ incl. ${plan.settings.inflationRatePct.toFixed(1)}% inflation`})`
                : chartTab === 'income'
                ? `Annual income stacked by source rising with ${real ? "0% (shown in today's £)" : `${plan.settings.inflationRatePct.toFixed(1)}% CPI inflation`}`
                : `Pensions, tax-free ISAs, and cash savings (${real ? "constant today's £" : `future £ incl. ${plan.settings.inflationRatePct.toFixed(1)}% inflation`})`}
            </p>
          </div>
          <SegmentedControl
            options={[
              { value: 'fan', label: 'Probability' },
              { value: 'income', label: 'Income Mix' },
              { value: 'wrappers', label: 'Accounts' },
            ]}
            value={chartTab}
            onChange={setChartTab}
          />
        </div>

        {chartTab === 'fan' && (
          <PortfolioFanChart
            fanSeries={summary.fanSeries}
            rows={summary.deterministicRows}
            plan={plan}
            showRealTerms={real}
          />
        )}
        {chartTab === 'income' && (
          <IncomeMixChart
            rows={summary.deterministicRows}
            plan={plan}
            showRealTerms={real}
          />
        )}
        {chartTab === 'wrappers' && (
          <BalanceCompositionChart
            rows={summary.deterministicRows}
            plan={plan}
            showRealTerms={real}
          />
        )}

        {/* Clean Unboxed Legend */}
        <div className="mt-4 pt-3 border-t border-[#F2F4F7] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#475467]">
          {chartTab === 'fan' && (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 bg-[#0F5A4B]" /> Median (50th)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-4 rounded-xs bg-[#0F5A4B]/22" /> 25th–75th range
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-4 rounded-xs bg-[#0F5A4B]/11" /> 10th–90th range
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#DC2626]" /> 10th stress
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#475467]" /> Steady forecast
              </span>
            </>
          )}
          {chartTab === 'income' && (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0D9488]" /> UK State Pension
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0F5A4B]" /> Pension drawdown
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#2563EB]" /> ISA (tax-free)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#D97706]" /> Cash savings
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#101828]" /> Target net income
              </span>
            </>
          )}
          {chartTab === 'wrappers' && (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0F5A4B]" /> Pensions
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#2563EB]" /> ISAs
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#D97706]" /> Cash savings
              </span>
            </>
          )}
        </div>
      </div>

      {/* Bottom 2-Column Split: Milestone Timeline & Historical Stress Record */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-[#101828]">Retirement Milestones</h2>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5A4B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Edit ages</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#F2F4F7] flex-1">
            {milestones.map((m, idx) => (
              <div key={`${m.title}-${idx}`} className="py-3 flex items-baseline justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#101828] truncate">{m.title}</div>
                  <div className="text-xs text-[#667085] mt-0.5">{m.detail}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-sm font-semibold text-[#101828] tabular-nums">{m.year}</div>
                  <div className="text-xs text-[#667085]">{m.ageLabel}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#101828]">Historical Cohort Stress Test</h2>
              <button
                type="button"
                onClick={() => onNavigate('strategies')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5A4B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Compare strategies</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-xs text-[#667085] mt-1">
              Each bar represents starting retirement in a historical market year (1928–2024). Green cycles last to age {plan.settings.horizonAge}.
            </p>

            {/* Clean barcode survival strip */}
            <div className="mt-4 flex items-end gap-[2px] h-14 w-full" aria-label="Historical starting year survival chart">
              {survivalBuckets.map((c) => (
                <div
                  key={c.startYear}
                  title={`${c.startYear}${c.label ? ` (${c.label})` : ''}: ${
                    c.succeeded
                      ? `Succeeded · ${formatGBP(c.finalBalanceReal, true)} left`
                      : `Depleted at age ${c.runOutAge}`
                  }`}
                  className="flex-1 rounded-t-[2px] transition-opacity hover:opacity-75"
                  style={{
                    height: c.succeeded ? '100%' : '58%',
                    backgroundColor: c.succeeded ? '#0F5A4B' : '#DC2626',
                    opacity: c.succeeded ? 0.85 : 0.8,
                  }}
                />
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#667085] tabular-nums">
              <span>1928</span>
              <span>1955</span>
              <span>1980</span>
              <span>2000</span>
              <span>2024</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#F2F4F7]">
            <div>
              <div className="text-xs text-[#667085]">Worst historical start</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#101828] tabular-nums">
                {summary.worstCohort?.startYear ?? '—'}
                {summary.worstCohort?.label ? ` · ${summary.worstCohort.label}` : ''}
              </div>
              <div className="mt-0.5 text-xs text-[#475467]">
                {summary.worstCohort
                  ? summary.worstCohort.succeeded
                    ? `Survived with ${formatGBP(summary.worstCohort.finalBalanceReal, true)}`
                    : `Depleted at age ${summary.worstCohort.runOutAge}`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#667085]">Best historical start</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#101828] tabular-nums">
                {summary.bestCohort?.startYear ?? '—'}
                {summary.bestCohort?.label ? ` · ${summary.bestCohort.label}` : ''}
              </div>
              <div className="mt-0.5 text-xs text-[#475467]">
                {summary.bestCohort
                  ? `Finished with ${formatGBP(summary.bestCohort.finalBalanceReal, true)}`
                  : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
