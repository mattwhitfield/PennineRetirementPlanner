import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { AccountItem, AccountType, OwnerId, RetirementPlan, SimulationSummary } from '../../types/plan';
import { formatGBP, formatPct } from '../../lib/ukFinance';
import { NumberInput, SegmentedControl } from '../ui/Controls';

interface AccountsViewProps {
  plan: RetirementPlan;
  summary: SimulationSummary;
  onAddAccount: (acc: Omit<AccountItem, 'id'>) => void;
  onUpdateAccount: (id: string, patch: Partial<AccountItem>) => void;
  onDeleteAccount: (id: string) => void;
}

const TYPE_LABELS: Record<AccountType, string> = {
  pension: 'Pension',
  isa: 'ISA',
  cash: 'Cash Savings',
};

export const AccountsView: React.FC<AccountsViewProps> = ({
  plan,
  summary,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
}) => {
  const [filterType, setFilterType] = useState<'all' | AccountType>('all');
  const [editing, setEditing] = useState<AccountItem | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [draft, setDraft] = useState<Omit<AccountItem, 'id'>>({
    name: '',
    type: 'pension',
    owner: 'A',
    balance: 25000,
    equityPct: 75,
    bondPct: 20,
    cashPct: 5,
    annualFeePct: 0.4,
  });

  const isCouple = plan.settings.planningMode === 'couple';

  const visibleAccounts = useMemo(() => {
    return plan.accounts.filter((a) => {
      if (!isCouple && a.owner === 'B') return false;
      if (filterType !== 'all' && a.type !== filterType) return false;
      return true;
    });
  }, [plan.accounts, filterType, isCouple]);

  const ownerLabel = (owner: OwnerId) => {
    if (owner === 'joint') return 'Joint';
    return owner === 'A' ? plan.partners.A.name : plan.partners.B.name;
  };

  const openCreate = () => {
    setIsCreating(true);
    setEditing(null);
    setDraft({
      name: '',
      type: 'isa',
      owner: 'A',
      balance: 20000,
      equityPct: 80,
      bondPct: 15,
      cashPct: 5,
      annualFeePct: 0.35,
    });
  };

  const openEdit = (acc: AccountItem) => {
    setIsCreating(false);
    setEditing(acc);
    setDraft({
      name: acc.name,
      type: acc.type,
      owner: acc.owner,
      balance: acc.balance,
      equityPct: acc.equityPct,
      bondPct: acc.bondPct,
      cashPct: acc.cashPct,
      annualFeePct: acc.annualFeePct,
    });
  };

  const closeModal = () => {
    setIsCreating(false);
    setEditing(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draft.name.trim() || `${ownerLabel(draft.owner)} ${TYPE_LABELS[draft.type]}`;
    const totalMix = draft.equityPct + draft.bondPct + draft.cashPct;
    const safeMix =
      totalMix > 0
        ? {
            equityPct: Math.round((draft.equityPct / totalMix) * 100),
            bondPct: Math.round((draft.bondPct / totalMix) * 100),
            cashPct: Math.max(
              0,
              100 -
                Math.round((draft.equityPct / totalMix) * 100) -
                Math.round((draft.bondPct / totalMix) * 100)
            ),
          }
        : { equityPct: 0, bondPct: 0, cashPct: 100 };

    if (isCreating) {
      onAddAccount({ ...draft, ...safeMix, name: cleanedName });
    } else if (editing) {
      onUpdateAccount(editing.id, { ...draft, ...safeMix, name: cleanedName });
    }
    closeModal();
  };

  const totalStart = Math.max(1, summary.startingPortfolio);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[#101828]">
            Money Sources
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            Manage pension pots, Stocks & Shares ISAs, Cash ISAs, and savings accounts with custom asset mixes and fees.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] rounded-lg bg-[#0F5A4B] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0B463A] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add account</span>
        </button>
      </div>

      {/* Wrapper Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        <div className="md:col-span-7 grid grid-cols-3 gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <div>
            <div className="text-xs font-medium text-[#667085]">Pensions</div>
            <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold text-[#101828] tabular-nums">
              {formatGBP(summary.startingPensionTotal, true)}
            </div>
            <div className="mt-0.5 text-xs text-[#667085] tabular-nums">
              {formatPct((summary.startingPensionTotal / totalStart) * 100, 0)} of total
            </div>
          </div>
          <div className="border-l border-[#F2F4F7] pl-4">
            <div className="text-xs font-medium text-[#667085]">ISAs</div>
            <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold text-[#101828] tabular-nums">
              {formatGBP(summary.startingIsaTotal, true)}
            </div>
            <div className="mt-0.5 text-xs text-[#667085] tabular-nums">
              {formatPct((summary.startingIsaTotal / totalStart) * 100, 0)} tax-free
            </div>
          </div>
          <div className="border-l border-[#F2F4F7] pl-4">
            <div className="text-xs font-medium text-[#667085]">Cash</div>
            <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold text-[#101828] tabular-nums">
              {formatGBP(summary.startingCashTotal, true)}
            </div>
            <div className="mt-0.5 text-xs text-[#667085] tabular-nums">
              {formatPct((summary.startingCashTotal / totalStart) * 100, 0)} accessible
            </div>
          </div>
        </div>

        <div className="md:col-span-5 rounded-2xl border border-[#E4E7EC] bg-white p-5 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs font-medium text-[#667085]">Blended asset allocation</span>
            <span className="font-mono text-xs text-[#475467] tabular-nums">
              Avg fee {formatPct(summary.weightedFeePct, 2)}
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F2F4F7]">
            <div
              className="bg-[#0F5A4B] transition-all"
              style={{ width: `${summary.weightedEquityPct}%` }}
            />
            <div
              className="bg-[#2563EB] transition-all"
              style={{ width: `${summary.weightedBondPct}%` }}
            />
            <div
              className="bg-[#D97706] transition-all"
              style={{ width: `${summary.weightedCashPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-[#475467] tabular-nums">
            <span>Equities {Math.round(summary.weightedEquityPct)}%</span>
            <span>Bonds {Math.round(summary.weightedBondPct)}%</span>
            <span>Cash {Math.round(summary.weightedCashPct)}%</span>
          </div>
        </div>
      </div>

      {/* Filter Bar & Account Rows */}
      <div className="rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
        <div className="p-4 sm:px-6 border-b border-[#F2F4F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SegmentedControl
            options={[
              { value: 'all', label: 'All Accounts' },
              { value: 'pension', label: 'Pensions' },
              { value: 'isa', label: 'ISAs' },
              { value: 'cash', label: 'Cash' },
            ]}
            value={filterType}
            onChange={setFilterType}
          />
          <span className="font-mono text-xs text-[#667085] tabular-nums">
            {visibleAccounts.length} account{visibleAccounts.length === 1 ? '' : 's'} ·{' '}
            {formatGBP(visibleAccounts.reduce((s, a) => s + a.balance, 0))}
          </span>
        </div>

        {visibleAccounts.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#344054]">No accounts in this category yet.</p>
            <button
              type="button"
              onClick={openCreate}
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#0F5A4B] hover:underline cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Add your first account
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#F2F4F7]">
            {visibleAccounts.map((acc) => (
              <div
                key={acc.id}
                className="px-4 sm:px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#F9FAFB] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#101828] truncate">{acc.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#667085]">
                    <span>{TYPE_LABELS[acc.type]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ownerLabel(acc.owner)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {acc.equityPct}% eq / {acc.bondPct}% bd / {acc.cashPct}% cash
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{acc.annualFeePct.toFixed(2)}% fee</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-sm sm:text-base font-semibold text-[#101828] tabular-nums">
                      {formatGBP(acc.balance)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    aria-label={`Edit ${acc.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#667085] hover:bg-[#EAECF0] hover:text-[#101828] transition-colors cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAccount(acc.id)}
                    aria-label={`Delete ${acc.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#667085] hover:bg-red-50 hover:text-[#DC2626] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Account Bottom Sheet (Mobile) / Modal (Desktop) */}
      {(isCreating || editing) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#D0D5DD] sm:hidden" />
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-semibold text-[#101828]">
                {isCreating ? 'Add Account' : 'Edit Account'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#667085] hover:bg-[#F2F4F7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#475467]">Account name</span>
                <input
                  type="text"
                  value={draft.name}
                  placeholder="e.g. Vanguard SIPP or Nationwide ISA"
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm text-[#101828] outline-none focus:border-[#0F5A4B] focus:ring-2 focus:ring-[#0F5A4B]/15"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#475467]">Wrapper type</span>
                  <select
                    value={draft.type}
                    onChange={(e) => {
                      const nextType = e.target.value as AccountType;
                      setDraft({
                        ...draft,
                        type: nextType,
                        equityPct: nextType === 'cash' ? 0 : draft.equityPct || 75,
                        bondPct: nextType === 'cash' ? 0 : draft.bondPct || 20,
                        cashPct: nextType === 'cash' ? 100 : draft.cashPct,
                        annualFeePct: nextType === 'cash' ? 0 : draft.annualFeePct || 0.35,
                      });
                    }}
                    className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm text-[#101828] outline-none focus:border-[#0F5A4B] cursor-pointer"
                  >
                    <option value="pension">Pension (SIPP / Workplace)</option>
                    <option value="isa">ISA (Tax-free)</option>
                    <option value="cash">Cash Savings</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#475467]">Owner</span>
                  <select
                    value={draft.owner}
                    onChange={(e) => setDraft({ ...draft, owner: e.target.value as OwnerId })}
                    className="w-full min-h-[42px] rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm text-[#101828] outline-none focus:border-[#0F5A4B] cursor-pointer"
                  >
                    <option value="A">{plan.partners.A.name}</option>
                    {isCouple && <option value="B">{plan.partners.B.name}</option>}
                    {draft.type !== 'pension' && <option value="joint">Joint</option>}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <NumberInput
                  label="Current balance"
                  value={draft.balance}
                  prefix="£"
                  step={1000}
                  onChange={(v) => setDraft({ ...draft, balance: v })}
                />
                <NumberInput
                  label="Annual platform/fund fee"
                  value={draft.annualFeePct}
                  suffix="%"
                  min={0}
                  max={3}
                  step={0.05}
                  onChange={(v) => setDraft({ ...draft, annualFeePct: v })}
                />
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1">
                <NumberInput
                  label="Equities %"
                  value={draft.equityPct}
                  suffix="%"
                  min={0}
                  max={100}
                  step={5}
                  onChange={(v) => setDraft({ ...draft, equityPct: v })}
                />
                <NumberInput
                  label="Bonds %"
                  value={draft.bondPct}
                  suffix="%"
                  min={0}
                  max={100}
                  step={5}
                  onChange={(v) => setDraft({ ...draft, bondPct: v })}
                />
                <NumberInput
                  label="Cash %"
                  value={draft.cashPct}
                  suffix="%"
                  min={0}
                  max={100}
                  step={5}
                  onChange={(v) => setDraft({ ...draft, cashPct: v })}
                />
              </div>
              <p className="text-[11px] text-[#667085]">
                Allocations are automatically normalised to 100% on save.
              </p>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={closeModal}
                className="flex-1 min-h-[44px] rounded-xl border border-[#D0D5DD] bg-white px-4 text-sm font-medium text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#0F5A4B] px-4 text-sm font-medium text-white hover:bg-[#0B463A] cursor-pointer"
              >
                {isCreating ? 'Add account' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
