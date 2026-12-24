import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BookmarkPlus, Check, Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { RetirementPlan, SavedScenario, WithdrawalStrategyId } from '../../types/plan';
import { compareWithdrawalStrategies } from '../../lib/simulation';
import { formatGBP, formatPct } from '../../lib/ukFinance';
import { SliderField } from '../ui/Controls';

interface StrategiesViewProps {
  plan: RetirementPlan;
  savedScenarios: SavedScenario[];
  onSelectStrategy: (id: WithdrawalStrategyId) => void;
  onUpdateSettings: (patch: Partial<RetirementPlan['settings']>) => void;
  onSaveScenario: () => void;
  onLoadScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (id: string) => void;
  onExportScenario: (scenario: SavedScenario) => void;
  onExportAll: () => void;
  onImportBackup: () => void;
}

export const StrategiesView: React.FC<StrategiesViewProps> = ({
  plan,
  savedScenarios,
  onSelectStrategy,
  onUpdateSettings,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
  onExportScenario,
  onExportAll,
  onImportBackup,
}) => {
  const comparison = useMemo(() => compareWithdrawalStrategies(plan), [plan]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#101828]">
            Withdrawal Strategies
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            Test how drawdown order, tax-band splitting, and dynamic guardrails change portfolio longevity across 150 shared historical paths.
          </p>
        </div>

        {(plan.settings.withdrawalStrategy === 'fixed-4pct' ||
          plan.settings.withdrawalStrategy === 'guardrails') && (
          <div className="w-full sm:w-64 rounded-xl border border-[#E4E7EC] bg-white px-4 py-3">
            <SliderField
              label="Baseline withdrawal rate"
              value={plan.settings.fixedWithdrawalRatePct}
              min={2.5}
              max={6}
              step={0.25}
              displayValue={`${plan.settings.fixedWithdrawalRatePct.toFixed(2)}%`}
              lockable
              onChange={(v) => onUpdateSettings({ fixedWithdrawalRatePct: v })}
            />
          </div>
        )}
      </div>

      {/* Side-by-Side Comparison Chart */}
      <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[#101828]">
          Success Probability by Strategy
        </h2>
        <p className="text-xs text-[#667085] mt-0.5 mb-4">
          All strategies tested identically on the same historical return sequences from 1928–2024.
        </p>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={comparison}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#EAECF0" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: '#667085', fontFamily: 'IBM Plex Mono' }}
                axisLine={{ stroke: '#E4E7EC' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="shortName"
                width={110}
                tick={{ fontSize: 12, fill: '#344054', fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#F9FAFB' }}
                formatter={(value: unknown) => [`${Number(value).toFixed(1)}%`, 'Success rate']}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #E4E7EC',
                  boxShadow: '0 8px 20px rgba(16,24,40,0.08)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="successRatePct" radius={[0, 6, 6, 0]} barSize={22} isAnimationActive={false}>
                {comparison.map((item) => (
                  <Cell
                    key={item.id}
                    fill={item.id === plan.settings.withdrawalStrategy ? '#0F5A4B' : '#94A3B8'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive Strategy Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
        {comparison.map((item) => {
          const active = item.id === plan.settings.withdrawalStrategy;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectStrategy(item.id)}
              className={`text-left rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer ${
                active
                  ? 'border-[#0F5A4B] bg-[#EFF8F6]/60 ring-1 ring-[#0F5A4B]'
                  : 'border-[#E4E7EC] bg-white hover:border-[#98A2B3]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[#101828]">{item.name}</h3>
                  {active && (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0F5A4B] text-white shrink-0">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#475467]">{item.description}</p>
              </div>

              <div className="border-t border-[#E4E7EC]/80 pt-3 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-[#667085]">Success</div>
                  <div className="mt-0.5 font-mono font-semibold text-[#101828] tabular-nums">
                    {formatPct(item.successRatePct, 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[#667085]">Lifetime tax</div>
                  <div className="mt-0.5 font-mono font-semibold text-[#101828] tabular-nums">
                    {formatGBP(item.totalTaxPaidReal, true)}
                  </div>
                </div>
                <div>
                  <div className="text-[#667085]">Estate</div>
                  <div className="mt-0.5 font-mono font-semibold text-[#101828] tabular-nums">
                    {formatGBP(item.medianFinalEstateReal, true)}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Saved Scenarios Comparison */}
      <div className="rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#F2F4F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#101828]">Saved Scenarios</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Stored locally on your device for instant side-by-side comparison.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onImportBackup}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import</span>
            </button>
            {savedScenarios.length > 0 && (
              <button
                type="button"
                onClick={onExportAll}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-xs font-medium text-[#344054] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export all</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSaveScenario}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg border border-[#0F5A4B] bg-[#EFF8F6] px-3.5 text-xs font-medium text-[#0F5A4B] hover:bg-[#D6EDE8] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save current plan</span>
            </button>
          </div>
        </div>

        {savedScenarios.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#667085]">
            No saved snapshots yet. Adjust your retirement age, contributions, or target income and save a snapshot to compare options.
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F9FAFB] text-[#667085] border-b border-[#F2F4F7]">
                <tr>
                  <th className="py-3 px-4 sm:px-6 font-medium">Scenario</th>
                  <th className="py-3 px-3 font-medium text-right">Target net</th>
                  <th className="py-3 px-3 font-medium text-right">Success</th>
                  <th className="py-3 px-3 font-medium text-right">Median estate</th>
                  <th className="py-3 px-3 font-medium text-right">Lifetime tax</th>
                  <th className="py-3 px-4 sm:px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4F7]">
                {savedScenarios.map((sc) => (
                  <tr key={sc.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3.5 px-4 sm:px-6">
                      <div className="font-semibold text-[#101828]">{sc.name}</div>
                      <div className="text-[11px] text-[#667085] mt-0.5">{sc.savedAt}</div>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#344054]">
                      {formatGBP(sc.summary.targetNetIncome)}/yr
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums text-[#101828]">
                      {formatPct(sc.summary.successRate, 0)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#344054]">
                      {formatGBP(sc.summary.medianFinalEstateReal, true)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-[#344054]">
                      {formatGBP(sc.summary.totalTaxPaidReal, true)}
                    </td>
                    <td className="py-3.5 px-4 sm:px-6 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onLoadScenario(sc)}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#0F5A4B] hover:bg-[#EFF8F6] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Load</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportScenario(sc)}
                          aria-label={`Export ${sc.name}`}
                          title="Export plan JSON"
                          className="rounded-md p-1.5 text-[#667085] hover:bg-[#EFF8F6] hover:text-[#0F5A4B] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteScenario(sc.id)}
                          aria-label={`Delete ${sc.name}`}
                          title="Delete plan"
                          className="rounded-md p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
