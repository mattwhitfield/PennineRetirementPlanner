import { HISTORICAL_RETURNS, HistoricalYear } from '../data/historicalReturns';
import {
  CohortResult,
  PercentilePoint,
  RetirementPlan,
  SimulationSummary,
  StrategyComparisonItem,
  WithdrawalStrategyId,
  YearlyProjectionRow,
} from '../types/plan';
import {
  UK_CONSTANTS,
  WITHDRAWAL_STRATEGIES,
  calculateAnnualStatePension,
  calculateUKIncomeTaxScaled,
  calculateUKStatePensionAge,
  getPartnerCurrentAge,
  solveGrossPensionWithdrawalForNet,
} from './ukFinance';

interface PortfolioMix {
  pensionA: number;
  pensionB: number;
  isa: number;
  cash: number;
  eqWeight: number;
  bondWeight: number;
  cashWeight: number;
  weightedFee: number;
  cashReturnBias: number;
}

/** Deterministic PRNG (Mulberry32) so slider edits never flicker randomly */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hashPlanSeed(plan: RetirementPlan): number {
  const s = `${plan.settings.planningMode}-${plan.settings.targetNetIncome}-${plan.settings.withdrawalStrategy}-${plan.settings.taxBandMode ?? 'indexed'}-${plan.partners.A.retirementAge}-${plan.partners.B.retirementAge}-${plan.accounts.length}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) + 1337;
}

function aggregateAccounts(plan: RetirementPlan): PortfolioMix {
  const isCouple = plan.settings.planningMode === 'couple';
  let pensionA = 0;
  let pensionB = 0;
  let isa = 0;
  let cash = 0;
  let total = 0;
  let eqSum = 0;
  let bondSum = 0;
  let cashSum = 0;
  let feeSum = 0;

  for (const acc of plan.accounts) {
    if (!isCouple && acc.owner === 'B') continue;
    const bal = Math.max(0, acc.balance);
    total += bal;
    const mixSum = acc.equityPct + acc.bondPct + acc.cashPct || 100;
    eqSum += bal * (acc.equityPct / mixSum);
    bondSum += bal * (acc.bondPct / mixSum);
    cashSum += bal * (acc.cashPct / mixSum);
    feeSum += bal * (acc.annualFeePct / 100);

    if (acc.type === 'pension') {
      if (acc.owner === 'B' && isCouple) pensionB += bal;
      else pensionA += bal;
    } else if (acc.type === 'isa') {
      isa += bal;
    } else {
      cash += bal;
    }
  }

  return {
    pensionA,
    pensionB,
    isa,
    cash,
    eqWeight: total > 0 ? eqSum / total : 0.65,
    bondWeight: total > 0 ? bondSum / total : 0.25,
    cashWeight: total > 0 ? cashSum / total : 0.1,
    weightedFee: total > 0 ? feeSum / total : 0.0045,
    cashReturnBias: 0,
  };
}

function computeBucketReturns(
  plan: RetirementPlan,
  yrReturn?: HistoricalYear
): { investReal: number; cashReal: number; inflation: number } {
  const mix = aggregateAccounts(plan);
  const fee = mix.weightedFee;

  if (yrReturn) {
    const investedTotalWeight = mix.eqWeight + mix.bondWeight + mix.cashWeight || 1;
    const rawInvest =
      (mix.eqWeight / investedTotalWeight) * yrReturn.equityReal +
      (mix.bondWeight / investedTotalWeight) * yrReturn.bondReal +
      (mix.cashWeight / investedTotalWeight) * yrReturn.cashReal;
    return {
      investReal: rawInvest - fee,
      cashReal: yrReturn.cashReal - fee * 0.25,
      inflation: yrReturn.inflation,
    };
  }

  const inflation = plan.settings.inflationRatePct / 100;
  const toReal = (nominalPct: number | undefined, fallbackRealPct: number) => {
    if (nominalPct !== undefined && Number.isFinite(nominalPct)) {
      return (1 + nominalPct / 100) / (1 + inflation) - 1;
    }
    return fallbackRealPct / 100;
  };
  const eq = toReal(plan.settings.deterministicEquityNominalPct, plan.settings.deterministicEquityRealPct);
  const bd = toReal(plan.settings.deterministicBondNominalPct, plan.settings.deterministicBondRealPct);
  const cs = toReal(plan.settings.deterministicCashNominalPct, plan.settings.deterministicCashRealPct);
  const investedTotalWeight = mix.eqWeight + mix.bondWeight + mix.cashWeight || 1;
  return {
    investReal:
      (mix.eqWeight / investedTotalWeight) * eq +
      (mix.bondWeight / investedTotalWeight) * bd +
      (mix.cashWeight / investedTotalWeight) * cs -
      fee,
    cashReal: cs,
    inflation,
  };
}

/**
 * Runs a single full lifetime projection in REAL (today's purchasing power) terms,
 * while also tracking cumulative inflation factor so nominal values can be shown accurately.
 */
function runSinglePath(
  plan: RetirementPlan,
  returnSequence: HistoricalYear[] | null,
  strategyOverride?: WithdrawalStrategyId
): { rows: YearlyProjectionRow[]; runOutAge: number | null; lsaRemainingA: number; lsaRemainingB: number } {
  const { partners, settings } = plan;
  const isCouple = settings.planningMode === 'couple';
  const strategy = strategyOverride ?? settings.withdrawalStrategy;
  const mix = aggregateAccounts(plan);

  const curAgeA = getPartnerCurrentAge(partners.A.birthYear, partners.A.birthMonth);
  const curAgeB = isCouple ? getPartnerCurrentAge(partners.B.birthYear, partners.B.birthMonth) : null;

  const spaA = calculateUKStatePensionAge(
    partners.A.birthYear,
    partners.A.birthMonth,
    settings.assumeProposedSpa68
  );
  const spaB = isCouple
    ? calculateUKStatePensionAge(
        partners.B.birthYear,
        partners.B.birthMonth,
        settings.assumeProposedSpa68
      )
    : null;

  const spAnnualA = calculateAnnualStatePension(partners.A, settings.fullStatePensionAnnual);
  const spAnnualB = isCouple ? calculateAnnualStatePension(partners.B, settings.fullStatePensionAnnual) : 0;

  const startAgeYoungest = curAgeB !== null ? Math.min(curAgeA, curAgeB) : curAgeA;
  const yearsToSimulate = Math.max(10, Math.min(60, settings.horizonAge - startAgeYoungest + 1));

  let balPenA = mix.pensionA;
  let balPenB = isCouple ? mix.pensionB : 0;
  let balIsa = mix.isa;
  let balCash = mix.cash;

  let lsaRemA = UK_CONSTANTS.lumpSumAllowance;
  let lsaRemB = isCouple ? UK_CONSTANTS.lumpSumAllowance : 0;
  let upfrontTakenA = false;
  let upfrontTakenB = false;

  let inflationFactor = 1.0;
  let runOutAge: number | null = null;
  let fixedBaseWithdrawalReal: number | null = null;
  let guardrailsRateBaseline: number | null = null;
  let guardrailsCurrentTarget: number | null = null;

  const rows: YearlyProjectionRow[] = [];

  for (let i = 0; i < yearsToSimulate; i++) {
    const year = UK_CONSTANTS.currentYear + i;
    const ageA = curAgeA + i;
    const ageB = curAgeB !== null ? curAgeB + i : null;

    const workingA = ageA < partners.A.retirementAge;
    const workingB = isCouple && ageB !== null ? ageB < partners.B.retirementAge : false;
    const anyWorking = workingA || workingB;
    const allWorking = isCouple ? workingA && workingB : workingA;
    const phase: YearlyProjectionRow['phase'] = allWorking
      ? 'accumulation'
      : anyWorking
      ? 'semi-retired'
      : 'drawdown';

    const yrHist = returnSequence ? returnSequence[i % returnSequence.length] : undefined;
    const { investReal, cashReal, inflation } = computeBucketReturns(plan, yrHist);

    const taxBandMode = settings.taxBandMode ?? 'indexed';
    const taxBandScale = taxBandMode === 'frozen' ? inflationFactor : 1;

    const startingPensionA = balPenA;
    const startingPensionB = balPenB;
    const startingIsa = balIsa;
    const startingCash = balCash;
    const startingTotal = startingPensionA + startingPensionB + startingIsa + startingCash;

    // Grow balances by real annual market return
    balPenA = Math.max(0, balPenA * (1 + investReal));
    balPenB = Math.max(0, balPenB * (1 + investReal));
    balIsa = Math.max(0, balIsa * (1 + investReal));
    balCash = Math.max(0, balCash * (1 + cashReal));

    const growthPensionA = balPenA - startingPensionA;
    const growthPensionB = balPenB - startingPensionB;
    const growthIsa = balIsa - startingIsa;
    const growthCash = balCash - startingCash;
    const investmentGrowth = growthPensionA + growthPensionB + growthIsa + growthCash;

    // Contributions while working remain FIXED in nominal £ each year (not auto-inflated),
    // converted to real terms via inflationFactor so statutory limits (£60k pension / £20k ISA)
    // and flat pay assumptions are respected accurately.
    const nominalScale = inflationFactor > 0 ? 1 / inflationFactor : 1;
    const contribPenA = workingA ? Math.max(0, partners.A.annualPensionContrib) * nominalScale : 0;
    const contribIsaA = workingA ? Math.max(0, partners.A.annualIsaContrib) * nominalScale : 0;
    const contribCashA = workingA ? Math.max(0, partners.A.annualCashContrib) * nominalScale : 0;

    const contribPenB = workingB ? Math.max(0, partners.B.annualPensionContrib) * nominalScale : 0;
    const contribIsaB = workingB ? Math.max(0, partners.B.annualIsaContrib) * nominalScale : 0;
    const contribCashB = workingB ? Math.max(0, partners.B.annualCashContrib) * nominalScale : 0;

    balPenA += contribPenA;
    balPenB += contribPenB;
    balIsa += contribIsaA + contribIsaB;
    balCash += contribCashA + contribCashB;

    // Optional Upfront 25% Tax-Free Lump Sum at drawdown start age
    let lumpSumTaken = 0;
    const canDrawPenA = ageA >= partners.A.pensionDrawdownAge;
    const canDrawPenB = isCouple && ageB !== null ? ageB >= partners.B.pensionDrawdownAge : false;

    if (settings.lumpSumMode === 'upfront') {
      if (canDrawPenA && !upfrontTakenA && balPenA > 0) {
        const take = Math.min(balPenA * 0.25, lsaRemA);
        balPenA -= take;
        lsaRemA -= take;
        balCash += take;
        lumpSumTaken += take;
        upfrontTakenA = true;
      }
      if (isCouple && canDrawPenB && !upfrontTakenB && balPenB > 0) {
        const take = Math.min(balPenB * 0.25, lsaRemB);
        balPenB -= take;
        lsaRemB -= take;
        balCash += take;
        lumpSumTaken += take;
        upfrontTakenB = true;
      }
    }

    // State Pension income (real growth above inflation if configured)
    const spGrowthFactor = Math.pow(1 + settings.statePensionRealGrowthPct / 100, i);
    const spStartAgeA = spaA.decimalAge + partners.A.statePensionDeferYears;
    const statePensionA = ageA >= Math.floor(spStartAgeA) ? spAnnualA * spGrowthFactor : 0;

    let statePensionB = 0;
    if (isCouple && spaB && ageB !== null) {
      const spStartAgeB = spaB.decimalAge + partners.B.statePensionDeferYears;
      statePensionB = ageB >= Math.floor(spStartAgeB) ? spAnnualB * spGrowthFactor : 0;
    }

    // Determine target net income for this year
    let targetNet = 0;
    if (!allWorking) {
      let baseTarget = settings.targetNetIncome;
      if (anyWorking) {
        // Semi-retired bridge: scale target net income down if only one partner retired
        baseTarget = settings.targetNetIncome * (settings.preRetirementBridgeIncome / 100);
      } else if (ageA >= settings.spendingStepDownAge && (!isCouple || (ageB ?? 0) >= settings.spendingStepDownAge - 2)) {
        baseTarget = settings.targetNetIncome * (settings.spendingStepDownPct / 100);
      }

      const totalPortfolioBeforeDraw = balPenA + balPenB + balIsa + balCash;
      if (strategy === 'fixed-4pct') {
        if (!anyWorking && fixedBaseWithdrawalReal === null) {
          fixedBaseWithdrawalReal = totalPortfolioBeforeDraw * (settings.fixedWithdrawalRatePct / 100);
        }
        const drawTarget = fixedBaseWithdrawalReal ?? baseTarget;
        targetNet = anyWorking ? baseTarget : Math.max(0, statePensionA + statePensionB + drawTarget);
      } else if (strategy === 'guardrails') {
        if (!anyWorking && guardrailsCurrentTarget === null) {
          guardrailsCurrentTarget = baseTarget;
          const initialNetNeed = Math.max(0, baseTarget - (statePensionA + statePensionB));
          guardrailsRateBaseline = totalPortfolioBeforeDraw > 0 ? initialNetNeed / totalPortfolioBeforeDraw : settings.fixedWithdrawalRatePct / 100;
        }
        if (!anyWorking && guardrailsCurrentTarget !== null && guardrailsRateBaseline && totalPortfolioBeforeDraw > 0) {
          const curNeed = Math.max(0, guardrailsCurrentTarget - (statePensionA + statePensionB));
          const curRate = curNeed / totalPortfolioBeforeDraw;
          if (curRate > guardrailsRateBaseline * 1.2) {
            guardrailsCurrentTarget *= 0.9; // trim 10%
          } else if (curRate < guardrailsRateBaseline * 0.8) {
            guardrailsCurrentTarget *= 1.1; // prosper 10%
          }
          targetNet = guardrailsCurrentTarget;
        } else {
          targetNet = baseTarget;
        }
      } else {
        targetNet = baseTarget;
      }
    }

    // State pensions are 100% taxable income
    let grossTaxA = statePensionA;
    let grossTaxB = statePensionB;
    const taxOnSpA = calculateUKIncomeTaxScaled(grossTaxA, settings.taxRegion, taxBandScale);
    const taxOnSpB = calculateUKIncomeTaxScaled(grossTaxB, settings.taxRegion, taxBandScale);
    const spNet = statePensionA + statePensionB - (taxOnSpA + taxOnSpB);

    let netNeeded = Math.max(0, targetNet - spNet);
    let drawPenA = 0;
    let drawPenB = 0;
    let drawIsa = 0;
    let drawCash = 0;
    let taxFreeCashDrawn = 0;
    let taxFreeDrawnA = 0;
    let taxFreeDrawnB = 0;
    let taxablePenDrawnA = 0;
    let taxablePenDrawnB = 0;
    const ufplsEligible = settings.lumpSumMode === 'ufpls';

    const drawFromPen = (who: 'A' | 'B', desiredNet: number) => {
      if (desiredNet <= 0) return 0;
      if (who === 'A') {
        if (!canDrawPenA || balPenA <= 0) return 0;
        const r = solveGrossPensionWithdrawalForNet(
          desiredNet,
          grossTaxA,
          settings.taxRegion,
          ufplsEligible,
          lsaRemA,
          balPenA,
          taxBandScale
        );
        balPenA -= r.gross;
        drawPenA += r.gross;
        lsaRemA -= r.taxFree;
        taxFreeCashDrawn += r.taxFree;
        taxFreeDrawnA += r.taxFree;
        taxablePenDrawnA += r.taxable;
        grossTaxA += r.taxable;
        return r.netDelivered;
      } else {
        if (!isCouple || !canDrawPenB || balPenB <= 0) return 0;
        const r = solveGrossPensionWithdrawalForNet(
          desiredNet,
          grossTaxB,
          settings.taxRegion,
          ufplsEligible,
          lsaRemB,
          balPenB,
          taxBandScale
        );
        balPenB -= r.gross;
        drawPenB += r.gross;
        lsaRemB -= r.taxFree;
        taxFreeCashDrawn += r.taxFree;
        taxFreeDrawnB += r.taxFree;
        taxablePenDrawnB += r.taxable;
        grossTaxB += r.taxable;
        return r.netDelivered;
      }
    };

    const drawFromCash = (desiredNet: number) => {
      const taken = Math.min(desiredNet, balCash);
      balCash -= taken;
      drawCash += taken;
      return taken;
    };

    const drawFromIsa = (desiredNet: number) => {
      const taken = Math.min(desiredNet, balIsa);
      balIsa -= taken;
      drawIsa += taken;
      return taken;
    };

    if (!allWorking && netNeeded > 0) {
      if (strategy === 'tax-efficient' || strategy === 'fixed-4pct' || strategy === 'guardrails') {
        // Step 1: Fill each partner's Personal Allowance with taxable pension (0% tax!)
        const paReal = UK_CONSTANTS.personalAllowance / taxBandScale;
        const paRoomTaxableA = Math.max(0, paReal - grossTaxA);
        if (canDrawPenA && balPenA > 0 && paRoomTaxableA > 0 && netNeeded > 0) {
          const maxGrossForPa = ufplsEligible ? paRoomTaxableA / 0.75 : paRoomTaxableA;
          const desired = Math.min(netNeeded, maxGrossForPa);
          netNeeded -= drawFromPen('A', desired);
        }
        if (isCouple) {
          const paRoomTaxableB = Math.max(0, paReal - grossTaxB);
          if (canDrawPenB && balPenB > 0 && paRoomTaxableB > 0 && netNeeded > 0) {
            const maxGrossForPa = ufplsEligible ? paRoomTaxableB / 0.75 : paRoomTaxableB;
            const desired = Math.min(netNeeded, maxGrossForPa);
            netNeeded -= drawFromPen('B', desired);
          }
        }

        // Step 2: Top up using Cash & ISA up to basic-rate cliff avoidance, or if pension locked
        const canAccessAnyPen = (canDrawPenA && balPenA > 0) || (isCouple && canDrawPenB && balPenB > 0);
        if (!canAccessAnyPen) {
          netNeeded -= drawFromCash(netNeeded);
          netNeeded -= drawFromIsa(netNeeded);
        } else {
          // Fill basic rate band evenly between both partners first
          const basicLimit =
            (settings.taxRegion === 'scotland' ? 43662 : UK_CONSTANTS.basicRateLimitEWNI) / taxBandScale;
          if (netNeeded > 0) {
            for (let pass = 0; pass < 2 && netNeeded > 1; pass++) {
              const roomA = canDrawPenA && balPenA > 0 ? Math.max(0, basicLimit - grossTaxA) : 0;
              const roomB = isCouple && canDrawPenB && balPenB > 0 ? Math.max(0, basicLimit - grossTaxB) : 0;
              const totalRoom = roomA + roomB;
              if (totalRoom <= 0) break;
              const shareA = roomA / totalRoom;
              const targetA = Math.min(netNeeded * shareA, roomA * 0.85);
              const targetB = Math.min(netNeeded - targetA, roomB * 0.85);
              if (targetA > 0) netNeeded -= drawFromPen('A', targetA);
              if (targetB > 0 && netNeeded > 0) netNeeded -= drawFromPen('B', targetB);
            }
          }
          // Step 3: Draw tax-free Cash & ISA to avoid 40%/42%+ higher rate tax!
          if (netNeeded > 0) netNeeded -= drawFromCash(netNeeded);
          if (netNeeded > 0) netNeeded -= drawFromIsa(netNeeded);
          // Step 4: Last resort higher-rate pension
          if (netNeeded > 0) {
            if (isCouple && canDrawPenA && canDrawPenB && balPenA > 0 && balPenB > 0) {
              const half = netNeeded * 0.5;
              netNeeded -= drawFromPen('A', half);
              netNeeded -= drawFromPen('B', netNeeded);
              if (netNeeded > 0) netNeeded -= drawFromPen('A', netNeeded);
            } else if (canDrawPenA && balPenA > 0) {
              netNeeded -= drawFromPen('A', netNeeded);
            } else if (isCouple && canDrawPenB && balPenB > 0) {
              netNeeded -= drawFromPen('B', netNeeded);
            }
          }
        }
      } else if (strategy === 'cash-isa-pension') {
        netNeeded -= drawFromCash(netNeeded);
        if (netNeeded > 0) netNeeded -= drawFromIsa(netNeeded);
        if (netNeeded > 0) {
          if (isCouple && canDrawPenA && canDrawPenB && balPenA > 0 && balPenB > 0) {
            const half = netNeeded * 0.5;
            netNeeded -= drawFromPen('A', half);
            netNeeded -= drawFromPen('B', netNeeded);
            if (netNeeded > 0) netNeeded -= drawFromPen('A', netNeeded);
          } else {
            netNeeded -= drawFromPen('A', netNeeded);
            if (netNeeded > 0) netNeeded -= drawFromPen('B', netNeeded);
          }
        }
      } else if (strategy === 'pension-first') {
        if (isCouple && canDrawPenA && canDrawPenB && balPenA > 0 && balPenB > 0) {
          const half = netNeeded * 0.5;
          netNeeded -= drawFromPen('A', half);
          netNeeded -= drawFromPen('B', netNeeded);
          if (netNeeded > 0) netNeeded -= drawFromPen('A', netNeeded);
        } else {
          netNeeded -= drawFromPen('A', netNeeded);
          if (netNeeded > 0) netNeeded -= drawFromPen('B', netNeeded);
        }
        if (netNeeded > 0) netNeeded -= drawFromCash(netNeeded);
        if (netNeeded > 0) netNeeded -= drawFromIsa(netNeeded);
      } else if (strategy === 'proportional') {
        const avPenA = canDrawPenA ? balPenA : 0;
        const avPenB = isCouple && canDrawPenB ? balPenB : 0;
        const avIsa = balIsa;
        const avCash = balCash;
        const totAv = avPenA + avPenB + avIsa + avCash;
        if (totAv > 0) {
          const origNeed = netNeeded;
          netNeeded -= drawFromCash(origNeed * (avCash / totAv));
          netNeeded -= drawFromIsa(origNeed * (avIsa / totAv));
          netNeeded -= drawFromPen('A', origNeed * (avPenA / totAv));
          netNeeded -= drawFromPen('B', origNeed * (avPenB / totAv));
          // Sweep any rounding/shortfall
          if (netNeeded > 1) netNeeded -= drawFromCash(netNeeded);
          if (netNeeded > 1) netNeeded -= drawFromIsa(netNeeded);
          if (netNeeded > 1) netNeeded -= drawFromPen('A', netNeeded);
          if (netNeeded > 1) netNeeded -= drawFromPen('B', netNeeded);
        }
      }
    }

    const taxPaidA = calculateUKIncomeTaxScaled(grossTaxA, settings.taxRegion, taxBandScale);
    const taxPaidB = isCouple ? calculateUKIncomeTaxScaled(grossTaxB, settings.taxRegion, taxBandScale) : 0;
    const taxPaidTotal = taxPaidA + taxPaidB;
    const totalCashInflow = statePensionA + statePensionB + drawPenA + drawPenB + drawIsa + drawCash;
    const netIncomeAchieved = allWorking ? 0 : Math.max(0, totalCashInflow - taxPaidTotal);
    const incomeGap = allWorking ? 0 : netIncomeAchieved - targetNet;
    const endingTotal = balPenA + balPenB + balIsa + balCash;

    if (!allWorking && runOutAge === null && incomeGap < -Math.max(500, targetNet * 0.03) && endingTotal < 1000) {
      runOutAge = ageA;
    }

    const effectiveTaxRatePct = totalCashInflow > 0 ? (taxPaidTotal / totalCashInflow) * 100 : 0;

    rows.push({
      year,
      ageA,
      ageB,
      phase,
      statePensionA,
      statePensionB,
      contributionsPension: contribPenA + contribPenB,
      contributionsIsa: contribIsaA + contribIsaB,
      contributionsCash: contribCashA + contribCashB,
      lumpSumTaken,
      drawPensionA: drawPenA,
      drawPensionB: drawPenB,
      drawIsa,
      drawCash,
      grossTaxableIncomeA: grossTaxA,
      grossTaxableIncomeB: grossTaxB,
      taxPaidA,
      taxPaidB,
      taxPaidTotal,
      taxFreeCashDrawn,
      targetNetIncome: targetNet,
      netIncomeAchieved,
      incomeGap,
      endingPensionA: balPenA,
      endingPensionB: balPenB,
      endingIsa: balIsa,
      endingCash: balCash,
      endingTotal,
      inflationFactor,
      inflationRatePct: inflation * 100,
      taxBandScale,
      taxBandMode,
      effectiveTaxRatePct,
      contributionsDetail: {
        pensionA: contribPenA,
        isaA: contribIsaA,
        cashA: contribCashA,
        pensionB: contribPenB,
        isaB: contribIsaB,
        cashB: contribCashB,
      },
      startingPensionA,
      startingPensionB,
      startingIsa,
      startingCash,
      startingTotal,
      growthPensionA,
      growthPensionB,
      growthIsa,
      growthCash,
      investmentGrowth,
      investReturnRealPct: investReal * 100,
      cashReturnRealPct: cashReal * 100,
      taxFreeDrawnA,
      taxFreeDrawnB,
      taxablePenDrawnA,
      taxablePenDrawnB,
    });

    inflationFactor *= 1 + inflation;
  }

  return { rows, runOutAge, lsaRemainingA: lsaRemA, lsaRemainingB: lsaRemB };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Generates correlated block-bootstrapped historical sequence (preserving 3-year clusters
 * like stagflation or recessions) from 1928-2024.
 */
function generateBootstrapSequence(length: number, rand: () => number): HistoricalYear[] {
  const n = HISTORICAL_RETURNS.length;
  const out: HistoricalYear[] = [];
  const blockSize = 3;
  while (out.length < length) {
    const start = Math.floor(rand() * n);
    for (let k = 0; k < blockSize && out.length < length; k++) {
      out.push(HISTORICAL_RETURNS[(start + k) % n]);
    }
  }
  return out;
}

function generateRollingCohortSequence(startIdx: number, length: number): HistoricalYear[] {
  const n = HISTORICAL_RETURNS.length;
  const out: HistoricalYear[] = [];
  for (let i = 0; i < length; i++) {
    out.push(HISTORICAL_RETURNS[(startIdx + i) % n]);
  }
  return out;
}

export function runFullSimulation(plan: RetirementPlan): SimulationSummary {
  const mix = aggregateAccounts(plan);
  const det = runSinglePath(plan, null);
  const horizonLen = det.rows.length;

  const totalTaxPaidReal = det.rows.reduce((s, r) => s + r.taxPaidTotal, 0);
  const totalContributionsReal = det.rows.reduce(
    (s, r) => s + r.contributionsPension + r.contributionsIsa + r.contributionsCash,
    0
  );
  const totalStatePensionReal = det.rows.reduce((s, r) => s + r.statePensionA + r.statePensionB, 0);

  let peakPortfolioReal = 0;
  let peakPortfolioYear = det.rows[0]?.year ?? UK_CONSTANTS.currentYear;
  for (const r of det.rows) {
    if (r.endingTotal > peakPortfolioReal) {
      peakPortfolioReal = r.endingTotal;
      peakPortfolioYear = r.year;
    }
  }

  const firstRetiredRow = det.rows.find((r) => r.phase === 'drawdown') ?? det.rows.find((r) => r.phase === 'semi-retired');

  // Run Monte Carlo Bootstrap OR Actual Historical Rolling Cycles
  const isHistorical = plan.settings.simulationMode === 'historical';
  const totalRuns = isHistorical ? HISTORICAL_RETURNS.length : Math.min(1000, Math.max(100, plan.settings.simulationCount));
  const rand = mulberry32(hashPlanSeed(plan));

  const yearlyBalances: number[][] = Array.from({ length: horizonLen }, () => []);
  const runOutAges: number[] = [];
  const finalEstates: number[] = [];
  const cohorts: CohortResult[] = [];
  let successfulRuns = 0;

  for (let s = 0; s < totalRuns; s++) {
    const seq = isHistorical
      ? generateRollingCohortSequence(s, horizonLen)
      : generateBootstrapSequence(horizonLen, rand);
    const res = runSinglePath(plan, seq);
    const finalBal = res.rows[res.rows.length - 1]?.endingTotal ?? 0;
    let minBal = Infinity;
    for (let y = 0; y < res.rows.length; y++) {
      const b = res.rows[y].endingTotal;
      yearlyBalances[y].push(b);
      if (b < minBal) minBal = b;
    }
    const succeeded = res.runOutAge === null;
    if (succeeded) successfulRuns++;
    if (res.runOutAge !== null) runOutAges.push(res.runOutAge);
    finalEstates.push(finalBal);

    if (isHistorical) {
      const histYear = HISTORICAL_RETURNS[s];
      cohorts.push({
        startYear: histYear.year,
        succeeded,
        runOutAge: res.runOutAge,
        finalBalanceReal: finalBal,
        minBalanceReal: minBal === Infinity ? 0 : minBal,
        label: histYear.event,
      });
    }
  }

  const fanSeries: PercentilePoint[] = det.rows.map((r, idx) => {
    const sorted = [...yearlyBalances[idx]].sort((a, b) => a - b);
    return {
      year: r.year,
      ageA: r.ageA,
      ageB: r.ageB,
      p10: percentile(sorted, 0.1),
      p25: percentile(sorted, 0.25),
      p50: percentile(sorted, 0.5),
      p75: percentile(sorted, 0.75),
      p90: percentile(sorted, 0.9),
      deterministic: r.endingTotal,
    };
  });

  const sortedFinals = [...finalEstates].sort((a, b) => a - b);
  const sortedRunOuts = [...runOutAges].sort((a, b) => a - b);

  // Median run-out age: if >50% succeed, money lasts past horizon (null)
  const medianRunOutAge =
    successfulRuns >= totalRuns * 0.5
      ? null
      : sortedRunOuts[Math.floor(sortedRunOuts.length * 0.5)] ?? null;

  // 10th percentile stress run-out age
  const failureRate = 1 - successfulRuns / totalRuns;
  const p10RunOutAge =
    failureRate < 0.1 || sortedRunOuts.length === 0
      ? null
      : sortedRunOuts[Math.floor(sortedRunOuts.length * Math.min(0.99, 0.1 / failureRate))] ?? null;

  // Compute historical cohort highlights even in bootstrap mode for insightful context
  const cohortList: CohortResult[] = isHistorical
    ? cohorts
    : HISTORICAL_RETURNS.filter((_, idx) => idx % 2 === 0).map((h, idx) => {
        const seq = generateRollingCohortSequence(idx * 2, horizonLen);
        const r = runSinglePath(plan, seq);
        const finalBal = r.rows[r.rows.length - 1]?.endingTotal ?? 0;
        const minBal = Math.min(...r.rows.map((x) => x.endingTotal));
        return {
          startYear: h.year,
          succeeded: r.runOutAge === null,
          runOutAge: r.runOutAge,
          finalBalanceReal: finalBal,
          minBalanceReal: minBal,
          label: h.event,
        };
      });

  const sortedCohorts = [...cohortList].sort((a, b) => {
    if (a.runOutAge !== null && b.runOutAge !== null) return a.runOutAge - b.runOutAge;
    if (a.runOutAge !== null) return -1;
    if (b.runOutAge !== null) return 1;
    return a.finalBalanceReal - b.finalBalanceReal;
  });

  const { investReal } = computeBucketReturns(plan);

  return {
    deterministicRows: det.rows,
    fanSeries,
    successRatePct: (successfulRuns / totalRuns) * 100,
    successfulRuns,
    totalRuns,
    medianRunOutAge,
    p10RunOutAge,
    medianFinalEstateReal: percentile(sortedFinals, 0.5),
    p10FinalEstateReal: percentile(sortedFinals, 0.1),
    p90FinalEstateReal: percentile(sortedFinals, 0.9),
    totalTaxPaidReal,
    totalContributionsReal,
    totalStatePensionReal,
    peakPortfolioReal,
    peakPortfolioYear,
    firstRetiredYear: firstRetiredRow?.year ?? null,
    firstRetirementTaxRatePct: firstRetiredRow?.effectiveTaxRatePct ?? 0,
    startingPensionTotal: mix.pensionA + mix.pensionB,
    startingIsaTotal: mix.isa,
    startingCashTotal: mix.cash,
    startingPortfolio: mix.pensionA + mix.pensionB + mix.isa + mix.cash,
    worstCohort: sortedCohorts[0] ?? null,
    bestCohort: sortedCohorts[sortedCohorts.length - 1] ?? null,
    cohorts: cohortList,
    effectiveReturnPct: investReal * 100,
    weightedEquityPct: mix.eqWeight * 100,
    weightedBondPct: mix.bondWeight * 100,
    weightedCashPct: mix.cashWeight * 100,
    weightedFeePct: mix.weightedFee * 100,
    runOutDeterministicAge: det.runOutAge,
    lsaRemainingA: det.lsaRemainingA,
    lsaRemainingB: det.lsaRemainingB,
  };
}

/**
 * Compares all 6 withdrawal strategies side-by-side against a shared set of 150
 * historical bootstrap paths for an apples-to-apples comparison.
 */
export function compareWithdrawalStrategies(plan: RetirementPlan): StrategyComparisonItem[] {
  const sampleCount = 150;
  const baseHorizon = runSinglePath(plan, null).rows.length;
  const rand = mulberry32(hashPlanSeed(plan) + 77);
  const sharedSequences = Array.from({ length: sampleCount }, () =>
    generateBootstrapSequence(baseHorizon, rand)
  );

  return WITHDRAWAL_STRATEGIES.map((st) => {
    const det = runSinglePath(plan, null, st.id);
    const firstRet = det.rows.find((r) => r.phase === 'drawdown') ?? det.rows.find((r) => r.phase === 'semi-retired');
    const totalTax = det.rows.reduce((s, r) => s + r.taxPaidTotal, 0);

    let wins = 0;
    const finals: number[] = [];
    const runOuts: number[] = [];

    for (const seq of sharedSequences) {
      const r = runSinglePath(plan, seq, st.id);
      if (r.runOutAge === null) wins++;
      else runOuts.push(r.runOutAge);
      finals.push(r.rows[r.rows.length - 1]?.endingTotal ?? 0);
    }

    finals.sort((a, b) => a - b);
    runOuts.sort((a, b) => a - b);

    return {
      id: st.id,
      name: st.name,
      shortName: st.shortName,
      description: st.description,
      successRatePct: (wins / sampleCount) * 100,
      medianFinalEstateReal: percentile(finals, 0.5),
      totalTaxPaidReal: totalTax,
      medianRunOutAge: wins >= sampleCount * 0.5 ? null : runOuts[Math.floor(runOuts.length * 0.5)] ?? null,
      firstRetirementTaxRatePct: firstRet?.effectiveTaxRatePct ?? 0,
    };
  });
}
