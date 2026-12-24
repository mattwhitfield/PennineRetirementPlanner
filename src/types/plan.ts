export type AccountType = 'pension' | 'isa' | 'cash';
export type OwnerId = 'A' | 'B' | 'joint';
export type TaxRegion = 'ewni' | 'scotland';
export type TaxBandMode = 'indexed' | 'frozen';
export type LumpSumMode = 'ufpls' | 'upfront';

export type WithdrawalStrategyId =
  | 'tax-efficient'
  | 'cash-isa-pension'
  | 'pension-first'
  | 'proportional'
  | 'fixed-4pct'
  | 'guardrails';

export interface PartnerProfile {
  id: 'A' | 'B';
  name: string;
  birthYear: number;
  birthMonth: number; // 1-12
  retirementAge: number;
  pensionDrawdownAge: number;
  qualifyingNiYears: number; // 0-35
  useCustomStatePension: boolean;
  customStatePensionAnnual: number;
  statePensionDeferYears: number; // 0-5 (5.8% per year boost)
  annualPensionContrib: number; // gross £/yr until retirementAge
  annualIsaContrib: number; // net £/yr until retirementAge
  annualCashContrib: number; // net £/yr until retirementAge
  employmentStatus?: 'working' | 'part-time' | 'retired';
  annualSalary?: number; // optional gross £/yr reference
}

export interface AccountItem {
  id: string;
  name: string;
  type: AccountType;
  owner: OwnerId;
  balance: number;
  equityPct: number; // 0-100
  bondPct: number;   // 0-100
  cashPct: number;   // 0-100
  annualFeePct: number; // e.g. 0.45
}

export interface PlanSettings {
  planningMode: 'couple' | 'single';
  targetNetIncome: number; // today's real £/yr in full retirement
  preRetirementBridgeIncome: number; // % of target if only one partner retired (50-100)
  spendingStepDownAge: number; // optional lower spending in late retirement
  spendingStepDownPct: number; // e.g. 100 = flat, 85 = 15% lower after age 80
  horizonAge: number; // plan until youngest partner reaches this age (default 95)
  inflationRatePct: number; // e.g. 2.5
  statePensionRealGrowthPct: number; // e.g. 0.5 above inflation
  fullStatePensionAnnual: number; // 2026/27 full new state pension £12,547
  assumeProposedSpa68: boolean; // model proposed rise to 68 for born after Apr 1977
  taxRegion: TaxRegion;
  taxBandMode?: TaxBandMode; // 'indexed' rises with CPI; 'frozen' models nominal fiscal drag
  lumpSumMode: LumpSumMode;
  withdrawalStrategy: WithdrawalStrategyId;
  fixedWithdrawalRatePct: number; // used for fixed-4pct and guardrails (default 4.0)
  deterministicEquityRealPct: number; // legacy real return fallback (e.g. 5.0)
  deterministicBondRealPct: number; // legacy real return fallback (e.g. 1.5)
  deterministicCashRealPct: number; // legacy real return fallback (e.g. 0.5)
  deterministicEquityNominalPct?: number; // simple annual return before inflation (e.g. 7.5)
  deterministicBondNominalPct?: number; // simple annual return before inflation (e.g. 4.0)
  deterministicCashNominalPct?: number; // simple annual savings interest rate (e.g. 3.0)
  showRealTerms: boolean;
  simulationMode: 'bootstrap' | 'historical';
  simulationCount: number; // e.g. 500
}

export interface RetirementPlan {
  id: string;
  name: string;
  partners: {
    A: PartnerProfile;
    B: PartnerProfile;
  };
  accounts: AccountItem[];
  settings: PlanSettings;
}

export interface SavedScenario {
  id: string;
  name: string;
  savedAt: string;
  plan: RetirementPlan;
  summary: {
    successRate: number;
    medianFinalEstateReal: number;
    medianRunOutAge: number | null;
    totalTaxPaidReal: number;
    startingPortfolio: number;
    targetNetIncome: number;
    strategy: WithdrawalStrategyId;
  };
}

export interface QuickAccountDraft {
  id: string;
  name: string;
  type: AccountType;
  owner: OwnerId;
  balance: number;
  equityPct: number;
  bondPct: number;
  cashPct: number;
  annualFeePct: number;
}

export interface WizardDraft {
  draftPlan: RetirementPlan;
  quickAccounts: QuickAccountDraft[];
  stepIdx: number;
  updatedAt: string;
}

export interface YearlyProjectionRow {
  year: number;
  ageA: number;
  ageB: number | null;
  phase: 'accumulation' | 'semi-retired' | 'drawdown';
  statePensionA: number;
  statePensionB: number;
  contributionsPension: number;
  contributionsIsa: number;
  contributionsCash: number;
  lumpSumTaken: number;
  drawPensionA: number;
  drawPensionB: number;
  drawIsa: number;
  drawCash: number;
  grossTaxableIncomeA: number;
  grossTaxableIncomeB: number;
  taxPaidA: number;
  taxPaidB: number;
  taxPaidTotal: number;
  taxFreeCashDrawn: number;
  targetNetIncome: number;
  netIncomeAchieved: number;
  incomeGap: number; // negative means shortfall
  endingPensionA: number;
  endingPensionB: number;
  endingIsa: number;
  endingCash: number;
  endingTotal: number;
  // Nominal multiplier used to convert real -> nominal for display
  inflationFactor: number;
  inflationRatePct: number;
  taxBandScale: number; // 1 if indexed with CPI; inflationFactor if frozen in nominal £
  taxBandMode: TaxBandMode;
  effectiveTaxRatePct: number;
  // Detailed breakdown data for ledger hover/tap pop-ups (real £)
  contributionsDetail: {
    pensionA: number;
    isaA: number;
    cashA: number;
    pensionB: number;
    isaB: number;
    cashB: number;
  };
  startingPensionA: number;
  startingPensionB: number;
  startingIsa: number;
  startingCash: number;
  startingTotal: number;
  growthPensionA: number;
  growthPensionB: number;
  growthIsa: number;
  growthCash: number;
  investmentGrowth: number;
  investReturnRealPct: number;
  cashReturnRealPct: number;
  taxFreeDrawnA: number;
  taxFreeDrawnB: number;
  taxablePenDrawnA: number;
  taxablePenDrawnB: number;
}

export interface PercentilePoint {
  year: number;
  ageA: number;
  ageB: number | null;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  deterministic: number;
}

export interface CohortResult {
  startYear: number;
  succeeded: boolean;
  runOutAge: number | null;
  finalBalanceReal: number;
  minBalanceReal: number;
  label?: string;
}

export interface SimulationSummary {
  deterministicRows: YearlyProjectionRow[];
  fanSeries: PercentilePoint[];
  successRatePct: number;
  successfulRuns: number;
  totalRuns: number;
  medianRunOutAge: number | null; // null = lasts beyond horizon
  p10RunOutAge: number | null;
  medianFinalEstateReal: number;
  p10FinalEstateReal: number;
  p90FinalEstateReal: number;
  totalTaxPaidReal: number;
  totalContributionsReal: number;
  totalStatePensionReal: number;
  peakPortfolioReal: number;
  peakPortfolioYear: number;
  firstRetiredYear: number | null;
  firstRetirementTaxRatePct: number;
  startingPensionTotal: number;
  startingIsaTotal: number;
  startingCashTotal: number;
  startingPortfolio: number;
  worstCohort: CohortResult | null;
  bestCohort: CohortResult | null;
  cohorts: CohortResult[];
  effectiveReturnPct: number;
  weightedEquityPct: number;
  weightedBondPct: number;
  weightedCashPct: number;
  weightedFeePct: number;
  runOutDeterministicAge: number | null;
  lsaRemainingA: number;
  lsaRemainingB: number;
}

export interface StrategyComparisonItem {
  id: WithdrawalStrategyId;
  name: string;
  shortName: string;
  description: string;
  successRatePct: number;
  medianFinalEstateReal: number;
  totalTaxPaidReal: number;
  medianRunOutAge: number | null;
  firstRetirementTaxRatePct: number;
}
