import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { PartnerProfile, RetirementPlan } from '../../types/plan';
import {
  UK_CONSTANTS,
  calculateAnnualStatePension,
  calculateNMPA,
  calculateUKStatePensionAge,
  formatGBP,
  formatMonthYear,
  formatSpaLabel,
  getPartnerCurrentAge,
} from '../../lib/ukFinance';
import { NumberInput, SegmentedControl, SliderField } from '../ui/Controls';
import { InfoTooltip } from '../ui/InfoTooltip';

interface PlanAgesViewProps {
  plan: RetirementPlan;
  onUpdatePartner: (id: 'A' | 'B', patch: Partial<PartnerProfile>) => void;
  onUpdateSettings: (patch: Partial<RetirementPlan['settings']>) => void;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const PlanAgesView: React.FC<PlanAgesViewProps> = ({
  plan,
  onUpdatePartner,
  onUpdateSettings,
}) => {
  const isCouple = plan.settings.planningMode === 'couple';
  const partnersToRender: PartnerProfile[] = isCouple
    ? [plan.partners.A, plan.partners.B]
    : [plan.partners.A];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#101828]">
            Plan & Ages
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            Control each partner’s retirement year, pension drawdown start, annual contributions, UK State Pension age, and tax assumptions.
          </p>
        </div>

        <SegmentedControl
          options={[
            { value: 'couple', label: 'Couple' },
            { value: 'single', label: 'Single' },
          ]}
          value={plan.settings.planningMode}
          onChange={(v) => onUpdateSettings({ planningMode: v })}
          size="md"
        />
      </div>

      {/* Partner Cards */}
      <div className={`grid grid-cols-1 ${isCouple ? 'xl:grid-cols-2' : ''} gap-5 items-stretch`}>
        {partnersToRender.map((p) => {
          const curAge = getPartnerCurrentAge(p.birthYear, p.birthMonth);
          const spa = calculateUKStatePensionAge(
            p.birthYear,
            p.birthMonth,
            plan.settings.assumeProposedSpa68
          );
          const nmpa = calculateNMPA(p.birthYear, p.birthMonth);
          const spAnnual = calculateAnnualStatePension(p, plan.settings.fullStatePensionAnnual);
          const yearsWorkingLeft = Math.max(0, p.retirementAge - curAge);
          const retireYear = UK_CONSTANTS.currentYear + yearsWorkingLeft;
          const drawdownYear = UK_CONSTANTS.currentYear + Math.max(0, p.pensionDrawdownAge - curAge);
          const drawdownBeforeNmpa = p.pensionDrawdownAge < nmpa;
          const overIsaLimit = p.annualIsaContrib > UK_CONSTANTS.isaAnnualAllowance;
          const overPenLimit = p.annualPensionContrib > UK_CONSTANTS.pensionAnnualAllowance;

          return (
            <section
              key={p.id}
              className="rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-6 space-y-6"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-[#F2F4F7] pb-4">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#667085]">
                    Partner {p.id} · Currently age {curAge}
                  </div>
                  <input
                    type="text"
                    value={p.name}
                    onChange={(e) => onUpdatePartner(p.id, { name: e.target.value })}
                    aria-label={`Partner ${p.id} name`}
                    className="mt-1 w-full max-w-[240px] rounded-md border border-transparent px-1 -ml-1 text-lg font-semibold text-[#101828] hover:border-[#D0D5DD] focus:border-[#0F5A4B] focus:outline-none"
                  />
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center justify-end gap-1 text-xs text-[#667085]">
                    <span>UK State Pension</span>
                    <InfoTooltip
                      title="UK State Pension Age"
                      body="Calculated from your birth month and year using the official DWP timetable. Born after April 1977 defaults to 67 (or 68 if you toggle the proposed rise below)."
                    />
                  </div>
                  <div className="font-mono text-base font-semibold text-[#0F5A4B] tabular-nums">
                    {formatSpaLabel(spa.ageYears, spa.ageMonths)}
                  </div>
                  <div className="text-[11px] text-[#667085]">
                    {formatMonthYear(spa.spaMonth, spa.spaYear)}
                  </div>
                </div>
              </div>

              {/* Work Status & Optional Salary */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467]">
                    <span>Current work status</span>
                    <InfoTooltip
                      title="Current work status"
                      body="Sets whether this partner is currently working and contributing. Choosing Retired sets their retirement age to their current age and stops future contributions."
                    />
                  </span>
                  <SegmentedControl
                    fullWidth
                    options={[
                      { value: 'working', label: 'Working' },
                      { value: 'part-time', label: 'Part-time' },
                      { value: 'retired', label: 'Retired' },
                    ]}
                    value={p.employmentStatus ?? 'working'}
                    onChange={(status) =>
                      onUpdatePartner(p.id, {
                        employmentStatus: status,
                        retirementAge: status === 'retired' ? curAge : Math.max(curAge + 1, p.retirementAge),
                      })
                    }
                  />
                </div>
                {p.employmentStatus !== 'retired' && (
                  <NumberInput
                    label={
                      <>
                        <span>Current annual gross salary</span>
                        <InfoTooltip
                          title="Current annual gross salary"
                          body="Optional reference figure only. Contributions are entered separately below and are never automatically scaled with salary or inflation."
                        />
                      </>
                    }
                    value={p.annualSalary ?? 0}
                    prefix="£"
                    step={1000}
                    onChange={(v) => onUpdatePartner(p.id, { annualSalary: v })}
                  />
                )}
              </div>

              {/* Date of Birth */}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467]">
                    <span>Birth month</span>
                    <InfoTooltip
                      title="Birth month"
                      body="Needed for phased UK State Pension ages (e.g. born Apr 1960–Mar 1961) and the April 2028 rise in minimum private pension access age from 55 to 57."
                    />
                  </span>
                  <select
                    value={p.birthMonth}
                    onChange={(e) => onUpdatePartner(p.id, { birthMonth: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm text-[#101828] outline-none focus:border-[#0F5A4B] cursor-pointer"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <NumberInput
                  label={
                    <>
                      <span>Birth year</span>
                      <InfoTooltip
                        title="Birth year"
                        body="Determines current age, retirement projection years, State Pension start year, and minimum pension access age (NMPA)."
                      />
                    </>
                  }
                  value={p.birthYear}
                  min={1948}
                  max={2005}
                  step={1}
                  onChange={(v) => onUpdatePartner(p.id, { birthYear: Math.round(v) })}
                />
              </div>

              {/* Retirement & Drawdown Ages */}
              <div className="space-y-5 pt-1">
                <SliderField
                  id={`plan-retire-${p.id}`}
                  ariaLabel="Target retirement age (stop working)"
                  label={
                    <>
                      <span>Target retirement age</span>
                      <InfoTooltip
                        title="Target retirement age"
                        body="The age when this partner stops working and all pension, ISA, and cash contributions stop. If one partner retires earlier, spending uses your Semi-retired spending percentage."
                      />
                    </>
                  }
                  value={p.retirementAge}
                  min={50}
                  max={75}
                  displayValue={`Age ${p.retirementAge} (${retireYear})`}
                  helperText={
                    yearsWorkingLeft === 0
                      ? 'Already retired — contributions set to £0'
                      : `${yearsWorkingLeft} working year${yearsWorkingLeft === 1 ? '' : 's'} remaining`
                  }
                  lockable
                  onChange={(v) => onUpdatePartner(p.id, { retirementAge: v })}
                />

                <SliderField
                  id={`plan-drawdown-${p.id}`}
                  ariaLabel="Pension drawdown start age"
                  label={
                    <>
                      <span>Pension drawdown start</span>
                      <InfoTooltip
                        title="Pension drawdown start age"
                        body="The earliest age this partner allows withdrawals from their private or workplace pension. You can retire earlier and bridge the gap with ISAs and cash savings."
                      />
                    </>
                  }
                  value={p.pensionDrawdownAge}
                  min={55}
                  max={75}
                  displayValue={`Age ${p.pensionDrawdownAge} (${drawdownYear})`}
                  helperText={
                    p.pensionDrawdownAge > p.retirementAge
                      ? `Bridge ${p.pensionDrawdownAge - p.retirementAge} yr(s) using ISAs & cash before tapping pension`
                      : `UK minimum pension access age (NMPA) for ${p.name}: ${nmpa}`
                  }
                  lockable
                  onChange={(v) => onUpdatePartner(p.id, { pensionDrawdownAge: v })}
                />

                {drawdownBeforeNmpa && (
                  <div className="flex items-start gap-2.5 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Normal Minimum Pension Age rises to <strong>57 from 6 April 2028</strong>. Most private pensions cannot be accessed until age {nmpa}.
                    </span>
                  </div>
                )}
              </div>

              {/* Annual Contributions Until Retirement */}
              <div className="border-t border-[#F2F4F7] pt-5 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#101828]">
                      <span>Annual contributions (until age {p.retirementAge})</span>
                      <InfoTooltip
                        title="Annual contributions"
                        body="Total amount added every working year until this partner retires. Figures stay fixed in nominal £ each year (they do not rise with inflation), respecting the £60,000 pension and £20,000 ISA allowances."
                      />
                    </h3>
                    <p className="text-xs text-[#667085] mt-0.5">
                      Fixed £/yr — not automatically increased with inflation.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#667085] tabular-nums shrink-0">
                    {formatGBP(p.annualPensionContrib + p.annualIsaContrib + p.annualCashContrib)}/yr total
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <NumberInput
                    label="Pension (gross/yr)"
                    value={p.annualPensionContrib}
                    prefix="£"
                    step={500}
                    helperText={overPenLimit ? 'Above £60k AA' : 'Incl. employer + relief'}
                    onChange={(v) => onUpdatePartner(p.id, { annualPensionContrib: v })}
                  />
                  <NumberInput
                    label="ISA (yr)"
                    value={p.annualIsaContrib}
                    prefix="£"
                    step={500}
                    helperText={overIsaLimit ? 'Above £20k limit' : 'Max £20,000/yr'}
                    onChange={(v) => onUpdatePartner(p.id, { annualIsaContrib: v })}
                  />
                  <NumberInput
                    label="Cash savings (yr)"
                    value={p.annualCashContrib}
                    prefix="£"
                    step={500}
                    helperText="Added each year"
                    onChange={(v) => onUpdatePartner(p.id, { annualCashContrib: v })}
                  />
                </div>
              </div>

              {/* UK State Pension Detail */}
              <div className="border-t border-[#F2F4F7] pt-5 space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#101828]">
                      <span>UK State Pension entitlement</span>
                      <InfoTooltip
                        title="UK State Pension entitlement"
                        body="You need at least 10 qualifying National Insurance years to receive anything, and 35 years for the full new State Pension. Income is paid gross and is taxable."
                      />
                    </h3>
                    <p className="text-xs text-[#667085] mt-0.5">{spa.ruleNote}</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#0F5A4B] tabular-nums">
                    {formatGBP(spAnnual)}/yr
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SliderField
                    ariaLabel="Qualifying NI years"
                    label={
                      <>
                        <span>Qualifying NI years</span>
                        <InfoTooltip
                          title="Qualifying NI years"
                          body="Each qualifying National Insurance year between 10 and 35 earns 1/35th of the full new State Pension. Check your forecast on gov.uk."
                        />
                      </>
                    }
                    value={p.qualifyingNiYears}
                    min={0}
                    max={35}
                    displayValue={`${p.qualifyingNiYears} / 35 yrs`}
                    helperText={
                      p.qualifyingNiYears < 10
                        ? 'Minimum 10 qualifying years required'
                        : `${Math.round((p.qualifyingNiYears / 35) * 100)}% of full new State Pension`
                    }
                    lockable
                    onChange={(v) => onUpdatePartner(p.id, { qualifyingNiYears: v })}
                  />
                  <SliderField
                    ariaLabel="Defer State Pension"
                    label={
                      <>
                        <span>Defer State Pension</span>
                        <InfoTooltip
                          title="Defer State Pension"
                          body="Delaying your claim beyond State Pension age increases payments by roughly 5.8% for every full year deferred (about 1% for every 9 weeks)."
                        />
                      </>
                    }
                    value={p.statePensionDeferYears}
                    min={0}
                    max={5}
                    displayValue={p.statePensionDeferYears === 0 ? 'None' : `+${p.statePensionDeferYears} yr`}
                    helperText={
                      p.statePensionDeferYears > 0
                        ? `Starts at ${spa.spaYear + p.statePensionDeferYears} (+${(p.statePensionDeferYears * 5.8).toFixed(1)}% boost)`
                        : 'Claim immediately at State Pension age'
                    }
                    lockable
                    onChange={(v) => onUpdatePartner(p.id, { statePensionDeferYears: v })}
                  />
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Household Tax, Spending & Economic Assumptions */}
      <section className="rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-6 space-y-6">
        <div className="border-b border-[#F2F4F7] pb-4">
          <h2 className="inline-flex items-center gap-1.5 text-base font-semibold text-[#101828]">
            <span>Tax, Spending & Economic Assumptions</span>
            <InfoTooltip
              title="Tax, Spending & Economic Assumptions"
              body="Shared household rules applied across your forecast, tax breakdown, historical simulations, and year-by-year ledger."
            />
          </h2>
          <p className="text-xs text-[#667085] mt-0.5">
            {(plan.settings.taxBandMode ?? 'indexed') === 'frozen'
              ? 'Tax bands are applied separately to each partner and kept frozen at 2026/27 nominal thresholds (fiscal drag).'
              : 'Tax bands are applied separately to each partner and indexed up with inflation each year.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467]">
              <span>UK Income Tax regime</span>
              <InfoTooltip
                title="UK Income Tax regime"
                body="Switches between England/Wales/NI bands (20%/40%/45%) and Scottish Income Tax bands (19%/20%/21%/42%/45%/48%). Personal Allowance taper above £100k applies to both."
              />
            </div>
            <SegmentedControl
              fullWidth
              options={[
                { value: 'ewni', label: 'England / Wales / NI' },
                { value: 'scotland', label: 'Scotland' },
              ]}
              value={plan.settings.taxRegion}
              onChange={(v) => onUpdateSettings({ taxRegion: v })}
            />
            <p className="text-[11px] text-[#667085]">
              {plan.settings.taxRegion === 'ewni'
                ? 'PA £12,570 · Basic 20% to £50,270 · Higher 40% · Additional 45%'
                : 'Scottish bands: 19% / 20% / 21% / 42% / 45% / 48%'}
            </p>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467]">
              <span>UK tax band indexation</span>
              <InfoTooltip
                title="UK tax band indexation"
                body="Indexed with CPI raises the £12,570 Personal Allowance and thresholds with inflation each year. Frozen keeps them fixed in nominal £ so taxes creep up over time (fiscal drag)."
              />
            </div>
            <SegmentedControl
              fullWidth
              options={[
                { value: 'indexed', label: 'Indexed with CPI' },
                { value: 'frozen', label: 'Frozen (fiscal drag)' },
              ]}
              value={plan.settings.taxBandMode ?? 'indexed'}
              onChange={(v) => onUpdateSettings({ taxBandMode: v })}
            />
            <p className="text-[11px] text-[#667085]">
              {(plan.settings.taxBandMode ?? 'indexed') === 'frozen'
                ? 'PA (£12,570) & thresholds stay fixed in £ — taxes rise as withdrawals inflate.'
                : 'PA (£12,570) & thresholds rise with inflation each year.'}
            </p>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467]">
              <span>25% tax-free cash (PCLS) method</span>
              <InfoTooltip
                title="25% tax-free cash (PCLS)"
                body="UFPLS takes 25% of every annual pension withdrawal tax-free and 75% taxable. Upfront lump sum moves 25% into Cash once when drawdown begins, making later withdrawals 100% taxable. Both are capped at £268,275 per partner."
              />
            </div>
            <SegmentedControl
              fullWidth
              options={[
                { value: 'ufpls', label: 'UFPLS (each year)' },
                { value: 'upfront', label: 'Upfront lump sum' },
              ]}
              value={plan.settings.lumpSumMode}
              onChange={(v) => onUpdateSettings({ lumpSumMode: v })}
            />
            <p className="text-[11px] text-[#667085]">
              Capped at £268,275 Lump Sum Allowance per partner.
            </p>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467]">
              <span>State Pension age policy</span>
              <InfoTooltip
                title="State Pension age policy"
                body="Current law sets State Pension age at 67 for those born from March 1961 onwards. Toggle Proposed rise (68) to stress-test retiring later for anyone born after April 1977."
              />
            </div>
            <SegmentedControl
              fullWidth
              options={[
                { value: 'legislated', label: 'Current law (67)' },
                { value: 'spa68', label: 'Proposed rise (68)' },
              ]}
              value={plan.settings.assumeProposedSpa68 ? 'spa68' : 'legislated'}
              onChange={(v) => onUpdateSettings({ assumeProposedSpa68: v === 'spa68' })}
            />
            <p className="text-[11px] text-[#667085]">
              Affects partners born after April 1977.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2">
          <SliderField
            ariaLabel="Inflation rate (CPI)"
            label={
              <>
                <span>Inflation rate (CPI)</span>
                <InfoTooltip
                  title="Inflation rate (CPI)"
                  body="Assumed annual price inflation. Your target income and State Pension rise at this rate each year, and the steady forecast converts your nominal return rates below into real purchasing power."
                />
              </>
            }
            value={plan.settings.inflationRatePct}
            min={0.5}
            max={6}
            step={0.1}
            displayValue={`${plan.settings.inflationRatePct.toFixed(1)}%`}
            helperText="Used for nominal projections"
            lockable
            onChange={(v) => onUpdateSettings({ inflationRatePct: v })}
          />
          <SliderField
            ariaLabel="Planning horizon"
            label={
              <>
                <span>Planning horizon</span>
                <InfoTooltip
                  title="Planning horizon"
                  body="The age the youngest partner must reach without running out of money for a historical simulation path to count as a success."
                />
              </>
            }
            value={plan.settings.horizonAge}
            min={85}
            max={105}
            displayValue={`Age ${plan.settings.horizonAge}`}
            helperText="Youngest partner's target age"
            lockable
            onChange={(v) => onUpdateSettings({ horizonAge: v })}
          />
          <SliderField
            ariaLabel="Late-life spending step"
            label={
              <>
                <span>Late-life spending step</span>
                <InfoTooltip
                  title="Late-life spending step"
                  body="Optional reduction in real spending later in retirement (e.g. 90% means spending 10% less after age 80). Set to 100% for flat inflation-adjusted spending."
                />
              </>
            }
            value={plan.settings.spendingStepDownPct}
            min={70}
            max={100}
            step={5}
            displayValue={`${plan.settings.spendingStepDownPct}%`}
            helperText={`From age ${plan.settings.spendingStepDownAge}+`}
            lockable
            onChange={(v) => onUpdateSettings({ spendingStepDownPct: v })}
          />
          <SliderField
            ariaLabel="Semi-retired spending"
            label={
              <>
                <span>Semi-retired spending</span>
                <InfoTooltip
                  title="Semi-retired spending"
                  body="Percentage of your full retirement target income drawn from savings during years when one partner has retired and the other is still working (e.g. 75% assumes remaining salary covers part of bills)."
                />
              </>
            }
            value={plan.settings.preRetirementBridgeIncome}
            min={0}
            max={100}
            step={5}
            displayValue={`${plan.settings.preRetirementBridgeIncome}%`}
            helperText="Target drawn while 1 partner works"
            lockable
            onChange={(v) => onUpdateSettings({ preRetirementBridgeIncome: v })}
          />
        </div>

        {(() => {
          const cpi = plan.settings.inflationRatePct;
          const legacyToNominal = (realPct: number) =>
            Number((((1 + realPct / 100) * (1 + cpi / 100) - 1) * 100).toFixed(2));
          const toAfterCpiPct = (nomPct: number) =>
            ((1 + nomPct / 100) / (1 + cpi / 100) - 1) * 100;

          const eqNom =
            plan.settings.deterministicEquityNominalPct ??
            legacyToNominal(plan.settings.deterministicEquityRealPct);
          const bdNom =
            plan.settings.deterministicBondNominalPct ??
            legacyToNominal(plan.settings.deterministicBondRealPct);
          const csNom =
            plan.settings.deterministicCashNominalPct ??
            legacyToNominal(plan.settings.deterministicCashRealPct);

          return (
            <div className="border-t border-[#F2F4F7] pt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <NumberInput
                label={
                  <>
                    <span>Full State Pension (£/yr)</span>
                    <InfoTooltip
                      title="Full State Pension"
                      body="Annual amount for someone with 35 qualifying NI years, shown in today’s £ (2026/27 baseline £12,547). Increases each year with inflation."
                    />
                  </>
                }
                value={plan.settings.fullStatePensionAnnual}
                prefix="£"
                step={100}
                onChange={(v) => onUpdateSettings({ fullStatePensionAnnual: v })}
              />
              <NumberInput
                label={
                  <>
                    <span>Equity return (%/yr)</span>
                    <InfoTooltip
                      title="Equity annual return"
                      body="Simple average annual return on shares before inflation (before account fees). Used only for the steady forecast line & ledger—Monte Carlo uses historical 1928–2024 market returns."
                    />
                  </>
                }
                value={eqNom}
                suffix="%"
                min={-5}
                max={15}
                step={0.25}
                helperText={`≈ ${toAfterCpiPct(eqNom).toFixed(1)}% after ${cpi.toFixed(1)}% inflation`}
                onChange={(v) => onUpdateSettings({ deterministicEquityNominalPct: v })}
              />
              <NumberInput
                label={
                  <>
                    <span>Bond return (%/yr)</span>
                    <InfoTooltip
                      title="Bond annual return"
                      body="Simple average annual return on gilts and fixed-income bonds before inflation. Used only for the steady forecast line & ledger."
                    />
                  </>
                }
                value={bdNom}
                suffix="%"
                min={-5}
                max={12}
                step={0.25}
                helperText={`≈ ${toAfterCpiPct(bdNom).toFixed(1)}% after ${cpi.toFixed(1)}% inflation`}
                onChange={(v) => onUpdateSettings({ deterministicBondNominalPct: v })}
              />
              <NumberInput
                label={
                  <>
                    <span>Cash interest rate (%/yr)</span>
                    <InfoTooltip
                      title="Cash savings interest rate"
                      body="The simple annual interest rate paid on your cash savings (like your bank's AER), before inflation. We automatically subtract inflation behind the scenes to show real purchasing power."
                    />
                  </>
                }
                value={csNom}
                suffix="%"
                min={0}
                max={10}
                step={0.25}
                helperText={`≈ ${toAfterCpiPct(csNom).toFixed(1)}% after ${cpi.toFixed(1)}% inflation`}
                onChange={(v) => onUpdateSettings({ deterministicCashNominalPct: v })}
              />
            </div>
          );
        })()}
      </section>
    </div>
  );
};
