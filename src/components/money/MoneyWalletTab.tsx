import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Landmark,
  Plus,
  SlidersHorizontal,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatDateLabel, todayIso } from '../../core/calendar';
import {
  CURRENCY_META,
  computeAccountBalances,
  convertCurrencyAmount,
  formatCurrencyAmount,
} from '../../core/planner';
import {
  isPrivacyModeEnabled,
  maskMoneyDisplay,
  MONEY_SEMANTIC_PALETTE,
  type MoneyOverviewMetrics,
} from '../../core/moneyEngine';
import type { CurrencyCode, FinancialAccount } from '../../schema/dayline';
import { useDayline } from '../../state/DaylineContext';

interface MoneyWalletTabProps {
  metrics: MoneyOverviewMetrics;
}

export const MoneyWalletTab: React.FC<MoneyWalletTabProps> = ({ metrics }) => {
  const {
    store,
    openDetail,
    openQuickAddWithDefaults,
    createFinancialAccount,
    updateFinancialAccount,
    deleteFinancialAccount,
    addMoneyEntry,
  } = useDayline();

  const [showAddAccount, setShowAddAccount] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<FinancialAccount['accountType']>('bank');
  const [customTypeLabel, setCustomTypeLabel] = useState('');
  const [accCurrency, setAccCurrency] = useState<CurrencyCode>(
    store?.moneySettings.currency ?? 'USD'
  );
  const [accInitialBalance, setAccInitialBalance] = useState('0');
  const [accReservedAmount, setAccReservedAmount] = useState('0');
  const [accColor, setAccColor] = useState(MONEY_SEMANTIC_PALETTE[0]);

  const [adjustingAccId, setAdjustingAccId] = useState<string | null>(null);
  const [adjustTargetBalance, setAdjustTargetBalance] = useState('');
  const [adjustNote, setAdjustNote] = useState('');

  const [expandedHistoryAccId, setExpandedHistoryAccId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const balances = useMemo(() => {
    if (!store) return [];
    return computeAccountBalances(
      store.financialAccounts,
      store.moneyEntries,
      store.moneySettings.currency,
      store.moneySettings.exchangeRates
    );
  }, [store]);

  if (!store) return null;

  const lang = store.preferences.language;
  const isFa = lang === 'fa';
  const digits = store.preferences.digitStyle;
  const calSys = store.preferences.primaryCalendar;
  const settings = store.moneySettings;
  const repCur = metrics.reportingCurrency;
  const privacyOn = isPrivacyModeEnabled(settings);

  const fmtAmt = (amt: number, cur: CurrencyCode = repCur) =>
    maskMoneyDisplay(formatCurrencyAmount(amt, cur, digits, lang), settings, 'balance');

  const activeItems = balances.filter((b) => !b.account.archivedAt);
  const archivedItems = balances.filter((b) => Boolean(b.account.archivedAt));

  // Linked goal reserves per account
  const goalReservedByAcc = new Map<string, number>();
  for (const g of store.savingsGoals) {
    if (g.deletedAt || !g.accountId) continue;
    const acc = store.financialAccounts.find((a) => a.id === g.accountId);
    if (!acc) continue;
    const conv = convertCurrencyAmount(g.currentAmount, g.currency, acc.currency, settings.exchangeRates);
    goalReservedByAcc.set(acc.id, (goalReservedByAcc.get(acc.id) ?? 0) + conv);
  }

  const handleBalanceAdjustment = (acc: FinancialAccount, currentBalance: number) => {
    const desired = Number(adjustTargetBalance);
    if (!Number.isFinite(desired)) return;
    const diff = Math.round((desired - currentBalance) * 100) / 100;
    if (Math.abs(diff) < 0.01) {
      setAdjustingAccId(null);
      return;
    }
    addMoneyEntry({
      kind: 'adjustment',
      title: adjustNote.trim() || (isFa ? `تعدیل موجودی ${acc.name}` : `Balance adjustment (${acc.name})`),
      amount: Math.abs(diff),
      currency: acc.currency,
      category: 'Adjustment',
      date: todayIso(),
      dueDate: null,
      confirmed: true,
      accountId: acc.id,
      toAccountId: null,
      projectId: null,
      adjustmentDirection: diff >= 0 ? 'credit' : 'debit',
      tagIds: [],
      receiptDataUrl: null,
      receiptName: null,
      recurringMonthly: false,
    });
    setAdjustingAccId(null);
    setAdjustTargetBalance('');
    setAdjustNote('');
  };

  return (
    <div className="space-y-4" data-testid="money-wallet-tab">
      {/* Wallet Overview Strip (Physical Balance vs Virtual Reserves) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
          <div className="text-xs text-[var(--dl-ink-muted)]">
            {isFa ? 'مجموع موجودی حساب‌ها' : 'Total Account Assets'}
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num tabular-nums text-[var(--dl-ink)]">
            {fmtAmt(metrics.totalBalance)}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
          <div className="text-xs text-[var(--dl-ink-muted)]">
            {isFa ? 'منابع رزروشده (اهداف / اختصاصی)' : 'Virtual Reserves'}
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num tabular-nums text-[var(--dl-primary-text)]">
            {fmtAmt(metrics.reservedFunds)}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4">
          <div className="text-xs text-[var(--dl-ink-muted)]">
            {isFa ? 'نقدینگی آزاد تخصیص‌نیافته' : 'Unallocated Liquid'}
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num tabular-nums text-emerald-600 dark:text-emerald-400">
            {fmtAmt(Math.max(0, metrics.liquidBalance - metrics.reservedFunds))}
          </div>
        </div>
      </section>

      {/* Action Buttons Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="wallet-add-account-toggle"
            onClick={() => setShowAddAccount((v) => !v)}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isFa ? 'حساب جدید' : 'New Account'}</span>
          </button>

          {activeItems.length >= 2 && (
            <button
              type="button"
              onClick={() => openQuickAddWithDefaults({ defaultType: 'expense', moneyMode: 'transfer' })}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface)] text-xs font-semibold text-[var(--dl-ink)] inline-flex items-center gap-1.5 hover:border-[var(--dl-brand)]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--dl-brand)]" />
              <span>{isFa ? 'انتقال بین حساب‌ها' : 'Transfer Funds'}</span>
            </button>
          )}
        </div>

        {archivedItems.length > 0 && (
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="text-xs font-medium text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
          >
            {showArchived
              ? isFa ? 'مخفی کردن بایگانی' : 'Hide archived'
              : `${isFa ? 'حساب‌های بایگانی‌شده' : 'Archived accounts'} (${archivedItems.length})`}
          </button>
        )}
      </div>

      {/* Create New Account Panel */}
      {showAddAccount && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!accName.trim()) return;
            createFinancialAccount({
              name: accName.trim(),
              accountType: accType,
              customTypeLabel: customTypeLabel.trim() || null,
              currency: accCurrency,
              initialBalance: Number(accInitialBalance) || 0,
              reservedAmount: Math.max(0, Number(accReservedAmount) || 0),
              color: accColor,
              archivedAt: null,
            });
            setAccName('');
            setCustomTypeLabel('');
            setAccInitialBalance('0');
            setAccReservedAmount('0');
            setShowAddAccount(false);
          }}
          className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
        >
          <input
            type="text"
            value={accName}
            onChange={(e) => setAccName(e.target.value)}
            placeholder={isFa ? 'نام حساب (مثلاً کارت ملت، نقدی)...' : 'Account name (e.g. Checking, Cash)...'}
            className="sm:col-span-4 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs text-[var(--dl-ink)]"
          />
          <select
            value={accType}
            onChange={(e) => setAccType(e.target.value as FinancialAccount['accountType'])}
            className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs text-[var(--dl-ink)]"
          >
            <option value="bank">{isFa ? 'بانکی' : 'Bank'}</option>
            <option value="card">{isFa ? 'کارت' : 'Card'}</option>
            <option value="cash">{isFa ? 'نقدی' : 'Cash'}</option>
            <option value="savings">{isFa ? 'پس‌انداز' : 'Savings'}</option>
            <option value="investment">{isFa ? 'سرمایه‌گذاری' : 'Investment'}</option>
          </select>
          <select
            value={accCurrency}
            onChange={(e) => setAccCurrency(e.target.value as CurrencyCode)}
            className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2 text-xs text-[var(--dl-ink)]"
          >
            {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="number"
            step="any"
            value={accInitialBalance}
            onChange={(e) => setAccInitialBalance(e.target.value)}
            placeholder={isFa ? 'موجودی اولیه' : 'Starting bal.'}
            className="sm:col-span-2 min-h-[38px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-2.5 text-xs font-mono-num text-[var(--dl-ink)]"
          />
          <button
            type="submit"
            className="sm:col-span-2 min-h-[38px] rounded-xl bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
          >
            {isFa ? 'ایجاد' : 'Create'}
          </button>

          <input
            type="text"
            value={customTypeLabel}
            onChange={(e) => setCustomTypeLabel(e.target.value)}
            placeholder={isFa ? 'برچسب نوع سفارشی (اختیاری)' : 'Custom type label (optional)'}
            className="sm:col-span-5 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs"
          />
          <input
            type="number"
            min={0}
            step="any"
            value={accReservedAmount}
            onChange={(e) => setAccReservedAmount(e.target.value)}
            placeholder={isFa ? 'مبلغ رزرو مجازی (اختیاری)' : 'Virtual reserve amount'}
            className="sm:col-span-4 min-h-[36px] rounded-xl border border-[var(--dl-border)] bg-[var(--dl-surface-subtle)] px-3 text-xs font-mono-num"
          />
          <div className="sm:col-span-3 flex items-center gap-1.5">
            {MONEY_SEMANTIC_PALETTE.slice(0, 5).map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setAccColor(col)}
                className={`w-6 h-6 rounded-full border-2 ${accColor === col ? 'border-[var(--dl-ink)]' : 'border-transparent'}`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
        </form>
      )}

      {/* Active Accounts Cards */}
      {activeItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-8 text-center space-y-2">
          <Wallet className="w-8 h-8 text-[var(--dl-ink-subtle)] mx-auto" />
          <div className="text-sm font-semibold text-[var(--dl-ink)]">
            {isFa ? 'هنوز حسابی اضافه نکرده‌اید' : 'No accounts in your wallet yet'}
          </div>
          <p className="text-xs text-[var(--dl-ink-muted)]">
            {isFa
              ? 'حساب بانکی، کارت یا کیف نقدی خود را برای ردیابی دقیق دارایی‌ها و انتقال‌ها اضافه کنید.'
              : 'Add bank, card, cash, or savings accounts to track real balances and transfers.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {activeItems.map(({ account, balance, inflow, outflow }) => {
            const linkedGoalsRes = goalReservedByAcc.get(account.id) ?? 0;
            const totalAccReserve = Math.max(account.reservedAmount ?? 0, linkedGoalsRes);
            const unreservedAcc = balance - totalAccReserve;
            const isHistoryOpen = expandedHistoryAccId === account.id;
            const accEntries = store.moneyEntries
              .filter((e) => !e.deletedAt && (e.accountId === account.id || e.toAccountId === account.id))
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 10);

            return (
              <section
                key={account.id}
                data-testid={`wallet-account-${account.id}`}
                className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: account.color || '#193B60' }}
                    >
                      <Landmark className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--dl-ink)] truncate">
                        {account.name}
                      </div>
                      <div className="text-[11px] text-[var(--dl-ink-muted)]">
                        {account.customTypeLabel || account.accountType} · {account.currency}
                      </div>
                    </div>
                  </div>

                  <div className="text-end">
                    <div className="text-lg font-bold font-mono-num tabular-nums text-[var(--dl-ink)]">
                      {fmtAmt(balance, account.currency)}
                    </div>
                    <div className="text-[11px] font-mono-num tabular-nums text-[var(--dl-ink-muted)]">
                      {totalAccReserve > 0
                        ? `${isFa ? 'رزرو:' : 'Reserved:'} ${fmtAmt(totalAccReserve, account.currency)} · ${isFa ? 'آزاد:' : 'Free:'} ${fmtAmt(unreservedAcc, account.currency)}`
                        : `+${fmtAmt(inflow, account.currency)} / −${fmtAmt(outflow, account.currency)}`}
                    </div>
                  </div>
                </div>

                {/* Balance Adjustment Form */}
                {adjustingAccId === account.id && (
                  <div className="rounded-xl border border-[var(--dl-border-soft)] bg-[var(--dl-surface-subtle)] p-3 space-y-2">
                    <div className="text-xs font-semibold text-[var(--dl-ink)]">
                      {isFa
                        ? 'تطبیق موجودی واقعی (بدون ثبت به‌عنوان درآمد یا هزینه)'
                        : 'Adjust Balance (does not count as income or expense)'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="number"
                        step="any"
                        value={adjustTargetBalance}
                        onChange={(e) => setAdjustTargetBalance(e.target.value)}
                        placeholder={String(balance)}
                        className="sm:col-span-4 min-h-[34px] rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs font-mono-num"
                      />
                      <input
                        type="text"
                        value={adjustNote}
                        onChange={(e) => setAdjustNote(e.target.value)}
                        placeholder={isFa ? 'علت تعدیل...' : 'Reason / reconciliation note...'}
                        className="sm:col-span-5 min-h-[34px] rounded-lg border border-[var(--dl-border)] bg-[var(--dl-surface)] px-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleBalanceAdjustment(account, balance)}
                        className="sm:col-span-3 min-h-[34px] rounded-lg bg-[var(--dl-accent)] text-[var(--dl-accent-ink)] text-xs font-semibold"
                      >
                        {isFa ? 'اعمال تعدیل' : 'Apply'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Card Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--dl-border-soft)] text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (adjustingAccId === account.id) {
                          setAdjustingAccId(null);
                        } else {
                          setAdjustingAccId(account.id);
                          setAdjustTargetBalance(String(balance));
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[var(--dl-primary-text)] font-semibold hover:underline"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>{isFa ? 'تنظیم موجودی' : 'Adjust balance'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openQuickAddWithDefaults({
                          defaultType: 'expense',
                          moneyMode: 'transfer',
                          moneyAccountId: account.id,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>{isFa ? 'انتقال' : 'Transfer'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedHistoryAccId(isHistoryOpen ? null : account.id)}
                      className="inline-flex items-center gap-1 text-[var(--dl-ink-muted)] hover:text-[var(--dl-ink)]"
                    >
                      <span>{isFa ? 'تاریخچه' : 'History'}</span>
                      {isHistoryOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateFinancialAccount(account.id, { archivedAt: new Date().toISOString() })}
                      aria-label={`Archive ${account.name}`}
                      className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-ink)] p-1"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFinancialAccount(account.id)}
                      aria-label={`Delete ${account.name}`}
                      className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expandable Per-Account History */}
                {isHistoryOpen && (
                  <div className="pt-2 space-y-1.5 border-t border-[var(--dl-border-soft)]">
                    {accEntries.length === 0 ? (
                      <p className="text-[11px] text-[var(--dl-ink-muted)]">
                        {isFa ? 'تراکنشی برای این حساب ثبت نشده است.' : 'No transactions recorded on this account.'}
                      </p>
                    ) : (
                      accEntries.map((entry) => {
                        const isIncoming =
                          entry.kind === 'income' ||
                          (entry.kind === 'transfer' && entry.toAccountId === account.id) ||
                          (entry.kind === 'adjustment' && entry.adjustmentDirection !== 'debit');
                        const amtText = maskMoneyDisplay(
                          formatCurrencyAmount(entry.amount, entry.currency ?? settings.currency, digits, lang),
                          settings,
                          'amount'
                        );
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => openDetail({ kind: 'money', id: entry.id })}
                            className="w-full flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg hover:bg-[var(--dl-surface-subtle)]"
                          >
                            <div className="min-w-0 text-start">
                              <span className="font-medium text-[var(--dl-ink)] truncate">{entry.title}</span>
                              <span className="ms-2 text-[11px] text-[var(--dl-ink-muted)] tabular-nums">
                                {formatDateLabel(entry.date, calSys, digits, false, lang)}
                              </span>
                            </div>
                            <span
                              className={`font-mono-num font-bold tabular-nums shrink-0 ${
                                isIncoming ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--dl-ink)]'
                              }`}
                            >
                              {privacyOn ? amtText : `${isIncoming ? '+' : '−'}${amtText}`}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Archived Accounts Section */}
      {showArchived && archivedItems.length > 0 && (
        <section className="rounded-2xl border border-[var(--dl-border)] bg-[var(--dl-surface)] p-4 space-y-2">
          <h4 className="text-xs font-bold text-[var(--dl-ink-muted)]">
            {isFa ? 'حساب‌های بایگانی‌شده' : 'Archived Accounts'}
          </h4>
          {archivedItems.map(({ account, balance }) => (
            <div key={account.id} className="flex items-center justify-between gap-2 text-xs py-1.5">
              <div>
                <span className="font-semibold text-[var(--dl-ink)]">{account.name}</span>
                <span className="ms-2 font-mono-num text-[var(--dl-ink-muted)]">
                  {fmtAmt(balance, account.currency)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateFinancialAccount(account.id, { archivedAt: null })}
                  className="inline-flex items-center gap-1 text-[var(--dl-primary-text)] font-semibold"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  <span>{isFa ? 'بازیابی' : 'Restore'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteFinancialAccount(account.id)}
                  className="text-[var(--dl-ink-subtle)] hover:text-[var(--dl-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
