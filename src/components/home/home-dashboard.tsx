"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  Calendar,
  CalendarClock,
  ChevronRight,
  CreditCard,
  HandCoins,
  Plus,
  Receipt,
  Repeat,
  Search,
  Tags,
  Target,
  Wallet,
} from "lucide-react";
import { CardStudioModal } from "@/components/cards/card-studio-modal";
import { PhysicalCard } from "@/components/cards/physical-card";
import {
  GoalProgressBar,
  getGoalBadgeClass,
  getGoalMetrics,
} from "@/components/goals/goal-progress-bar";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import { calculateAccountsBalanceSummary } from "@/lib/accounts-engine";
import {
  buildUpcomingDeadlines,
  calculateCardInvoice,
  calculateCardUsedLimit,
  formatMonthShort,
  fromCents,
  getBestPurchaseDayInfo,
  getDefaultCardInvoicePeriod,
  getTodayYMD,
  parseISODate,
  toCents,
} from "@/lib/billing-engine";
import { getCategoryIcon } from "@/lib/category-icons";
import {
  formatCurrency,
  formatTransactionDate,
  getInitials,
  getMonthLabel,
  getPaymentMethodLabel,
} from "@/lib/format";
import type {
  Installment,
  Invoice,
  Receivable,
  Transaction,
} from "@/types/database";

interface HomeDashboardProps {
  recentTransactions: Transaction[];
  allTransactions: Transaction[];
  allExpenseTransactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  pendingReceivables: Receivable[];
  monthlyExpenseTotal: number;
  monthlyIncomeTotal: number;
  monthlyCount: number;
  monthlyGoal: number;
  currentMonthIndex: number;
}

export function HomeDashboard({
  recentTransactions,
  allTransactions,
  allExpenseTransactions,
  installments,
  invoices,
  pendingReceivables,
  monthlyExpenseTotal,
  monthlyIncomeTotal,
  monthlyCount,
  monthlyGoal,
  currentMonthIndex,
}: HomeDashboardProps) {
  const {
    profile,
    cards,
    categories,
    accounts,
    openQuickAdd,
    openEditTransaction,
  } = useAppPreferences();

  const [isCardStudioOpen, setIsCardStudioOpen] = useState(false);

  const today = useMemo(() => getTodayYMD(), []);

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat])),
    [categories]
  );

  const cardMap = useMemo(
    () => new Map(cards.map((c) => [c.id, c])),
    [cards]
  );

  // Calcula fatura ativa, limite real comprometido e selo "Melhor dia" para cada cartao
  const cardMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        activeInvoiceTotal: number;
        activeInvoiceLabel: string;
        usedLimit: number;
        bestDayBadge: string | null;
      }
    >();

    for (const card of cards) {
      const activePeriod = getDefaultCardInvoicePeriod({
        card,
        transactions: allExpenseTransactions,
        installments,
        invoices,
        today,
      });

      const activeInvoice = calculateCardInvoice({
        card,
        year: activePeriod.year,
        month: activePeriod.month,
        transactions: allExpenseTransactions,
        installments,
        invoices,
        today,
      });

      const { usedLimit } = calculateCardUsedLimit({
        card,
        transactions: allExpenseTransactions,
        installments,
        invoices,
        today,
      });

      const bestDay = getBestPurchaseDayInfo(card, today);

      map.set(card.id, {
        activeInvoiceTotal: activeInvoice.totalAmount,
        activeInvoiceLabel: `Fatura ${formatMonthShort(
          activePeriod.month
        )}/${String(activePeriod.year).slice(-2)}`,
        usedLimit,
        bestDayBadge: bestDay.badgeLabel,
      });
    }

    return map;
  }, [cards, allExpenseTransactions, installments, invoices, today]);

  const totalCreditLimit = useMemo(
    () => cards.reduce((sum, c) => sum + (Number(c.credit_limit) || 0), 0),
    [cards]
  );

  const totalCardUsedLimit = useMemo(() => {
    let total = 0;
    for (const m of cardMetrics.values()) {
      total += m.usedLimit;
    }
    return total;
  }, [cardMetrics]);

  const limitUsagePercent =
    totalCreditLimit > 0
      ? Math.min(100, Math.round((totalCardUsedLimit / totalCreditLimit) * 100))
      : 0;

  // Proximos prazos (faturas proximas do vencimento + contas recorrentes ordenadas por urgencia)
  const upcomingDeadlines = useMemo(
    () =>
      buildUpcomingDeadlines({
        cards,
        transactions: allExpenseTransactions,
        installments,
        invoices,
        today,
      }).slice(0, 5),
    [cards, allExpenseTransactions, installments, invoices, today]
  );

  const monthName = getMonthLabel(currentMonthIndex);
  const globalGoalMetrics = useMemo(
    () => getGoalMetrics(monthlyExpenseTotal, monthlyGoal),
    [monthlyExpenseTotal, monthlyGoal]
  );

  // Modulo 1 (opcional): Saldo Total nas Contas
  const accountsBalanceSummary = useMemo(() => {
    if (!profile?.enable_income_balance) return null;
    return calculateAccountsBalanceSummary({
      accounts,
      transactions: allTransactions,
      today,
    });
  }, [profile?.enable_income_balance, accounts, allTransactions, today]);

  // Modulo 2 (opcional): Resumo de Dinheiro a Receber
  const receivablesSummary = useMemo(() => {
    if (!profile?.enable_receivables) return null;
    let monthCents = 0;
    let totalCents = 0;
    for (const item of pendingReceivables) {
      const cents = toCents(Number(item.amount));
      totalCents += cents;
      const parsed = parseISODate(item.expected_date);
      if (parsed.year === today.year && parsed.month === today.month) {
        monthCents += cents;
      }
    }
    return {
      monthTotal: fromCents(monthCents),
      overallTotal: fromCents(totalCents),
      count: pendingReceivables.length,
      previewItems: pendingReceivables.slice(0, 3),
    };
  }, [profile?.enable_receivables, pendingReceivables, today]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
      {/* Coluna Esquerda / Principal */}
      <div className="lg:col-span-7 flex flex-col gap-section min-w-0">
        {/* Resumo Mensal: Total do Mes */}
        <section aria-labelledby="monthly-summary-title">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)]">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-md">
              <span
                id="monthly-summary-title"
                className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Total do Mês
              </span>

              <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                <Calendar className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="font-label text-label-sm tabular-nums">
                  {monthName} · {monthlyCount}{" "}
                  {monthlyCount === 1 ? "item" : "itens"}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-gutter-md mb-gutter-lg">
              <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                <SensitiveValue>
                  {formatCurrency(monthlyExpenseTotal)}
                </SensitiveValue>
              </p>

              {profile?.enable_income_balance && (
                <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary">
                  <ArrowDownLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Receitas:</span>
                  <SensitiveValue>
                    {formatCurrency(monthlyIncomeTotal)}
                  </SensitiveValue>
                </span>
              )}
            </div>

            {/* Barra discreta e motivadora da Meta Global Mensal */}
            {monthlyGoal > 0 ? (
              <div className="flex flex-col gap-gutter-sm pb-gutter-md mb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-1">
                  <div className="flex items-center gap-gutter-xs min-w-0">
                    <Target
                      className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                      strokeWidth={1.5}
                    />
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Meta mensal ·{" "}
                      <SensitiveValue>
                        {formatCurrency(monthlyGoal)}
                      </SensitiveValue>
                    </span>
                  </div>

                  <Link
                    href="/relatorios?aba=metas"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[11px] leading-none transition-editorial hover:opacity-85 ${getGoalBadgeClass(
                      globalGoalMetrics.tone
                    )}`}
                  >
                    <span>{globalGoalMetrics.statusLabel}</span>
                  </Link>
                </div>

                <GoalProgressBar
                  spent={monthlyExpenseTotal}
                  limit={monthlyGoal}
                  compact
                  ariaLabel="Progresso da meta global mensal"
                />
              </div>
            ) : (
              <div className="pb-gutter-md mb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant inline-flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  <span>Defina uma meta mensal para acompanhar seu ritmo</span>
                </span>
                <Link
                  href="/relatorios?aba=metas"
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:opacity-80 shrink-0 transition-editorial"
                >
                  Definir
                </Link>
              </div>
            )}

            {/* Barra delicada de comprometimento real do limite dos cartoes */}
            <div className="flex flex-col gap-gutter-sm">
              <div
                role="progressbar"
                aria-valuenow={limitUsagePercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Uso do limite total dos cartões"
                className="w-full h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden"
              >
                <div
                  style={{ width: `${limitUsagePercent}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    limitUsagePercent >= 85
                      ? "bg-burnt-terracotta dark:bg-dark-tertiary"
                      : "bg-light-primary dark:bg-dark-primary"
                  }`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-0.5">
                <span className="font-body text-body-sm text-light-primary dark:text-dark-primary tabular-nums">
                  {totalCreditLimit > 0
                    ? `${limitUsagePercent}% do limite dos cartões em uso`
                    : "Cadastre um cartão para acompanhar seu limite"}
                </span>
                {totalCreditLimit > 0 && (
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <SensitiveValue>
                      {formatCurrency(
                        Math.max(0, totalCreditLimit - totalCardUsedLimit)
                      )}
                    </SensitiveValue>{" "}
                    livres
                  </span>
                )}
              </div>
            </div>
          </article>
        </section>

        {/* MODULO 1 (OPCIONAL): Saldo Total nas Contas — visivel somente quando ativado */}
        {profile?.enable_income_balance && accountsBalanceSummary && (
          <section aria-labelledby="accounts-balance-title">
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <Wallet
                    className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                    strokeWidth={1.5}
                  />
                  <h2
                    id="accounts-balance-title"
                    className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Saldo Total nas Contas
                  </h2>
                </div>

                <div className="flex items-center gap-gutter-md">
                  <button
                    type="button"
                    onClick={() => openQuickAdd({ defaultType: "income" })}
                    className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:opacity-80 transition-editorial"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Receita</span>
                  </button>
                  <Link
                    href="/contas"
                    className="inline-flex items-center gap-0.5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
                  >
                    <span>Contas</span>
                    <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                </div>
              </div>

              {accountsBalanceSummary.items.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Cadastre sua conta bancária ou carteira com saldo inicial
                    para acompanhar aqui.
                  </span>
                  <Link
                    href="/contas"
                    className="inline-flex items-center gap-1 px-gutter-md h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm transition-editorial hover:opacity-90 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Cadastrar conta</span>
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm">
                    <p
                      className={`font-headline text-[28px] leading-tight ${
                        accountsBalanceSummary.totalBalanceCents < 0
                          ? "text-burnt-terracotta dark:text-dark-tertiary"
                          : "text-light-on-surface dark:text-dark-on-surface"
                      }`}
                    >
                      <SensitiveValue>
                        {formatCurrency(accountsBalanceSummary.totalBalance)}
                      </SensitiveValue>
                    </p>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {accountsBalanceSummary.items.length}{" "}
                      {accountsBalanceSummary.items.length === 1
                        ? "conta"
                        : "contas"}
                    </span>
                  </div>

                  <div className="flex gap-gutter-sm overflow-x-auto no-scrollbar pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                    {accountsBalanceSummary.items.map((item) => (
                      <Link
                        key={item.account.id}
                        href="/contas"
                        className="shrink-0 flex items-center gap-gutter-sm px-gutter-md py-2 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/40 dark:hover:border-dark-primary/40 transition-editorial"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.account.color }}
                        />
                        <div className="flex flex-col">
                          <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-tight">
                            {item.account.name}
                          </span>
                          <span className="font-title text-label-lg text-light-on-surface dark:text-dark-on-surface leading-tight">
                            <SensitiveValue>
                              {formatCurrency(item.currentBalance)}
                            </SensitiveValue>
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </article>
          </section>
        )}

        {/* Meus Cartoes (Carrossel horizontal realista com selo Melhor Dia) */}
        <section
          aria-labelledby="my-cards-title"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-md">
            <h2
              id="my-cards-title"
              className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Meus Cartões
            </h2>
            <Link
              href="/cartoes"
              className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
            >
              <span className="font-label text-label-lg">Gerenciar</span>
              <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
            </Link>
          </div>

          <div className="flex gap-gutter-lg overflow-x-auto no-scrollbar snap-x snap-mandatory pb-gutter-xs">
            {cards.map((card) => {
              const metrics = cardMetrics.get(card.id);

              return (
                <div
                  key={card.id}
                  className="shrink-0 snap-start w-[calc(100%-24px)] sm:w-[320px]"
                >
                  <Link
                    href={`/cartoes/${card.id}`}
                    className="block rounded-xl transition-editorial hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                  >
                    <PhysicalCard
                      name={card.name}
                      holderName={card.holder_name}
                      lastFourDigits={card.last_four_digits}
                      bankStyle={card.bank_style}
                      customColor={card.custom_color}
                      customGradient={card.custom_gradient}
                      closingDay={card.closing_day}
                      dueDay={card.due_day}
                      creditLimit={Number(card.credit_limit) || 0}
                      currentSpend={metrics?.activeInvoiceTotal ?? 0}
                      financialSummaryLabel={
                        metrics?.activeInvoiceLabel ?? "Fatura atual"
                      }
                      bestDayBadge={metrics?.bestDayBadge ?? null}
                      showFinancialSummary
                    />
                  </Link>
                </div>
              );
            })}

            {/* Card convidativo para abrir o Estudio de Cartoes */}
            <div
              className={`shrink-0 snap-start ${
                cards.length === 0
                  ? "w-full sm:w-[320px]"
                  : "w-[260px] sm:w-[290px]"
              }`}
            >
              <button
                type="button"
                onClick={() => setIsCardStudioOpen(true)}
                className="aspect-[1.586/1] w-full rounded-xl p-5 sm:p-6 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-dashed border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex flex-col justify-between text-left transition-editorial group"
              >
                <div className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high group-hover:bg-light-primary-container dark:group-hover:bg-dark-primary-container text-light-on-surface-variant dark:text-dark-on-surface-variant group-hover:text-light-on-primary-container dark:group-hover:text-dark-on-primary-container flex items-center justify-center transition-editorial">
                  {cards.length === 0 ? (
                    <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                  ) : (
                    <Plus className="w-4 h-4" strokeWidth={1.5} />
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {cards.length === 0
                      ? "Criar seu primeiro cartão"
                      : "Adicionar novo cartão"}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Escolha o estilo do seu banco ou uma cor personalizada
                  </span>
                </div>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Coluna Direita / Secundaria */}
      <div className="lg:col-span-5 flex flex-col gap-section min-w-0">
        {/* MODULO 2 (OPCIONAL): Dinheiro a Receber — visivel somente quando ativado */}
        {profile?.enable_receivables && receivablesSummary && (
          <section
            aria-labelledby="home-receivables-title"
            className="flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-xs">
                <HandCoins
                  className="w-4 h-4 text-light-primary dark:text-dark-primary"
                  strokeWidth={1.5}
                />
                <h2
                  id="home-receivables-title"
                  className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Dinheiro a Receber
                </h2>
              </div>
              <Link
                href="/receber"
                className="inline-flex items-center gap-0.5 text-light-primary dark:text-dark-primary font-label text-label-sm hover:opacity-80 transition-editorial"
              >
                <span>Abrir</span>
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
            </div>

            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md">
              <div className="flex items-baseline justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    A receber em {monthName}
                  </span>
                  <span className="font-headline text-[24px] leading-tight text-light-primary dark:text-dark-primary">
                    <SensitiveValue>
                      {formatCurrency(receivablesSummary.monthTotal)}
                    </SensitiveValue>
                  </span>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {receivablesSummary.count}{" "}
                  {receivablesSummary.count === 1 ? "pendente" : "pendentes"}
                </span>
              </div>

              {receivablesSummary.previewItems.length === 0 ? (
                <div className="flex items-center justify-between gap-2 pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Ninguém te devendo no momento.
                  </span>
                  <Link
                    href="/receber"
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline shrink-0"
                  >
                    Adicionar
                  </Link>
                </div>
              ) : (
                <ul className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant border-t border-light-outline-variant dark:border-dark-outline-variant">
                  {receivablesSummary.previewItems.map((item) => (
                    <li key={item.id}>
                      <Link
                        href="/receber"
                        className="py-2.5 last:pb-0 flex items-center justify-between gap-gutter-sm transition-editorial hover:opacity-80"
                      >
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <span className="w-8 h-8 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] flex items-center justify-center shrink-0">
                            {getInitials(item.person_name)}
                          </span>
                          <div className="flex flex-col min-w-0">
                            <span className="font-body text-body-sm font-medium truncate">
                              {item.description}
                            </span>
                            <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                              {item.person_name} ·{" "}
                              {formatTransactionDate(item.expected_date)}
                            </span>
                          </div>
                        </div>
                        <span className="font-title text-label-lg text-light-primary dark:text-dark-primary shrink-0">
                          <SensitiveValue>
                            {formatCurrency(Number(item.amount))}
                          </SensitiveValue>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </section>
        )}

        {/* Card Compacto: Proximos Prazos (Faturas + Contas Recorrentes por urgencia) */}
        <section
          aria-labelledby="upcoming-deadlines-title"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-xs">
              <CalendarClock
                className="w-4 h-4 text-burnt-terracotta dark:text-dark-tertiary"
                strokeWidth={1.5}
              />
              <h2
                id="upcoming-deadlines-title"
                className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
              >
                Próximos Prazos
              </h2>
            </div>
            {upcomingDeadlines.length > 0 && (
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {upcomingDeadlines.length}{" "}
                {upcomingDeadlines.length === 1 ? "vencimento" : "vencimentos"}
              </span>
            )}
          </div>

          {upcomingDeadlines.length === 0 ? (
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg py-gutter-lg shadow-[var(--shadow-editorial)] flex items-center gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-title text-title-md">
                  Tudo em dia por aqui
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nenhuma fatura em aberto ou conta fixa vencendo nos próximos
                  dias.
                </span>
              </div>
            </article>
          ) : (
            <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
              {upcomingDeadlines.map((item) => {
                const urgencyTone =
                  item.urgencyLevel === "overdue" ||
                  item.urgencyLevel === "urgent"
                    ? "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                    : item.urgencyLevel === "soon"
                      ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                      : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant";

                const content = (
                  <div className="w-full py-gutter-md flex items-center justify-between gap-gutter-md text-left transition-editorial hover:opacity-80">
                    <div className="flex items-center gap-gutter-md min-w-0">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        style={
                          item.accentColor
                            ? {
                                backgroundColor: `${item.accentColor}1F`,
                                color: item.accentColor,
                              }
                            : undefined
                        }
                      >
                        {item.kind === "invoice" ? (
                          <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                        ) : (
                          <Repeat className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </div>

                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                          {item.title}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] leading-none tabular-nums ${urgencyTone}`}
                          >
                            {item.urgencyLabel}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {item.dueDateLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        <SensitiveValue>
                          {formatCurrency(item.amount)}
                        </SensitiveValue>
                      </span>
                      <ChevronRight
                        className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        strokeWidth={1.5}
                      />
                    </div>
                  </div>
                );

                return (
                  <li key={item.id}>
                    {item.kind === "invoice" && item.cardId ? (
                      <Link href={`/cartoes/${item.cardId}`} className="block">
                        {content}
                      </Link>
                    ) : item.transaction ? (
                      <button
                        type="button"
                        onClick={() => openEditTransaction(item.transaction!)}
                        className="w-full"
                      >
                        {content}
                      </button>
                    ) : (
                      content
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Secao Ultimos Lancamentos */}
        <section
          aria-labelledby="recent-transactions-title"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <h2
              id="recent-transactions-title"
              className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Últimos Lançamentos
            </h2>
            <div className="flex items-center gap-gutter-md">
              <Link
                href="/extrato"
                className="inline-flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-sm transition-editorial"
              >
                <Search className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Extrato</span>
              </Link>
              <button
                type="button"
                onClick={() => openQuickAdd()}
                className="inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:opacity-80 font-label text-label-lg transition-editorial"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Novo</span>
              </button>
            </div>
          </div>

          {recentTransactions.length === 0 ? (
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col items-center text-center gap-gutter-md py-10">
              <div className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
                <Receipt className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col gap-1 max-w-xs">
                <span className="font-title text-title-md">
                  Nenhum lançamento registrado
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Toque no botão + abaixo para registrar seu primeiro gasto à
                  vista, parcelado ou recorrente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openQuickAdd()}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Registrar primeiro gasto</span>
              </button>
            </article>
          ) : (
            <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
              {recentTransactions.map((tx) => {
                const category = tx.category_id
                  ? categoryMap.get(tx.category_id)
                  : null;
                const card = tx.card_id ? cardMap.get(tx.card_id) : null;
                const Icon = getCategoryIcon(category?.icon);
                const isIncome = tx.type === "income";

                const originLabel =
                  tx.payment_method === "credit_card" && card
                    ? card.name
                    : getPaymentMethodLabel(tx.payment_method);

                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => openEditTransaction(tx)}
                      className="w-full py-gutter-md flex items-center justify-between gap-gutter-md text-left transition-editorial hover:opacity-80"
                    >
                      <div className="flex items-center gap-gutter-md min-w-0">
                        {isIncome && !category ? (
                          <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                            <ArrowDownLeft className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                        ) : (
                          <div
                            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                            style={
                              category?.color
                                ? {
                                    backgroundColor: `${category.color}1F`,
                                    color: category.color,
                                  }
                                : undefined
                            }
                          >
                            <Icon className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                        )}

                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                              {tx.description}
                            </span>
                            {tx.is_installment && tx.total_installments > 1 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] leading-none tabular-nums">
                                {tx.total_installments}x
                              </span>
                            )}
                            {tx.is_recurring && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] leading-none">
                                <Repeat className="w-2.5 h-2.5" strokeWidth={1.5} />
                                <span>Fixo</span>
                              </span>
                            )}
                          </div>
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                            {originLabel} · {formatTransactionDate(tx.purchase_date)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0">
                        <span
                          className={`font-title text-title-md ${
                            isIncome
                              ? "text-light-primary dark:text-dark-primary"
                              : "text-light-on-surface dark:text-dark-on-surface"
                          }`}
                        >
                          <SensitiveValue>
                            {isIncome ? "+ " : "- "}
                            {formatCurrency(Number(tx.total_amount))}
                          </SensitiveValue>
                        </span>
                        {tx.is_installment && tx.total_installments > 1 && (
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            <SensitiveValue>
                              {formatCurrency(
                                Number(tx.total_amount) / tx.total_installments
                              )}
                            </SensitiveValue>
                            /mês
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Atalho discreto para personalizar categorias */}
        <Link
          href="/ajustes/categorias"
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg py-gutter-md shadow-[var(--shadow-editorial)] flex items-center justify-between gap-gutter-md transition-editorial hover:border-light-primary/40 dark:hover:border-dark-primary/40"
        >
          <div className="flex items-center gap-gutter-md min-w-0">
            <div className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center shrink-0">
              <Tags className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-md">
                Personalizar Categorias
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {categories.length} categorias ativas com ícones e cores
              </span>
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
            strokeWidth={1.5}
          />
        </Link>
      </div>

      {/* Modal do Estudio de Cartoes acessivel direto pela Home */}
      <CardStudioModal
        isOpen={isCardStudioOpen}
        onClose={() => setIsCardStudioOpen(false)}
      />
    </div>
  );
}
