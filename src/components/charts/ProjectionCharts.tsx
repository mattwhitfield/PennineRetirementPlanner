import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PercentilePoint, RetirementPlan, YearlyProjectionRow } from '../../types/plan';
import { calculateUKStatePensionAge, formatGBP } from '../../lib/ukFinance';

interface SharedChartProps {
  plan: RetirementPlan;
  showRealTerms: boolean;
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
  payload?: Record<string, number | string | null>;
}

const ChartTooltipFrame: React.FC<{
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div className="rounded-xl border border-[#E4E7EC] bg-white/95 p-3 shadow-lg backdrop-blur-sm min-w-[210px]">
    <div className="flex items-baseline justify-between gap-4 border-b border-[#F2F4F7] pb-1.5 mb-2">
      <span className="font-mono text-xs font-semibold text-[#101828] tabular-nums">{title}</span>
      {subtitle && <span className="text-[11px] text-[#667085] whitespace-nowrap">{subtitle}</span>}
    </div>
    <div className="space-y-1.5">{children}</div>
  </div>
);

const TooltipRow: React.FC<{ label: string; value: string; color?: string; emphasize?: boolean }> = ({
  label,
  value,
  color,
  emphasize,
}) => (
  <div className="flex items-center justify-between gap-4 text-xs">
    <span className="flex items-center gap-2 text-[#475467]">
      {color && (
        <span className="h-2 w-2 rounded-xs shrink-0" style={{ backgroundColor: color }} />
      )}
      <span>{label}</span>
    </span>
    <span
      className={`font-mono tabular-nums ${
        emphasize ? 'font-semibold text-[#101828]' : 'font-medium text-[#344054]'
      }`}
    >
      {value}
    </span>
  </div>
);

export const PortfolioFanChart: React.FC<
  SharedChartProps & { fanSeries: PercentilePoint[]; rows: YearlyProjectionRow[] }
> = ({ fanSeries, rows, plan, showRealTerms }) => {
  const isCouple = plan.settings.planningMode === 'couple';
  const spaA = calculateUKStatePensionAge(
    plan.partners.A.birthYear,
    plan.partners.A.birthMonth,
    plan.settings.assumeProposedSpa68
  );

  const data = useMemo(() => {
    return fanSeries.map((pt, idx) => {
      const factor = showRealTerms ? 1 : rows[idx]?.inflationFactor ?? 1;
      const p10 = pt.p10 * factor;
      const p25 = pt.p25 * factor;
      const p50 = pt.p50 * factor;
      const p75 = pt.p75 * factor;
      const p90 = pt.p90 * factor;
      const det = pt.deterministic * factor;
      return {
        year: pt.year,
        ageA: pt.ageA,
        ageB: pt.ageB,
        p10,
        band10_25: Math.max(0, p25 - p10),
        band25_75: Math.max(0, p75 - p25),
        band75_90: Math.max(0, p90 - p75),
        p25,
        p50,
        p75,
        p90,
        deterministic: det,
      };
    });
  }, [fanSeries, rows, showRealTerms]);

  const retireYearA = data.find((d) => d.ageA === plan.partners.A.retirementAge)?.year;
  const spaYearA = data.find((d) => d.ageA === spaA.ageYears)?.year;

  return (
    <div className="h-[300px] sm:h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 16, right: 12, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fontSize: 11, fill: '#667085', fontFamily: 'IBM Plex Mono' }}
            tickLine={false}
            axisLine={{ stroke: '#E4E7EC' }}
            minTickGap={28}
          />
          <YAxis
            tickFormatter={(v) => formatGBP(v, true)}
            tick={{ fontSize: 11, fill: '#667085', fontFamily: 'IBM Plex Mono' }}
            tickLine={false}
            axisLine={false}
            width={60}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as Record<string, number | null>;
              const ageLabel = isCouple && d.ageB !== null
                ? `${plan.partners.A.name} ${d.ageA} · ${plan.partners.B.name} ${d.ageB}`
                : `Age ${d.ageA}`;
              return (
                <ChartTooltipFrame title={String(d.year)} subtitle={ageLabel}>
                  <TooltipRow label="90th percentile" value={formatGBP(Number(d.p90))} color="#9FD3C7" />
                  <TooltipRow label="75th percentile" value={formatGBP(Number(d.p75))} color="#4B9D8B" />
                  <TooltipRow label="Median (50th)" value={formatGBP(Number(d.p50))} color="#0F5A4B" emphasize />
                  <TooltipRow label="25th percentile" value={formatGBP(Number(d.p25))} color="#4B9D8B" />
                  <TooltipRow label="10th (stress)" value={formatGBP(Number(d.p10))} color="#DC2626" />
                  <div className="border-t border-[#F2F4F7] pt-1.5 mt-1.5">
                    <TooltipRow label="Steady forecast" value={formatGBP(Number(d.deterministic))} color="#475467" />
                  </div>
                </ChartTooltipFrame>
              );
            }}
          />
          {retireYearA && (
            <ReferenceLine
              x={retireYearA}
              stroke="#667085"
              strokeDasharray="4 4"
              label={{
                value: `${plan.partners.A.name} retires`,
                position: 'insideTopRight',
                fill: '#475467',
                fontSize: 10,
                fontWeight: 500,
              }}
            />
          )}
          {spaYearA && (
            <ReferenceLine
              x={spaYearA}
              stroke="#0D9488"
              strokeDasharray="3 3"
              label={{
                value: 'State Pension',
                position: 'insideTopLeft',
                fill: '#0D9488',
                fontSize: 10,
                fontWeight: 500,
              }}
            />
          )}
          {/* Stacked areas forming clean 10-90 and 25-75 probability cones */}
          <Area type="monotone" dataKey="p10" stackId="fan" stroke="none" fill="transparent" isAnimationActive={false} />
          <Area type="monotone" dataKey="band10_25" stackId="fan" stroke="none" fill="#0F5A4B" fillOpacity={0.11} isAnimationActive={false} />
          <Area type="monotone" dataKey="band25_75" stackId="fan" stroke="none" fill="#0F5A4B" fillOpacity={0.22} isAnimationActive={false} />
          <Area type="monotone" dataKey="band75_90" stackId="fan" stroke="none" fill="#0F5A4B" fillOpacity={0.11} isAnimationActive={false} />
          <Line type="monotone" dataKey="p10" stroke="#DC2626" strokeWidth={1.5} strokeDasharray="3 3" dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="p50" stroke="#0F5A4B" strokeWidth={2.5} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="deterministic" stroke="#475467" strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};

export const IncomeMixChart: React.FC<
  SharedChartProps & { rows: YearlyProjectionRow[] }
> = ({ rows, plan, showRealTerms }) => {
  const isCouple = plan.settings.planningMode === 'couple';
  const data = useMemo(() => {
    return rows.map((r) => {
      const f = showRealTerms ? 1 : r.inflationFactor;
      return {
        year: r.year,
        ageA: r.ageA,
        ageB: r.ageB,
        statePension: (r.statePensionA + r.statePensionB) * f,
        pensionDraw: (r.drawPensionA + r.drawPensionB) * f,
        isaDraw: r.drawIsa * f,
        cashDraw: r.drawCash * f,
        taxPaid: r.taxPaidTotal * f,
        netAchieved: r.netIncomeAchieved * f,
        target: r.targetNetIncome * f,
      };
    });
  }, [rows, showRealTerms]);

  return (
    <div className="h-[300px] sm:h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 16, right: 12, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fontSize: 11, fill: '#667085', fontFamily: 'IBM Plex Mono' }}
            tickLine={false}
            axisLine={{ stroke: '#E4E7EC' }}
            minTickGap={28}
          />
          <YAxis
            tickFormatter={(v) => formatGBP(v, true)}
            tick={{ fontSize: 11, fill: '#667085', fontFamily: 'IBM Plex Mono' }}
            tickLine={false}
            axisLine={false}
            width={60}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const items = payload as readonly TooltipPayloadItem[];
              const d = items[0].payload as Record<string, number | null>;
              const ageLabel = isCouple && d.ageB !== null
                ? `${plan.partners.A.name} ${d.ageA} · ${plan.partners.B.name} ${d.ageB}`
                : `Age ${d.ageA}`;
              return (
                <ChartTooltipFrame title={String(d.year)} subtitle={ageLabel}>
                  <TooltipRow label="State Pension" value={formatGBP(Number(d.statePension))} color="#0D9488" />
                  <TooltipRow label="Pension drawdown" value={formatGBP(Number(d.pensionDraw))} color="#0F5A4B" />
                  <TooltipRow label="ISA (tax-free)" value={formatGBP(Number(d.isaDraw))} color="#2563EB" />
                  <TooltipRow label="Cash savings" value={formatGBP(Number(d.cashDraw))} color="#D97706" />
                  <div className="border-t border-[#F2F4F7] pt-1.5 mt-1.5 space-y-1">
                    <TooltipRow label="UK Income Tax" value={`-${formatGBP(Number(d.taxPaid))}`} color="#DC2626" />
                    <TooltipRow label="Net achieved" value={formatGBP(Number(d.netAchieved))} emphasize />
                    <TooltipRow label="Target net" value={formatGBP(Number(d.target))} color="#101828" />
                  </div>
                </ChartTooltipFrame>
              );
            }}
          />
          <Bar dataKey="statePension" stackId="inc" fill="#0D9488" isAnimationActive={false} />
          <Bar dataKey="pensionDraw" stackId="inc" fill="#0F5A4B" isAnimationActive={false} />
          <Bar dataKey="isaDraw" stackId="inc" fill="#2563EB" isAnimationActive={false} />
          <Bar dataKey="cashDraw" stackId="inc" fill="#D97706" isAnimationActive={false} radius={[2, 2, 0, 0]} />
          <Line
            type="stepAfter"
            dataKey="target"
            stroke="#101828"
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};

export const BalanceCompositionChart: React.FC<
  SharedChartProps & { rows: YearlyProjectionRow[] }
> = ({ rows, plan, showRealTerms }) => {
  const isCouple = plan.settings.planningMode === 'couple';
  const data = useMemo(() => {
    return rows.map((r) => {
      const f = showRealTerms ? 1 : r.inflationFactor;
      return {
        year: r.year,
        ageA: r.ageA,
        ageB: r.ageB,
        pension: (r.endingPensionA + r.endingPensionB) * f,
        isa: r.endingIsa * f,
        cash: r.endingCash * f,
        total: r.endingTotal * f,
      };
    });
  }, [rows, showRealTerms]);

  return (
    <div className="h-[300px] sm:h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 16, right: 12, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fontSize: 11, fill: '#667085', fontFamily: 'IBM Plex Mono' }}
            tickLine={false}
            axisLine={{ stroke: '#E4E7EC' }}
            minTickGap={28}
          />
          <YAxis
            tickFormatter={(v) => formatGBP(v, true)}
            tick={{ fontSize: 11, fill: '#667085', fontFamily: 'IBM Plex Mono' }}
            tickLine={false}
            axisLine={false}
            width={60}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as Record<string, number | null>;
              const ageLabel = isCouple && d.ageB !== null
                ? `${plan.partners.A.name} ${d.ageA} · ${plan.partners.B.name} ${d.ageB}`
                : `Age ${d.ageA}`;
              return (
                <ChartTooltipFrame title={String(d.year)} subtitle={ageLabel}>
                  <TooltipRow label="Pensions" value={formatGBP(Number(d.pension))} color="#0F5A4B" />
                  <TooltipRow label="ISAs" value={formatGBP(Number(d.isa))} color="#2563EB" />
                  <TooltipRow label="Cash savings" value={formatGBP(Number(d.cash))} color="#D97706" />
                  <div className="border-t border-[#F2F4F7] pt-1.5 mt-1.5">
                    <TooltipRow label="Total portfolio" value={formatGBP(Number(d.total))} emphasize />
                  </div>
                </ChartTooltipFrame>
              );
            }}
          />
          <Area type="monotone" dataKey="cash" stackId="bal" stroke="#D97706" fill="#D97706" fillOpacity={0.78} isAnimationActive={false} />
          <Area type="monotone" dataKey="isa" stackId="bal" stroke="#2563EB" fill="#2563EB" fillOpacity={0.78} isAnimationActive={false} />
          <Area type="monotone" dataKey="pension" stackId="bal" stroke="#0F5A4B" fill="#0F5A4B" fillOpacity={0.85} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
