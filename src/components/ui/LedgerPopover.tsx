import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { RetirementPlan, YearlyProjectionRow } from '../../types/plan';
import {
  UK_CONSTANTS,
  calculateUKIncomeTaxBreakdown,
  formatGBP,
} from '../../lib/ukFinance';

export type LedgerMetricKey =
  | 'inflation'
  | 'contrib'
  | 'statePension'
  | 'pensionDraw'
  | 'isaCash'
  | 'tax'
  | 'target'
  | 'net'
  | 'endBalance';

interface LedgerCellTriggerProps {
  children: React.ReactNode;
  content: React.ReactNode;
  title: string;
  subtitle?: string;
  className?: string;
}

export const LedgerCellTrigger: React.FC<LedgerCellTriggerProps> = ({
  children,
  content,
  title,
  subtitle,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'top' | 'bottom' }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 140);
  };

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popEl = popoverRef.current;
    const popWidth = popEl ? popEl.offsetWidth : 340;
    const popHeight = popEl ? popEl.offsetHeight : 240;
    const margin = 12;

    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const placement: 'top' | 'bottom' =
      spaceBelow >= popHeight || spaceBelow >= spaceAbove ? 'bottom' : 'top';

    const top =
      placement === 'bottom'
        ? Math.min(window.innerHeight - popHeight - margin, rect.bottom + 6)
        : Math.max(margin, rect.top - popHeight - 6);

    const idealLeft = rect.left + rect.width / 2 - popWidth / 2;
    const left = Math.max(margin, Math.min(window.innerWidth - popWidth - margin, idealLeft));

    setCoords({ top, left, placement });
  };

  useLayoutEffect(() => {
    if (open) {
      updatePosition();
      const raf = window.requestAnimationFrame(updatePosition);
      return () => window.cancelAnimationFrame(raf);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleScroll = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [open]);

  useEffect(() => () => clearCloseTimer(), []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={() => {
          clearCloseTimer();
          setOpen(true);
        }}
        onMouseLeave={scheduleClose}
        onFocus={() => {
          clearCloseTimer();
          setOpen(true);
        }}
        onBlur={scheduleClose}
        onClick={(e) => {
          e.stopPropagation();
          clearCloseTimer();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex flex-col items-end text-right rounded px-1 -mx-1 py-0.5 cursor-pointer decoration-dotted underline underline-offset-4 decoration-[#98A2B3]/70 hover:bg-[#EFF8F6] hover:decoration-[#0F5A4B] focus:outline-none focus:ring-2 focus:ring-[#0F5A4B]/25 transition-colors ${className}`}
      >
        {children}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={title}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 'min(360px, calc(100vw - 24px))',
              maxHeight: 'min(440px, calc(100vh - 24px))',
            }}
            className="z-[100] overflow-y-auto clean-scroll rounded-xl border border-[#D0D5DD] bg-white shadow-xl text-left text-[11px] text-[#344054]"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#F2F4F7] bg-white/95 backdrop-blur-sm px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#101828]">{title}</div>
                {subtitle && <div className="text-[11px] text-[#667085] mt-0.5">{subtitle}</div>}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close breakdown"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#667085] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="px-3.5 py-3 space-y-3">{content}</div>
          </div>,
          document.body
        )}
    </>
  );
};

function fmtSigned(val: number): string {
  if (Math.abs(val) < 0.5) return '£0';
  return val > 0 ? `+${formatGBP(val)}` : formatGBP(val);
}

function fmtRange(from: number, to: number | null): string {
  if (to === null) return `Over ${formatGBP(from)}`;
  if (to <= 0) return '£0';
  return `${formatGBP(from)}–${formatGBP(to)}`;
}

export function buildLedgerCellExplanation(
  metric: LedgerMetricKey,
  row: YearlyProjectionRow,
  plan: RetirementPlan,
  real: boolean
): { title: string; subtitle: string; content: React.ReactNode } {
  const f = real ? 1 : row.inflationFactor;
  const isCouple = plan.settings.planningMode === 'couple';
  const nameA = plan.partners.A.name || 'Partner A';
  const nameB = plan.partners.B.name || 'Partner B';
  const basisLabel = real ? "Today's £" : `With inflation (${row.inflationFactor.toFixed(2)}×)`;

  const subtitle = `${row.year} · ${isCouple && row.ageB !== null ? `Ages ${row.ageA} / ${row.ageB}` : `Age ${row.ageA}`} · ${basisLabel}`;

  if (metric === 'inflation') {
    const yearsFromNow = Math.max(0, row.year - UK_CONSTANTS.currentYear);
    return {
      title: 'Cumulative Inflation Multiplier',
      subtitle,
      content: (
        <div className="space-y-2.5">
          <p className="leading-relaxed text-[#475467]">
            Converts constant 2026 purchasing power into future £ after{' '}
            <span className="font-mono font-medium text-[#101828]">{yearsFromNow}</span> year
            {yearsFromNow === 1 ? '' : 's'} of CPI inflation.
          </p>
          <div className="rounded-lg bg-[#F9FAFB] border border-[#F2F4F7] p-2.5 space-y-1.5 font-mono tabular-nums">
            <div className="flex justify-between gap-2">
              <span className="text-[#667085]">Annual CPI rate</span>
              <span className="text-[#101828] font-medium">{row.inflationRatePct.toFixed(1)}%</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#667085]">Multiplier</span>
              <span className="text-[#101828] font-medium">{row.inflationFactor.toFixed(4)}×</span>
            </div>
            <div className="flex justify-between gap-2 pt-1.5 border-t border-[#E4E7EC]">
              <span className="text-[#667085]">£100 today costs</span>
              <span className="text-[#0F5A4B] font-semibold">
                {formatGBP(100 * row.inflationFactor)}
              </span>
            </div>
          </div>
        </div>
      ),
    };
  }

  if (metric === 'contrib') {
    const d = row.contributionsDetail;
    const penA = d.pensionA * f;
    const isaA = d.isaA * f;
    const cashA = d.cashA * f;
    const penB = d.pensionB * f;
    const isaB = d.isaB * f;
    const cashB = d.cashB * f;
    const total = penA + isaA + cashA + penB + cashB;

    return {
      title: 'Contributions Breakdown',
      subtitle,
      content: (
        <div className="space-y-2.5">
          <table className="w-full font-mono tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] text-[10px] font-sans text-[#667085]">
                <th className="py-1 text-left font-medium">Account</th>
                <th className="py-1 text-right font-medium">{nameA}</th>
                {isCouple && <th className="py-1 text-right font-medium">{nameB}</th>}
                <th className="py-1 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              <tr>
                <td className="py-1.5 font-sans text-[#344054]">Pension (gross)</td>
                <td className="py-1.5 text-right">{penA > 0 ? formatGBP(penA) : '—'}</td>
                {isCouple && (
                  <td className="py-1.5 text-right">{penB > 0 ? formatGBP(penB) : '—'}</td>
                )}
                <td className="py-1.5 text-right font-medium text-[#101828]">
                  {penA + penB > 0 ? formatGBP(penA + penB) : '—'}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-sans text-[#344054]">ISA</td>
                <td className="py-1.5 text-right">{isaA > 0 ? formatGBP(isaA) : '—'}</td>
                {isCouple && (
                  <td className="py-1.5 text-right">{isaB > 0 ? formatGBP(isaB) : '—'}</td>
                )}
                <td className="py-1.5 text-right font-medium text-[#101828]">
                  {isaA + isaB > 0 ? formatGBP(isaA + isaB) : '—'}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 font-sans text-[#344054]">Cash savings</td>
                <td className="py-1.5 text-right">{cashA > 0 ? formatGBP(cashA) : '—'}</td>
                {isCouple && (
                  <td className="py-1.5 text-right">{cashB > 0 ? formatGBP(cashB) : '—'}</td>
                )}
                <td className="py-1.5 text-right font-medium text-[#101828]">
                  {cashA + cashB > 0 ? formatGBP(cashA + cashB) : '—'}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t border-[#D0D5DD] font-semibold text-[#0F5A4B]">
                <td className="pt-2 font-sans">Total added</td>
                <td className="pt-2 text-right">{formatGBP(penA + isaA + cashA)}</td>
                {isCouple && (
                  <td className="pt-2 text-right">{formatGBP(penB + isaB + cashB)}</td>
                )}
                <td className="pt-2 text-right">+{formatGBP(total)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="text-[10px] leading-relaxed text-[#667085]">
            Annual contributions stay fixed in nominal £ each working year (respecting £60k pension &amp; £20k ISA allowances) and stop at each partner’s retirement age.
          </p>
        </div>
      ),
    };
  }

  if (metric === 'statePension') {
    const spA = row.statePensionA * f;
    const spB = row.statePensionB * f;
    return {
      title: 'UK State Pension Income',
      subtitle,
      content: (
        <div className="space-y-2.5">
          <div className="space-y-1.5 font-mono tabular-nums">
            <div className="flex justify-between gap-2">
              <span className="font-sans text-[#475467]">
                {nameA} ({plan.partners.A.qualifyingNiYears}/35 NI yrs)
              </span>
              <span className="text-[#101828]">{spA > 0 ? formatGBP(spA) : '—'}</span>
            </div>
            {isCouple && (
              <div className="flex justify-between gap-2">
                <span className="font-sans text-[#475467]">
                  {nameB} ({plan.partners.B.qualifyingNiYears}/35 NI yrs)
                </span>
                <span className="text-[#101828]">{spB > 0 ? formatGBP(spB) : '—'}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-1.5 border-t border-[#E4E7EC] font-semibold text-[#0F5A4B]">
              <span className="font-sans">Total gross State Pension</span>
              <span>{formatGBP(spA + spB)}</span>
            </div>
          </div>
          <p className="text-[10px] leading-relaxed text-[#667085]">
            State Pension is 100% taxable income and counts toward each partner’s Personal Allowance first. It grows with inflation plus {plan.settings.statePensionRealGrowthPct.toFixed(1)}%/yr real growth.
          </p>
        </div>
      ),
    };
  }

  if (metric === 'pensionDraw') {
    const pA = row.drawPensionA * f;
    const pB = row.drawPensionB * f;
    const tfA = row.taxFreeDrawnA * f;
    const tfB = row.taxFreeDrawnB * f;
    const txA = row.taxablePenDrawnA * f;
    const txB = row.taxablePenDrawnB * f;
    const lump = row.lumpSumTaken * f;

    return {
      title: 'Pension Drawdown Breakdown',
      subtitle,
      content: (
        <div className="space-y-2.5">
          <table className="w-full font-mono tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] text-[10px] font-sans text-[#667085]">
                <th className="py-1 text-left font-medium">Partner</th>
                <th className="py-1 text-right font-medium">Tax-free</th>
                <th className="py-1 text-right font-medium">Taxable</th>
                <th className="py-1 text-right font-medium">Gross</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              <tr>
                <td className="py-1.5 font-sans text-[#344054]">{nameA}</td>
                <td className="py-1.5 text-right text-[#0F5A4B]">{tfA > 0 ? formatGBP(tfA) : '—'}</td>
                <td className="py-1.5 text-right">{txA > 0 ? formatGBP(txA) : '—'}</td>
                <td className="py-1.5 text-right font-medium text-[#101828]">{pA > 0 ? formatGBP(pA) : '—'}</td>
              </tr>
              {isCouple && (
                <tr>
                  <td className="py-1.5 font-sans text-[#344054]">{nameB}</td>
                  <td className="py-1.5 text-right text-[#0F5A4B]">{tfB > 0 ? formatGBP(tfB) : '—'}</td>
                  <td className="py-1.5 text-right">{txB > 0 ? formatGBP(txB) : '—'}</td>
                  <td className="py-1.5 text-right font-medium text-[#101828]">{pB > 0 ? formatGBP(pB) : '—'}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#D0D5DD] font-semibold text-[#101828]">
                <td className="pt-2 font-sans">Total</td>
                <td className="pt-2 text-right text-[#0F5A4B]">{formatGBP(tfA + tfB)}</td>
                <td className="pt-2 text-right">{formatGBP(txA + txB)}</td>
                <td className="pt-2 text-right">{formatGBP(pA + pB)}</td>
              </tr>
            </tfoot>
          </table>
          {lump > 0 && (
            <div className="rounded-lg bg-[#EFF8F6] border border-[#D6EDE8] px-2.5 py-1.5 text-[10px] text-[#0B463A]">
              Upfront 25% tax-free lump sum transferred to Cash this year:{' '}
              <span className="font-mono font-semibold">{formatGBP(lump)}</span>
            </div>
          )}
          <p className="text-[10px] leading-relaxed text-[#667085]">
            {plan.settings.lumpSumMode === 'ufpls'
              ? 'UFPLS takes 25% of each withdrawal tax-free (up to the £268,275 lifetime Lump Sum Allowance) and 75% as taxable income.'
              : 'Upfront mode moves your 25% tax-free cash into Cash at drawdown start, so ongoing pension withdrawals are 100% taxable.'}
          </p>
        </div>
      ),
    };
  }

  if (metric === 'isaCash') {
    const isa = row.drawIsa * f;
    const cash = row.drawCash * f;
    return {
      title: 'Tax-Free ISA & Cash Withdrawals',
      subtitle,
      content: (
        <div className="space-y-1.5 font-mono tabular-nums">
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#475467]">ISA withdrawal (0% tax)</span>
            <span className="text-[#2563EB]">{isa > 0 ? formatGBP(isa) : '—'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#475467]">Cash savings withdrawal (0% tax)</span>
            <span className="text-[#D97706]">{cash > 0 ? formatGBP(cash) : '—'}</span>
          </div>
          <div className="flex justify-between gap-2 pt-1.5 border-t border-[#E4E7EC] font-semibold text-[#101828]">
            <span className="font-sans">Total tax-free drawn</span>
            <span>{formatGBP(isa + cash)}</span>
          </div>
        </div>
      ),
    };
  }

  if (metric === 'tax') {
    // Exact band scaling factor to match both display basis (real vs nominal) AND taxBandMode (indexed vs frozen)
    const displayBandFactor = real
      ? 1 / row.taxBandScale
      : row.inflationFactor / row.taxBandScale;
    const regionLabel =
      plan.settings.taxRegion === 'scotland' ? 'Scotland' : 'England, Wales & NI';
    const bandModeLabel =
      row.taxBandMode === 'frozen'
        ? 'Frozen 2026/27 bands (fiscal drag)'
        : 'Indexed with CPI inflation';

    const renderPartnerTax = (
      label: string,
      grossTaxableReal: number,
      spReal: number,
      penTaxableReal: number
    ) => {
      const scaledInput = grossTaxableReal * row.taxBandScale;
      const breakdown = calculateUKIncomeTaxBreakdown(scaledInput, plan.settings.taxRegion);
      const activeBands = breakdown.bands.filter((b) => b.taxableAmount > 0.01 || b.ratePct === 0);
      const scaleToDisplay = displayBandFactor;
      const spDisp = spReal * f;
      const penDisp = penTaxableReal * f;

      return (
        <div key={label} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#101828]">{label}</span>
            <span className="font-mono text-[10px] text-[#667085] tabular-nums">
              Taxable: {formatGBP(grossTaxableReal * f)}
            </span>
          </div>
          {(spDisp > 0 || penDisp > 0) && (
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#667085]">
              <span>State Pen: {formatGBP(spDisp)}</span>
              <span>Taxable Pen: {formatGBP(penDisp)}</span>
            </div>
          )}
          <table className="w-full font-mono tabular-nums border-collapse text-[10px]">
            <thead>
              <tr className="border-b border-[#E4E7EC] font-sans text-[#667085]">
                <th className="py-1 text-left font-medium">Band</th>
                <th className="py-1 text-left font-medium">Threshold</th>
                <th className="py-1 text-right font-medium">Income</th>
                <th className="py-1 text-right font-medium">Tax</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              {activeBands.map((b) => {
                const fromDisp = b.from * scaleToDisplay;
                const toDisp = b.to !== null ? b.to * scaleToDisplay : null;
                const incDisp = b.taxableAmount * scaleToDisplay;
                const taxDisp = b.tax * scaleToDisplay;
                return (
                  <tr key={b.name}>
                    <td className="py-1 font-sans text-[#344054] whitespace-nowrap pr-2">
                      {b.name} ({b.ratePct}%)
                    </td>
                    <td className="py-1 text-[#667085] whitespace-nowrap pr-2">
                      {fmtRange(fromDisp, toDisp)}
                    </td>
                    <td className="py-1 text-right whitespace-nowrap">
                      {incDisp > 0 ? formatGBP(incDisp) : '—'}
                    </td>
                    <td className="py-1 text-right whitespace-nowrap text-[#DC2626]">
                      {taxDisp > 0 ? formatGBP(taxDisp) : '£0'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#E4E7EC] font-semibold text-[#101828]">
                <td colSpan={3} className="pt-1 font-sans">
                  {label} tax
                </td>
                <td className="pt-1 text-right text-[#DC2626]">
                  {formatGBP(breakdown.totalTax * scaleToDisplay)}
                </td>
              </tr>
            </tfoot>
          </table>
          {breakdown.paTaperReduction > 0 && (
            <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
              Personal Allowance tapered by {formatGBP(breakdown.paTaperReduction * scaleToDisplay)} (income over £100k threshold).
            </div>
          )}
        </div>
      );
    };

    return {
      title: `UK Income Tax (${regionLabel})`,
      subtitle,
      content: (
        <div className="space-y-3">
          <div className="rounded-lg bg-[#F9FAFB] border border-[#F2F4F7] px-2.5 py-1.5 text-[10px] text-[#475467]">
            <span className="font-semibold text-[#101828]">Bands:</span> {bandModeLabel}
          </div>

          {renderPartnerTax(nameA, row.grossTaxableIncomeA, row.statePensionA, row.taxablePenDrawnA)}

          {isCouple && (
            <div className="pt-2.5 border-t border-[#E4E7EC]">
              {renderPartnerTax(nameB, row.grossTaxableIncomeB, row.statePensionB, row.taxablePenDrawnB)}
            </div>
          )}

          <div className="flex justify-between gap-2 pt-2 border-t border-[#D0D5DD] font-mono text-xs font-semibold tabular-nums">
            <span className="font-sans text-[#101828]">Total household UK Tax</span>
            <span className="text-[#DC2626]">-{formatGBP(row.taxPaidTotal * f)}</span>
          </div>
        </div>
      ),
    };
  }

  if (metric === 'target') {
    const baseToday = plan.settings.targetNetIncome;
    const rowTargetToday = row.targetNetIncome;
    const rowTargetInflated = row.targetNetIncome * row.inflationFactor;
    const adjustedNote =
      row.phase === 'semi-retired'
        ? `Semi-retired bridge (${plan.settings.preRetirementBridgeIncome}% of full target while one partner works)`
        : row.ageA >= plan.settings.spendingStepDownAge &&
          plan.settings.spendingStepDownPct < 100
        ? `Late-life spending step (${plan.settings.spendingStepDownPct}% from age ${plan.settings.spendingStepDownAge}+)`
        : plan.settings.withdrawalStrategy === 'fixed-4pct'
        ? `Fixed ${plan.settings.fixedWithdrawalRatePct.toFixed(2)}% withdrawal rate rule + State Pension`
        : plan.settings.withdrawalStrategy === 'guardrails'
        ? 'Adjusted dynamically by Guyton-Klinger guardrails'
        : 'Full retirement net spending goal';

    return {
      title: 'Target Net Income',
      subtitle,
      content: (
        <div className="space-y-2.5">
          <div className="space-y-1.5 font-mono tabular-nums">
            <div className="flex justify-between gap-2">
              <span className="font-sans text-[#475467]">Full goal (today’s £)</span>
              <span className="text-[#101828]">{formatGBP(baseToday)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-sans text-[#475467]">This year (today’s £)</span>
              <span className="text-[#101828]">{formatGBP(rowTargetToday)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-sans text-[#475467]">Cumulative inflation</span>
              <span className="text-[#667085]">×{row.inflationFactor.toFixed(4)}</span>
            </div>
            <div className="flex justify-between gap-2 pt-1.5 border-t border-[#E4E7EC] font-semibold text-[#0F5A4B]">
              <span className="font-sans">Inflation-adjusted target</span>
              <span>{formatGBP(rowTargetInflated)}</span>
            </div>
          </div>
          <p className="text-[10px] leading-relaxed text-[#667085]">{adjustedNote}.</p>
        </div>
      ),
    };
  }

  if (metric === 'net') {
    const sp = (row.statePensionA + row.statePensionB) * f;
    const pen = (row.drawPensionA + row.drawPensionB) * f;
    const isa = row.drawIsa * f;
    const cash = row.drawCash * f;
    const tax = row.taxPaidTotal * f;
    const net = row.netIncomeAchieved * f;
    const target = row.targetNetIncome * f;
    const gap = net - target;

    return {
      title: 'Net Spendable Income',
      subtitle,
      content: (
        <div className="space-y-1.5 font-mono tabular-nums">
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#475467]">State Pension (gross)</span>
            <span>{formatGBP(sp)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#475467]">Pension drawdown (gross)</span>
            <span>{formatGBP(pen)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#475467]">ISA + Cash (tax-free)</span>
            <span>{formatGBP(isa + cash)}</span>
          </div>
          <div className="flex justify-between gap-2 text-[#DC2626]">
            <span className="font-sans">Less UK Income Tax</span>
            <span>-{formatGBP(tax)}</span>
          </div>
          <div className="flex justify-between gap-2 pt-1.5 border-t border-[#D0D5DD] font-semibold text-[#101828]">
            <span className="font-sans">Net achieved</span>
            <span>{formatGBP(net)}</span>
          </div>
          <div className="flex justify-between gap-2 text-[10px] text-[#667085]">
            <span className="font-sans">vs target ({formatGBP(target)})</span>
            <span className={gap < -100 ? 'text-[#DC2626] font-medium' : 'text-[#0F5A4B] font-medium'}>
              {Math.abs(gap) < 50 ? 'On target' : fmtSigned(gap)}
            </span>
          </div>
        </div>
      ),
    };
  }

  // metric === 'endBalance'
  const startTotal = row.startingTotal * f;
  const growth = row.investmentGrowth * f;
  const contrib =
    (row.contributionsPension + row.contributionsIsa + row.contributionsCash) * f;
  const withdraw = (row.drawPensionA + row.drawPensionB + row.drawIsa + row.drawCash) * f;
  const endTotal = row.endingTotal * f;

  const endPenA = row.endingPensionA * f;
  const endPenB = row.endingPensionB * f;
  const endIsa = row.endingIsa * f;
  const endCash = row.endingCash * f;

  return {
    title: 'End Balance & Growth',
    subtitle,
    content: (
      <div className="space-y-3">
        <div className="space-y-1.5 font-mono tabular-nums">
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#475467]">Starting balance</span>
            <span className="text-[#101828]">{formatGBP(startTotal)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#475467]">
              Market growth (real {row.investReturnRealPct.toFixed(1)}% / cash{' '}
              {row.cashReturnRealPct.toFixed(1)}%)
            </span>
            <span className={growth >= 0 ? 'text-[#0F5A4B]' : 'text-[#DC2626]'}>
              {fmtSigned(growth)}
            </span>
          </div>
          {contrib > 0 && (
            <div className="flex justify-between gap-2">
              <span className="font-sans text-[#475467]">Contributions added</span>
              <span className="text-[#0F5A4B]">+{formatGBP(contrib)}</span>
            </div>
          )}
          {withdraw > 0 && (
            <div className="flex justify-between gap-2">
              <span className="font-sans text-[#475467]">Withdrawals taken</span>
              <span className="text-[#DC2626]">-{formatGBP(withdraw)}</span>
            </div>
          )}
          <div className="flex justify-between gap-2 pt-1.5 border-t border-[#D0D5DD] font-semibold text-[#101828]">
            <span className="font-sans">Closing balance</span>
            <span>{formatGBP(endTotal)}</span>
          </div>
        </div>

        <div className="rounded-lg bg-[#F9FAFB] border border-[#F2F4F7] p-2.5 space-y-1 font-mono tabular-nums">
          <div className="text-[10px] font-sans font-semibold text-[#475467] mb-1">
            Closing balance by account
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#667085]">{nameA} pension</span>
            <span>{formatGBP(endPenA)}</span>
          </div>
          {isCouple && (
            <div className="flex justify-between gap-2">
              <span className="font-sans text-[#667085]">{nameB} pension</span>
              <span>{formatGBP(endPenB)}</span>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#667085]">ISAs</span>
            <span>{formatGBP(endIsa)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-sans text-[#667085]">Cash savings</span>
            <span>{formatGBP(endCash)}</span>
          </div>
          <div className="flex justify-between gap-2 pt-1 border-t border-[#E4E7EC] font-semibold text-[#101828]">
            <span className="font-sans">Total</span>
            <span>{formatGBP(endPenA + endPenB + endIsa + endCash)}</span>
          </div>
        </div>
      </div>
    ),
  };
}
