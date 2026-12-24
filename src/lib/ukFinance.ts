import { PartnerProfile, TaxRegion } from '../types/plan';

export const UK_CONSTANTS = {
  currentYear: 2026,
  fullNewStatePension2026: 12547, // 2026/27 estimated full new State Pension
  personalAllowance: 12570,
  personalAllowanceTaperStart: 100000,
  lumpSumAllowance: 268275, // Tax-free pension cash lifetime cap (PCLS)
  isaAnnualAllowance: 20000,
  pensionAnnualAllowance: 60000,
  basicRateLimitEWNI: 50270,
  higherRateLimitEWNI: 125140,
  statePensionDeferralBoostPerYear: 0.058, // ~5.8% extra per deferred year
};

/**
 * Computes official UK State Pension Age based on birth year & month.
 * Reflects DWP timetable:
 * - Born before Dec 1953: 65 (simplified baseline)
 * - Born Apr 1960 - Mar 1961: phased 66 to 67
 * - Born Mar 1961 - Apr 1977: 67
 * - Born after Apr 1977: legislated 67, optionally 68 if user models proposed rise
 */
export function calculateUKStatePensionAge(
  birthYear: number,
  birthMonth: number,
  assumeProposedSpa68: boolean
): { ageYears: number; ageMonths: number; decimalAge: number; spaYear: number; spaMonth: number; ruleNote: string } {
  let ageYears = 67;
  let ageMonths = 0;
  let ruleNote = 'Legislated UK State Pension Age (67)';

  const ym = birthYear * 12 + (birthMonth - 1);
  const dec1953 = 1953 * 12 + 11;
  const oct1954 = 1954 * 12 + 9;
  const apr1960 = 1960 * 12 + 3;
  const mar1961 = 1961 * 12 + 2;
  const apr1977 = 1977 * 12 + 3;
  const apr1978 = 1978 * 12 + 3;

  if (ym <= dec1953) {
    ageYears = 65;
    ruleNote = 'Legacy State Pension Age (65)';
  } else if (ym < oct1954) {
    ageYears = 65;
    ageMonths = 6;
    ruleNote = 'Phased transition to 66';
  } else if (ym < apr1960) {
    ageYears = 66;
    ruleNote = 'Legislated UK State Pension Age (66)';
  } else if (ym < mar1961) {
    // Phased 1 month per month from Apr 1960 (66y1m) to Mar 1961 (67y0m)
    const offset = ym - apr1960 + 1;
    ageYears = 66 + Math.floor(offset / 12);
    ageMonths = offset % 12;
    ruleNote = 'Phased transition between 66 and 67';
  } else if (ym < apr1977) {
    ageYears = 67;
    ruleNote = 'Legislated UK State Pension Age (67)';
  } else if (assumeProposedSpa68) {
    if (ym < apr1978) {
      const offset = ym - apr1977 + 1;
      ageYears = 67 + Math.floor(offset / 12);
      ageMonths = offset % 12;
      ruleNote = 'Modelled proposed rise (67 to 68)';
    } else {
      ageYears = 68;
      ruleNote = 'Modelled proposed rise to 68';
    }
  } else {
    ageYears = 67;
    ruleNote = 'Currently legislated 67 (review pending)';
  }

  const totalBirthMonths = birthYear * 12 + (birthMonth - 1);
  const spaTotalMonths = totalBirthMonths + ageYears * 12 + ageMonths;
  const spaYear = Math.floor(spaTotalMonths / 12);
  const spaMonth = (spaTotalMonths % 12) + 1;
  const decimalAge = ageYears + ageMonths / 12;

  return { ageYears, ageMonths, decimalAge, spaYear, spaMonth, ruleNote };
}

/**
 * UK Normal Minimum Pension Age (NMPA) for private/workplace pensions.
 * Currently 55, rising to 57 on 6 April 2028.
 */
export function calculateNMPA(birthYear: number, birthMonth: number): number {
  const turns55Year = birthYear + 55;
  if (turns55Year < 2028) return 55;
  if (turns55Year === 2028 && birthMonth < 4) return 55;
  return 57;
}

export function getPartnerCurrentAge(birthYear: number, birthMonth: number, refYear = UK_CONSTANTS.currentYear): number {
  // Approximate fractional age at mid-tax-year
  const age = refYear - birthYear - (birthMonth > 7 ? 1 : 0);
  return Math.max(18, age);
}

/**
 * Calculates annual State Pension entitlement in today's real £ before deferral.
 * Under new UK rules, 10 qualifying NI years minimum, 35 years for full amount.
 */
export function calculateAnnualStatePension(
  partner: PartnerProfile,
  fullStatePensionAnnual: number
): number {
  if (partner.useCustomStatePension) {
    return Math.max(0, partner.customStatePensionAnnual);
  }
  if (partner.qualifyingNiYears < 10) return 0;
  const cappedYears = Math.min(35, Math.max(0, partner.qualifyingNiYears));
  const base = fullStatePensionAnnual * (cappedYears / 35);
  const deferBoost = 1 + Math.max(0, partner.statePensionDeferYears) * UK_CONSTANTS.statePensionDeferralBoostPerYear;
  return base * deferBoost;
}

export interface TaxBandBreakdownItem {
  name: string;
  ratePct: number;
  from: number;
  to: number | null; // null = no upper limit
  taxableAmount: number;
  tax: number;
}

export interface TaxBreakdownResult {
  personalAllowance: number;
  paTaperReduction: number;
  taxableIncome: number;
  totalTax: number;
  bands: TaxBandBreakdownItem[];
}

/**
 * Computes full UK Income Tax breakdown by band for display & exact calculation parity.
 * Matches 2026/27 EWNI and Scottish tax bands (including PA taper over £100k).
 */
export function calculateUKIncomeTaxBreakdown(
  taxableIncome: number,
  region: TaxRegion
): TaxBreakdownResult {
  const safeIncome = Math.max(0, taxableIncome);

  let pa = UK_CONSTANTS.personalAllowance;
  let paTaperReduction = 0;
  if (safeIncome > UK_CONSTANTS.personalAllowanceTaperStart) {
    paTaperReduction = Math.min(
      pa,
      Math.floor((safeIncome - UK_CONSTANTS.personalAllowanceTaperStart) / 2)
    );
    pa = Math.max(0, pa - paTaperReduction);
  }

  const bands: TaxBandBreakdownItem[] = [];
  const paUsed = Math.min(safeIncome, pa);
  bands.push({
    name: 'Personal Allowance',
    ratePct: 0,
    from: 0,
    to: pa,
    taxableAmount: paUsed,
    tax: 0,
  });

  const afterPa = Math.max(0, safeIncome - pa);
  let cursor = pa;
  let remaining = afterPa;
  let totalTax = 0;

  const rawBands =
    region === 'scotland'
      ? [
          { name: 'Starter Rate', width: 2827, rate: 0.19 },
          { name: 'Basic Rate', width: 12094, rate: 0.2 },
          { name: 'Intermediate Rate', width: 16171, rate: 0.21 },
          { name: 'Higher Rate', width: 31338, rate: 0.42 },
          { name: 'Advanced Rate', width: 50140, rate: 0.45 },
          { name: 'Top Rate', width: Infinity, rate: 0.48 },
        ]
      : (() => {
          const basicBandWidth = UK_CONSTANTS.basicRateLimitEWNI - UK_CONSTANTS.personalAllowance; // 37,700
          const higherBandWidth = Math.max(0, UK_CONSTANTS.higherRateLimitEWNI - pa - basicBandWidth);
          return [
            { name: 'Basic Rate', width: basicBandWidth, rate: 0.2 },
            { name: 'Higher Rate', width: higherBandWidth, rate: 0.4 },
            { name: 'Additional Rate', width: Infinity, rate: 0.45 },
          ];
        })();

  for (const band of rawBands) {
    const taxableAmount = remaining > 0 ? Math.min(remaining, band.width) : 0;
    const tax = taxableAmount * band.rate;
    const to = Number.isFinite(band.width) ? cursor + band.width : null;
    bands.push({
      name: band.name,
      ratePct: Math.round(band.rate * 100),
      from: cursor,
      to,
      taxableAmount,
      tax,
    });
    if (Number.isFinite(band.width)) {
      cursor += band.width;
    }
    remaining = Math.max(0, remaining - taxableAmount);
    totalTax += tax;
  }

  return {
    personalAllowance: pa,
    paTaperReduction,
    taxableIncome: safeIncome,
    totalTax,
    bands,
  };
}

/**
 * UK Income Tax calculation in real terms (indexed bands matching 2026/27 structure).
 */
export function calculateUKIncomeTax(taxableIncome: number, region: TaxRegion): number {
  if (taxableIncome <= 0) return 0;
  return calculateUKIncomeTaxBreakdown(taxableIncome, region).totalTax;
}

/**
 * Computes UK Income Tax in real terms for a given band scale.
 * - Indexed with CPI: taxBandScale = 1
 * - Frozen in nominal £ (fiscal drag): taxBandScale = cumulative inflationFactor
 */
export function calculateUKIncomeTaxScaled(
  taxableIncomeReal: number,
  region: TaxRegion,
  taxBandScale = 1
): number {
  if (taxableIncomeReal <= 0) return 0;
  const scale = taxBandScale > 0 ? taxBandScale : 1;
  return calculateUKIncomeTax(taxableIncomeReal * scale, region) / scale;
}

/**
 * Computes net marginal amount gained by drawing an extra gross pension sum,
 * accounting for UK tax bands and optional UFPLS 25% tax-free element.
 */
export function marginalTaxOnExtraIncome(
  existingTaxable: number,
  extraTaxable: number,
  region: TaxRegion,
  taxBandScale = 1
): number {
  return (
    calculateUKIncomeTaxScaled(existingTaxable + extraTaxable, region, taxBandScale) -
    calculateUKIncomeTaxScaled(existingTaxable, region, taxBandScale)
  );
}

/**
 * Given existing taxable income and a desired EXTRA net income from taxable pension,
 * solves the exact gross pension withdrawal required (accounting for tax-free 25% UFPLS
 * slice if available under the £268,275 Lump Sum Allowance).
 */
export function solveGrossPensionWithdrawalForNet(
  desiredExtraNet: number,
  existingTaxable: number,
  region: TaxRegion,
  ufplsEligible: boolean,
  lsaRemaining: number,
  maxAvailableGross: number,
  taxBandScale = 1
): { gross: number; taxFree: number; taxable: number; extraTax: number; netDelivered: number } {
  if (desiredExtraNet <= 0 || maxAvailableGross <= 0) {
    return { gross: 0, taxFree: 0, taxable: 0, extraTax: 0, netDelivered: 0 };
  }

  const evalGross = (g: number) => {
    const taxFree = ufplsEligible ? Math.min(g * 0.25, lsaRemaining) : 0;
    const taxable = g - taxFree;
    const extraTax = marginalTaxOnExtraIncome(existingTaxable, taxable, region, taxBandScale);
    return { gross: g, taxFree, taxable, extraTax, netDelivered: g - extraTax };
  };

  const maxEval = evalGross(maxAvailableGross);
  if (maxEval.netDelivered <= desiredExtraNet) {
    return maxEval;
  }

  let lo = 0;
  let hi = maxAvailableGross;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) * 0.5;
    const r = evalGross(mid);
    if (r.netDelivered < desiredExtraNet) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return evalGross(hi);
}

export function formatGBP(value: number, compact = false): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (compact) {
    if (abs >= 1_000_000) {
      return `${sign}£${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}m`;
    }
    if (abs >= 1_000) {
      return `${sign}£${Math.round(abs / 1_000).toLocaleString('en-GB')}k`;
    }
  }
  return `${sign}£${Math.round(abs).toLocaleString('en-GB')}`;
}

export function formatPct(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function inflateAmount(
  todaysAmount: number,
  annualInflationPct: number,
  yearsFromNow: number
): number {
  const yrs = Math.max(0, yearsFromNow);
  return todaysAmount * Math.pow(1 + annualInflationPct / 100, yrs);
}

export function formatSpaLabel(ageYears: number, ageMonths: number): string {
  return ageMonths > 0 ? `${ageYears}y ${ageMonths}m` : `${ageYears}`;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonthYear(month: number, year: number): string {
  return `${MONTH_NAMES[Math.max(0, Math.min(11, month - 1))]} ${year}`;
}

export const WITHDRAWAL_STRATEGIES = [
  {
    id: 'tax-efficient' as const,
    name: 'Tax-Efficient Waterfall',
    shortName: 'Tax-Efficient',
    description: 'Fills each partner’s £12,570 Personal Allowance from pension first, tops up with ISA/cash, then draws remaining pension split evenly across basic-rate bands.',
  },
  {
    id: 'cash-isa-pension' as const,
    name: 'Cash → ISA → Pension',
    shortName: 'Cash & ISA First',
    description: 'Spends cash and tax-free ISAs first to preserve pension pots for later years or inheritance planning, then draws pensions once ISAs are depleted.',
  },
  {
    id: 'pension-first' as const,
    name: 'Pension First',
    shortName: 'Pension First',
    description: 'Draws taxable pension pots before ISAs and cash, maximising tax-free compounding inside ISAs while smoothing early retirement tax bands.',
  },
  {
    id: 'proportional' as const,
    name: 'Proportional Blend',
    shortName: 'Proportional',
    description: 'Draws across pension, ISA, and cash pots in proportion to their current share of accessible wealth each year.',
  },
  {
    id: 'fixed-4pct' as const,
    name: 'Fixed Real Rate (e.g. 4% Rule)',
    shortName: 'Fixed Rate',
    description: 'Sets annual spending from a fixed percentage of your portfolio at retirement plus State Pension, adjusted for inflation every year regardless of markets.',
  },
  {
    id: 'guardrails' as const,
    name: 'Dynamic Guardrails (Guyton-Klinger)',
    shortName: 'Guardrails',
    description: 'Trims withdrawals by 10% if market drops push your withdrawal rate 20% above baseline, and allows 10% raises during strong bull markets.',
  },
];
