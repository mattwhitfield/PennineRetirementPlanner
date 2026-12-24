import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { RetirementPlan, SimulationSummary } from '../../types/plan';
import { formatGBP } from '../../lib/ukFinance';
import { SegmentedControl } from '../ui/Controls';
import {
  LedgerCellTrigger,
  buildLedgerCellExplanation,
} from '../ui/LedgerPopover';

interface LedgerViewProps {
  plan: RetirementPlan;
  summary: SimulationSummary;
  onUpdateSettings: (patch: Partial<RetirementPlan['settings']>) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  plan,
  summary,
  onUpdateSettings,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'accumulation' | 'semi-retired' | 'drawdown'>('all');
  const real = plan.settings.showRealTerms;
  const isCouple = plan.settings.planningMode === 'couple';

  const filteredRows = useMemo(() => {
    return summary.deterministicRows.filter((r) =>
      phaseFilter === 'all' ? true : r.phase === phaseFilter
    );
  }, [summary.deterministicRows, phaseFilter]);

  const firstFullDrawdownRow = useMemo(
    () => summary.deterministicRows.find((r) => r.phase === 'drawdown') ?? null,
    [summary.deterministicRows]
  );

  const tenYearsLaterRow = useMemo(() => {
    if (!firstFullDrawdownRow) return null;
    return (
      summary.deterministicRows.find((r) => r.year === firstFullDrawdownRow.year + 10) ??
      summary.deterministicRows[summary.deterministicRows.length - 1] ??
      null
    );
  }, [summary.deterministicRows, firstFullDrawdownRow]);

  const firstSemiRetiredRow = useMemo(
    () => summary.deterministicRows.find((r) => r.phase === 'semi-retired') ?? null,
    [summary.deterministicRows]
  );

  const handleExportCsv = () => {
    const headers = [
      'Year',
      `Age ${plan.partners.A.name}`,
      ...(isCouple ? [`Age ${plan.partners.B.name}`] : []),
      'Phase',
      'Inflation Factor',
      'Contributions Total',
      'State Pension Total',
      'Pension Drawdown',
      'ISA Withdrawal',
      'Cash Withdrawal',
      'UK Income Tax',
      'Target Net (With Inflation)',
      'Net Income (With Inflation)',
      'Target Net (Todays GBP)',
      'Net Income (Todays GBP)',
      'Closing Balance',
    ];
    const lines = [headers.join(',')];
    for (const r of summary.deterministicRows) {
      const f = real ? 1 : r.inflationFactor;
      const row = [
        r.year,
        r.ageA,
        ...(isCouple ? [r.ageB ?? ''] : []),
        r.phase,
        r.inflationFactor.toFixed(4),
        Math.round((r.contributionsPension + r.contributionsIsa + r.contributionsCash) * f),
        Math.round((r.statePensionA + r.statePensionB) * f),
        Math.round((r.drawPensionA + r.drawPensionB) * f),
        Math.round(r.drawIsa * f),
        Math.round(r.drawCash * f),
        Math.round(r.taxPaidTotal * f),
        Math.round(r.targetNetIncome * r.inflationFactor),
        Math.round(r.netIncomeAchieved * r.inflationFactor),
        Math.round(r.targetNetIncome),
        Math.round(r.netIncomeAchieved),
        Math.round(r.endingTotal * f),
      ];
      lines.push(row.join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pennine-retirement-plan-${real ? 'real' : 'with-inflation'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const phaseText = (phase: string) => {
    if (phase === 'accumulation') return 'Working';
    if (phase === 'semi-retired') return `Semi-retired (${plan.settings.preRetirementBridgeIncome}%)`;
    return 'Retired';
  };

  const taxBandMode = plan.settings.taxBandMode ?? 'indexed';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#101828]">
            Year-by-Year Ledger
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            {taxBandMode === 'frozen'
              ? `Applies ${plan.settings.inflationRatePct.toFixed(1)}%/yr inflation to income & State Pension with frozen 2026/27 tax bands (fiscal drag).`
              : `Applies ${plan.settings.inflationRatePct.toFixed(1)}%/yr CPI inflation to income, State Pension, and tax bands.`}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <SegmentedControl
            options={[
              { value: 'indexed', label: 'Indexed bands' },
              { value: 'frozen', label: 'Frozen bands' },
            ]}
            value={taxBandMode}
            onChange={(v) => onUpdateSettings({ taxBandMode: v })}
          />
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
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-[#D0D5DD] bg-white px-3.5 text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Explicit Inflation-Adjusted Income Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <div className="text-xs font-medium text-[#667085]">Target income (today’s £)</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#101828] tabular-nums">
            {formatGBP(plan.settings.targetNetIncome)} / yr
          </div>
          <div className="mt-0.5 text-xs text-[#667085]">
            {formatGBP(Math.round(plan.settings.targetNetIncome / 12))}/mo purchasing power
          </div>
        </div>

        <div className="rounded-xl border border-[#D6EDE8] bg-[#EFF8F6] p-4">
          <div className="text-xs font-medium text-[#0B463A]">
            {firstFullDrawdownRow
              ? `First full drawdown (${firstFullDrawdownRow.year})`
              : 'First full drawdown'}
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#0F5A4B] tabular-nums">
            {firstFullDrawdownRow
              ? `${formatGBP(firstFullDrawdownRow.targetNetIncome * firstFullDrawdownRow.inflationFactor)} / yr`
              : '—'}
          </div>
          <div className="mt-0.5 text-xs text-[#475467]">
            {firstFullDrawdownRow
              ? `×${firstFullDrawdownRow.inflationFactor.toFixed(2)} cumulative inflation`
              : 'Adjust retirement age to project'}
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <div className="text-xs font-medium text-[#667085]">
            {tenYearsLaterRow ? `Inflation-adjusted (${tenYearsLaterRow.year})` : '10 yrs later'}
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#101828] tabular-nums">
            {tenYearsLaterRow
              ? `${formatGBP(tenYearsLaterRow.targetNetIncome * tenYearsLaterRow.inflationFactor)} / yr`
              : '—'}
          </div>
          <div className="mt-0.5 text-xs text-[#667085]">
            {tenYearsLaterRow
              ? `Rising ${plan.settings.inflationRatePct.toFixed(1)}%/yr (×${tenYearsLaterRow.inflationFactor.toFixed(2)})`
              : '—'}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
        <div className="p-4 sm:px-6 border-b border-[#F2F4F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="overflow-x-auto pb-1 sm:pb-0">
            <SegmentedControl
              options={[
                { value: 'all', label: 'All Years' },
                { value: 'accumulation', label: 'Working' },
                { value: 'semi-retired', label: 'Semi-retired' },
                { value: 'drawdown', label: 'Retired' },
              ]}
              value={phaseFilter}
              onChange={setPhaseFilter}
            />
          </div>
          <span className="text-xs text-[#667085] whitespace-nowrap">
            {filteredRows.length} years · Hover or tap any number for its breakdown
          </span>
        </div>

        {firstSemiRetiredRow && phaseFilter !== 'accumulation' && (
          <div className="px-4 sm:px-6 py-2.5 bg-[#F9FAFB] border-b border-[#F2F4F7] text-xs text-[#475467]">
            Note: During semi-retirement (starting {firstSemiRetiredRow.year}, while one partner is still working), target income is set to{' '}
            <span className="font-semibold text-[#101828]">{plan.settings.preRetirementBridgeIncome}%</span> of full retirement ({formatGBP(firstSemiRetiredRow.targetNetIncome * firstSemiRetiredRow.inflationFactor)}/yr with inflation). You can change this under Plan &amp; Ages.
          </div>
        )}

        <div className="overflow-x-auto clean-scroll max-h-[620px]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-[#F9FAFB] text-[#667085] border-b border-[#E4E7EC]">
              <tr>
                <th className="py-3 px-4 font-medium whitespace-nowrap">Year</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Ages</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Phase</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Inflation ×</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Contrib.</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">State Pen.</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Pension Draw</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">ISA + Cash</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">UK Tax</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">
                  {real ? 'Target (w/ infl.)' : 'Target Net'}
                </th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Net Income</th>
                <th className="py-3 px-4 font-medium text-right whitespace-nowrap">End Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              {filteredRows.map((r) => {
                const f = real ? 1 : r.inflationFactor;
                const contrib = (r.contributionsPension + r.contributionsIsa + r.contributionsCash) * f;
                const sp = (r.statePensionA + r.statePensionB) * f;
                const pen = (r.drawPensionA + r.drawPensionB) * f;
                const isaCash = (r.drawIsa + r.drawCash) * f;
                const tax = r.taxPaidTotal * f;
                const net = r.netIncomeAchieved * f;
                const end = r.endingTotal * f;
                const inflatedTarget = r.targetNetIncome * r.inflationFactor;
                const shortfall = r.phase !== 'accumulation' && r.incomeGap < -500;

                return (
                  <tr
                    key={r.year}
                    className={`hover:bg-[#F9FAFB] transition-colors ${shortfall ? 'bg-red-50/40' : ''}`}
                  >
                    <td className="py-2.5 px-4 font-mono font-medium text-[#101828] tabular-nums whitespace-nowrap">
                      {r.year}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#475467] tabular-nums whitespace-nowrap">
                      {isCouple && r.ageB !== null ? `${r.ageA} / ${r.ageB}` : `${r.ageA}`}
                    </td>
                    <td className="py-2.5 px-3 text-[#475467] whitespace-nowrap">
                      {phaseText(r.phase)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#667085] tabular-nums whitespace-nowrap">
                      <LedgerCellTrigger
                        {...buildLedgerCellExplanation('inflation', r, plan, real)}
                      >
                        {r.inflationFactor.toFixed(2)}×
                      </LedgerCellTrigger>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F5A4B]">
                      {contrib > 0 ? (
                        <LedgerCellTrigger
                          {...buildLedgerCellExplanation('contrib', r, plan, real)}
                        >
                          +{formatGBP(contrib)}
                        </LedgerCellTrigger>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0D9488]">
                      {sp > 0 ? (
                        <LedgerCellTrigger
                          {...buildLedgerCellExplanation('statePension', r, plan, real)}
                        >
                          {formatGBP(sp)}
                        </LedgerCellTrigger>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#344054]">
                      {pen > 0 ? (
                        <LedgerCellTrigger
                          {...buildLedgerCellExplanation('pensionDraw', r, plan, real)}
                        >
                          {formatGBP(pen)}
                        </LedgerCellTrigger>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#2563EB]">
                      {isaCash > 0 ? (
                        <LedgerCellTrigger
                          {...buildLedgerCellExplanation('isaCash', r, plan, real)}
                        >
                          {formatGBP(isaCash)}
                        </LedgerCellTrigger>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#DC2626]">
                      {tax > 0 ? (
                        <LedgerCellTrigger
                          {...buildLedgerCellExplanation('tax', r, plan, real)}
                        >
                          -{formatGBP(tax)}
                        </LedgerCellTrigger>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F5A4B] font-medium whitespace-nowrap">
                      {r.phase === 'accumulation' ? (
                        '—'
                      ) : (
                        <LedgerCellTrigger
                          {...buildLedgerCellExplanation('target', r, plan, real)}
                        >
                          <span>{formatGBP(inflatedTarget)}</span>
                          {real && (
                            <span className="block text-[10px] font-normal text-[#667085]">
                              {formatGBP(r.targetNetIncome)} today
                            </span>
                          )}
                        </LedgerCellTrigger>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                        shortfall ? 'text-[#DC2626]' : 'text-[#101828]'
                      }`}
                    >
                      {r.phase === 'accumulation' ? (
                        '—'
                      ) : (
                        <LedgerCellTrigger
                          {...buildLedgerCellExplanation('net', r, plan, real)}
                        >
                          {formatGBP(net)}
                        </LedgerCellTrigger>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-[#101828]">
                      <LedgerCellTrigger
                        {...buildLedgerCellExplanation('endBalance', r, plan, real)}
                      >
                        {formatGBP(end)}
                      </LedgerCellTrigger>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
