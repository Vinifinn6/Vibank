"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CreditCard,
  Filter,
  Minus,
  PieChart as PieChartIcon,
  Plus,
  Search,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GoalsManager } from "@/components/goals/goals-manager";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import { formatMonthYearFull, getTodayYMD } from "@/lib/billing-engine";
import { getCategoryIcon } from "@/lib/category-icons";
import { formatCurrency } from "@/lib/format";
import {
  buildCashflowComparison,
  buildMonthlySpendingByCategory,
  buildReportsSummary,
  REPORT_PERIOD_OPTIONS,
  type CashflowMonthPoint,
  type CategoryBreakdownItem,
  type MethodBreakdownItem,
  type MethodFilterValue,
  type MonthlyEvolutionPoint,
  type ReportPeriodPreset,
} from "@/lib/reports-engine";
import type {
  Budget,
  Card,
  Category,
  Installment,
  Invoice,
  PaymentMethod,
  Transaction,
} from "@/types/database";

interface ReportsDashboardProps {
  initialTransactions: Transaction[];
  initialInstallments: Installment[];
  initialInvoices: Invoice[];
  initialCards: Card[];
  initialCategories: Category[];
  initialBudgets: Budget[];
  initialTab?: "graficos" | "metas";
}

const DIRECT_METHOD_FILTERS: Array<{ value: `method:${PaymentMethod}`; label: string }> = [
  { value: "method:pix", label: "Pix" },
  { value: "method:debit", label: "Débito" },
  { value: "method:cash", label: "Dinheiro" },
  { value: "method:boleto", label: "Boleto" },
  { value: "method:transfer", label: "Transferência" },
];

function formatPercentPT(value: number): string {
  return `${value.toFixed(1).replace(".", ",")}%`;
}

function formatAxisBRL(value: number): string {
  if (value >= 1000) {
    const k = value / 1000;
    const formatted = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(".", ",");
    return `R$ ${formatted}k`;
  }
  return `R$ ${Math.round(value)}`;
}

// ============================================================================
// TOOLTIPS CUSTOMIZADOS (RECHARTS) — EDITORIAL + PRIVACIDADE
// ============================================================================

function DonutTooltip({
  active,
  payload,
  privacyMode,
}: {
  active?: boolean;
  payload?: Array<{ payload: CategoryBreakdownItem }>;
  privacyMode: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="rounded-lg px-gutter-md py-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--shadow-floating)] flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
          {item.name}
        </span>
      </div>
      <span
        className={`font-title text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface ${
          privacyMode ? "privacy-blurred" : ""
        }`}
      >
        {formatCurrency(item.amount)}
      </span>
      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
        {formatPercentPT(item.percentage)} · {item.itemsCount}{" "}
        {item.itemsCount === 1 ? "lançamento" : "lançamentos"}
      </span>
    </div>
  );
}

function EvolutionTooltip({
  active,
  payload,
  privacyMode,
}: {
  active?: boolean;
  payload?: Array<{ payload: MonthlyEvolutionPoint }>;
  privacyMode: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg px-gutter-md py-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--shadow-floating)] flex flex-col gap-1">
      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {point.fullLabel}
      </span>
      <span
        className={`font-title text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface ${
          privacyMode ? "privacy-blurred" : ""
        }`}
      >
        {formatCurrency(point.totalAmount)}
      </span>
      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
        {point.itemsCount}{" "}
        {point.itemsCount === 1 ? "lançamento" : "lançamentos"}
      </span>
      {point.variationPercent !== null && (
        <span
          className={`font-label text-[11px] tabular-nums ${
            point.variationPercent > 0
              ? "text-burnt-terracotta dark:text-dark-tertiary"
              : "text-light-primary dark:text-dark-primary"
          }`}
        >
          {point.variationPercent > 0 ? "+" : ""}
          {formatPercentPT(point.variationPercent)} vs mês anterior
        </span>
      )}
    </div>
  );
}

function MethodTooltip({
  active,
  payload,
  privacyMode,
}: {
  active?: boolean;
  payload?: Array<{ payload: MethodBreakdownItem }>;
  privacyMode: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="rounded-lg px-gutter-md py-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--shadow-floating)] flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
          {item.label}
        </span>
      </div>
      <span
        className={`font-title text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface ${
          privacyMode ? "privacy-blurred" : ""
        }`}
      >
        {formatCurrency(item.amount)}
      </span>
      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
        {formatPercentPT(item.percentage)} do período · {item.itemsCount}{" "}
        {item.itemsCount === 1 ? "item" : "itens"}
      </span>
    </div>
  );
}

function CashflowTooltip({
  active,
  payload,
  privacyMode,
}: {
  active?: boolean;
  payload?: Array<{ payload: CashflowMonthPoint }>;
  privacyMode: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg px-gutter-md py-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--shadow-floating)] flex flex-col gap-1.5">
      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {point.fullLabel}
      </span>
      <div className="flex items-center justify-between gap-4 font-body text-body-sm tabular-nums">
        <span className="text-light-primary dark:text-dark-primary">
          Entradas
        </span>
        <span
          className={`font-semibold text-light-primary dark:text-dark-primary ${
            privacyMode ? "privacy-blurred" : ""
          }`}
        >
          {formatCurrency(point.incomeAmount)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-body text-body-sm tabular-nums">
        <span className="text-burnt-terracotta dark:text-dark-tertiary">
          Saídas
        </span>
        <span
          className={`font-semibold text-burnt-terracotta dark:text-dark-tertiary ${
            privacyMode ? "privacy-blurred" : ""
          }`}
        >
          {formatCurrency(point.expenseAmount)}
        </span>
      </div>
      <div className="pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-4 font-label text-label-sm tabular-nums">
        <span>Saldo</span>
        <span
          className={`${
            point.netCents >= 0
              ? "text-light-primary dark:text-dark-primary"
              : "text-burnt-terracotta dark:text-dark-tertiary"
          } ${privacyMode ? "privacy-blurred" : ""}`}
        >
          {point.netCents >= 0 ? "+" : ""}
          {formatCurrency(point.netAmount)}
        </span>
      </div>
    </div>
  );
}

// ============================================================================
// COMPONENTE PRINCIPAL
// ============================================================================

export function ReportsDashboard({
  initialTransactions,
  initialInstallments,
  initialInvoices,
  initialCards,
  initialCategories,
  initialBudgets,
  initialTab = "graficos",
}: ReportsDashboardProps) {
  const { profile, theme, privacyMode, openQuickAdd } = useAppPreferences();

  const [activeTab, setActiveTab] = useState<"graficos" | "metas">(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [periodPreset, setPeriodPreset] =
    useState<ReportPeriodPreset>("this_month");
  const [methodFilter, setMethodFilter] = useState<MethodFilterValue>("all");
  const [highlightedCategoryKey, setHighlightedCategoryKey] = useState<
    string | null
  >(null);

  const today = useMemo(() => getTodayYMD(), []);
  const currentMonthLabel = useMemo(
    () => formatMonthYearFull(today.year, today.month),
    [today.year, today.month]
  );

  // Resumo para os graficos e insights
  const summary = useMemo(
    () =>
      buildReportsSummary({
        preset: periodPreset,
        methodFilter,
        cards: initialCards,
        categories: initialCategories,
        transactions: initialTransactions,
        installments: initialInstallments,
        invoices: initialInvoices,
        today,
      }),
    [
      periodPreset,
      methodFilter,
      initialCards,
      initialCategories,
      initialTransactions,
      initialInstallments,
      initialInvoices,
      today,
    ]
  );

  // Consumo do mes atual para o Sistema de Metas
  const currentMonthSpending = useMemo(
    () =>
      buildMonthlySpendingByCategory({
        year: today.year,
        month: today.month,
        cards: initialCards,
        transactions: initialTransactions,
        installments: initialInstallments,
        invoices: initialInvoices,
        today,
      }),
    [
      today,
      initialCards,
      initialTransactions,
      initialInstallments,
      initialInvoices,
    ]
  );

  const globalGoalAmount = useMemo(() => {
    const global = initialBudgets.find((b) => b.is_global);
    return global ? Number(global.amount) || 0 : 0;
  }, [initialBudgets]);

  const activeCategoryForCenter = useMemo(() => {
    if (!highlightedCategoryKey) return null;
    return (
      summary.categoryBreakdown.find(
        (c) => (c.categoryId ?? "__uncategorized__") === highlightedCategoryKey
      ) ?? null
    );
  }, [highlightedCategoryKey, summary.categoryBreakdown]);

  // Comparativo Entradas vs Saidas (somente quando Modulo 1 esta ativo)
  const cashflow = useMemo(() => {
    if (!profile?.enable_income_balance) return null;
    return buildCashflowComparison({
      preset: periodPreset,
      cards: initialCards,
      transactions: initialTransactions,
      installments: initialInstallments,
      invoices: initialInvoices,
      today,
    });
  }, [
    profile?.enable_income_balance,
    periodPreset,
    initialCards,
    initialTransactions,
    initialInstallments,
    initialInvoices,
    today,
  ]);

  const hasCashflowData = Boolean(
    cashflow?.monthlySeries.some(
      (pt) => pt.incomeCents > 0 || pt.expenseCents > 0
    )
  );

  // Cores de tema para Recharts
  const isDark = theme === "dark";
  const axisColor = isDark ? "#B1AAA1" : "#635E56";
  const gridColor = isDark ? "#343029" : "#E8E3DA";
  const sageStroke = isDark ? "#91B39A" : "#4E6E58";
  const terracottaFill = isDark ? "#F78F72" : "#B85D43";
  const sandStroke = isDark ? "#ECBE8E" : "#C49A6C";

  const hasEvolutionData = summary.monthlyEvolution.some(
    (pt) => pt.totalCents > 0
  );

  return (
    <div className="flex flex-col gap-section">
      {/* Cabecalho editorial + abas (Graficos | Metas) + atalho Extrato */}
      <section className="flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-headline-md md:text-[32px] leading-tight text-light-on-surface dark:text-dark-on-surface">
              Relatórios &amp; Metas
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Visualize seus hábitos de consumo e acompanhe seus limites mensais
              com serenidade.
            </p>
          </div>

          <Link
            href="/extrato"
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/40 dark:hover:border-dark-primary/40 font-label text-label-lg text-light-on-surface dark:text-dark-on-surface transition-editorial shrink-0"
          >
            <Search className="w-4 h-4" strokeWidth={1.5} />
            <span>Extrato completo</span>
          </Link>
        </div>

        {/* Alternador principal: Graficos vs Metas */}
        <div className="inline-flex self-start max-w-full items-center p-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--shadow-editorial)]">
          <button
            type="button"
            onClick={() => setActiveTab("graficos")}
            className={`inline-flex items-center gap-1.5 sm:gap-gutter-xs px-3 sm:px-gutter-lg h-9 rounded-full font-label text-label-sm sm:text-label-lg whitespace-nowrap transition-editorial ${
              activeTab === "graficos"
                ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <PieChartIcon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>Análise &amp; Gráficos</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("metas")}
            className={`inline-flex items-center gap-1.5 sm:gap-gutter-xs px-3 sm:px-gutter-lg h-9 rounded-full font-label text-label-sm sm:text-label-lg whitespace-nowrap transition-editorial ${
              activeTab === "metas"
                ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <Target className="w-4 h-4" strokeWidth={1.5} />
            <span>Metas de Gastos</span>
          </button>
        </div>
      </section>

      {activeTab === "metas" ? (
        <GoalsManager
          monthLabel={currentMonthLabel}
          totalMonthSpent={currentMonthSpending.totalSpent}
          spentByCategoryId={currentMonthSpending.byCategoryId}
          categories={initialCategories}
          initialBudgets={initialBudgets}
        />
      ) : (
        <div className="flex flex-col gap-section">
          {/* Barra de Filtros: Periodo + Cartao/Metodo */}
          <section
            aria-label="Filtros do relatório"
            className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md"
          >
            {/* Pills de Periodo */}
            <div className="flex items-center gap-gutter-xs overflow-x-auto no-scrollbar pb-1 md:pb-0">
              {REPORT_PERIOD_OPTIONS.map((option) => {
                const selected = periodPreset === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setPeriodPreset(option.id)}
                    className={`px-gutter-md h-9 rounded-full font-label text-label-sm whitespace-nowrap transition-editorial border ${
                      selected
                        ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/35 dark:border-dark-primary/35 text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {/* Filtro opcional por Cartao / Metodo */}
            <div className="flex items-center gap-gutter-xs shrink-0">
              <div className="relative flex items-center">
                <Filter
                  className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 pointer-events-none"
                  strokeWidth={1.5}
                />
                <select
                  aria-label="Filtrar por cartão ou método de pagamento"
                  value={methodFilter}
                  onChange={(e) =>
                    setMethodFilter(e.target.value as MethodFilterValue)
                  }
                  className="h-9 pl-9 pr-8 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                >
                  <option value="all">Todos os cartões e métodos</option>
                  {initialCards.length > 0 && (
                    <optgroup label="Cartões de Crédito">
                      {initialCards.map((card) => (
                        <option key={card.id} value={`card:${card.id}`}>
                          {card.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Outros Métodos">
                    {DIRECT_METHOD_FILTERS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>
          </section>

          {/* Insights Curtos e Objetivos no Topo */}
          <section
            aria-label="Resumo e insights do período"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md"
          >
            {/* Insight 1: Total no periodo */}
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Total no período
                </span>
                <Calendar
                  className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                  strokeWidth={1.5}
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-headline text-[24px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                  <SensitiveValue>
                    {formatCurrency(summary.insights.totalSpent)}
                  </SensitiveValue>
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                  {summary.periodDescription} · {summary.insights.itemsCount}{" "}
                  {summary.insights.itemsCount === 1 ? "item" : "itens"}
                </span>
              </div>
            </article>

            {/* Insight 2: Maior categoria */}
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Maior categoria
                </span>
                {summary.insights.topCategory ? (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: summary.insights.topCategory.color,
                    }}
                  />
                ) : (
                  <PieChartIcon
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    strokeWidth={1.5}
                  />
                )}
              </div>
              {summary.insights.topCategory ? (
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {summary.insights.topCategory.name}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    <SensitiveValue>
                      {formatCurrency(summary.insights.topCategory.amount)}
                    </SensitiveValue>{" "}
                    ({formatPercentPT(summary.insights.topCategory.percentage)})
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Sem lançamentos
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Nenhum gasto neste filtro
                  </span>
                </div>
              )}
            </article>

            {/* Insight 3: Variacao vs periodo anterior */}
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Variação
                </span>
                {summary.insights.variationPercent === null ||
                summary.insights.variationPercent === 0 ? (
                  <Minus
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    strokeWidth={1.5}
                  />
                ) : summary.insights.variationPercent > 0 ? (
                  <ArrowUpRight
                    className="w-4 h-4 text-burnt-terracotta dark:text-dark-tertiary shrink-0"
                    strokeWidth={1.5}
                  />
                ) : (
                  <ArrowDownRight
                    className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                    strokeWidth={1.5}
                  />
                )}
              </div>
              {summary.insights.variationPercent !== null ? (
                <div className="flex flex-col gap-0.5">
                  <span
                    className={`font-headline text-[24px] leading-tight tabular-nums ${
                      summary.insights.variationPercent > 0
                        ? "text-burnt-terracotta dark:text-dark-tertiary"
                        : "text-light-primary dark:text-dark-primary"
                    }`}
                  >
                    {summary.insights.variationPercent > 0 ? "+" : ""}
                    {formatPercentPT(summary.insights.variationPercent)}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                    {summary.insights.comparisonLabel} (
                    <SensitiveValue>
                      {formatCurrency(summary.insights.previousPeriodTotal)}
                    </SensitiveValue>
                    )
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Sem base anterior
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {summary.insights.comparisonLabel}
                  </span>
                </div>
              )}
            </article>

            {/* Insight 4: Media de gasto diario */}
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col justify-between gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Média diária
                </span>
                <TrendingUp
                  className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                  strokeWidth={1.5}
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-headline text-[24px] leading-tight text-light-on-surface dark:text-dark-on-surface">
                  <SensitiveValue>
                    {formatCurrency(summary.insights.dailyAverage)}
                  </SensitiveValue>
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  Média em {summary.insights.elapsedDays}{" "}
                  {summary.insights.elapsedDays === 1 ? "dia" : "dias"}
                </span>
              </div>
            </article>
          </section>

          {/* MODULO 1 (OPCIONAL): Comparativo Entradas vs Saidas */}
          {profile?.enable_income_balance && cashflow && (
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
              <div className="flex flex-wrap items-start justify-between gap-gutter-md">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-gutter-xs">
                    <Wallet
                      className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                      strokeWidth={1.5}
                    />
                    <h3 className="font-display text-headline-md leading-tight">
                      Entradas vs Saídas
                    </h3>
                  </div>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Comparativo mensal em {summary.periodDescription} e nos
                    últimos 6 meses
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => openQuickAdd({ defaultType: "income" })}
                    className="inline-flex items-center gap-1 px-3 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm transition-editorial hover:opacity-90"
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Nova receita</span>
                  </button>
                  <Link
                    href="/contas"
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:opacity-80 transition-editorial"
                  >
                    Ver contas
                  </Link>
                </div>
              </div>

              {/* Resumo do periodo: Entradas | Saidas | Balanco */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                <div className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Entradas no período
                  </span>
                  <span className="font-headline text-[22px] leading-tight text-light-primary dark:text-dark-primary">
                    <SensitiveValue>
                      {formatCurrency(cashflow.periodTotalIncome)}
                    </SensitiveValue>
                  </span>
                </div>

                <div className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Saídas no período
                  </span>
                  <span className="font-headline text-[22px] leading-tight text-burnt-terracotta dark:text-dark-tertiary">
                    <SensitiveValue>
                      {formatCurrency(cashflow.periodTotalExpense)}
                    </SensitiveValue>
                  </span>
                </div>

                <div className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Balanço líquido
                    </span>
                    {cashflow.savingsRatePercent !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-[11px] leading-none tabular-nums ${
                          cashflow.savingsRatePercent >= 0
                            ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                            : "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                        }`}
                      >
                        {cashflow.savingsRatePercent >= 0 ? "+" : ""}
                        {formatPercentPT(cashflow.savingsRatePercent)}
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-headline text-[22px] leading-tight ${
                      cashflow.periodNetBalanceCents >= 0
                        ? "text-light-primary dark:text-dark-primary"
                        : "text-burnt-terracotta dark:text-dark-tertiary"
                    }`}
                  >
                    <SensitiveValue>
                      {cashflow.periodNetBalanceCents >= 0 ? "+ " : ""}
                      {formatCurrency(cashflow.periodNetBalance)}
                    </SensitiveValue>
                  </span>
                </div>
              </div>

              {/* Grafico agrupado: Entradas vs Saidas (ultimos 6 meses) */}
              {hasCashflowData ? (
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-end gap-gutter-lg font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: sageStroke }}
                      />
                      <span>Entradas</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: terracottaFill }}
                      />
                      <span>Saídas</span>
                    </span>
                  </div>

                  <div className="w-full h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={cashflow.monthlySeries}
                        margin={{ top: 8, right: 8, left: -8, bottom: 4 }}
                        barGap={6}
                      >
                        <CartesianGrid
                          vertical={false}
                          stroke={gridColor}
                          strokeDasharray="3 4"
                        />
                        <XAxis
                          dataKey="shortMonth"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: axisColor, fontSize: 12 }}
                          dy={6}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: axisColor, fontSize: 11 }}
                          width={62}
                          tickFormatter={(val: number) =>
                            privacyMode ? "•••" : formatAxisBRL(val)
                          }
                        />
                        <Tooltip
                          cursor={{
                            fill: isDark
                              ? "rgba(247,245,240,0.04)"
                              : "rgba(30,28,26,0.03)",
                          }}
                          content={<CashflowTooltip privacyMode={privacyMode} />}
                        />
                        <Bar
                          dataKey="incomeAmount"
                          name="Entradas"
                          fill={sageStroke}
                          radius={[6, 6, 0, 0]}
                          maxBarSize={26}
                        />
                        <Bar
                          dataKey="expenseAmount"
                          name="Saídas"
                          fill={terracottaFill}
                          radius={[6, 6, 0, 0]}
                          maxBarSize={26}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Registre receitas no botão &ldquo;+&rdquo; para acompanhar o
                  comparativo mensal de Entradas vs Saídas aqui.
                </div>
              )}
            </article>
          )}

          {/* GRAFICO 1: Gastos por Categoria (Donut Chart + Lista Lateral) */}
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-0.5">
                <h3 className="font-display text-headline-md leading-tight">
                  Gastos por Categoria
                </h3>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Distribuição em {summary.periodDescription} com suas cores
                  personalizadas
                </span>
              </div>
              <Link
                href="/ajustes/categorias"
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:opacity-80 transition-editorial"
              >
                Editar categorias
              </Link>
            </div>

            {summary.categoryBreakdown.length === 0 ? (
              <div className="py-10 flex flex-col items-center text-center gap-gutter-md">
                <div className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
                  <PieChartIcon className="w-5 h-5" strokeWidth={1.5} />
                </div>
                <div className="flex flex-col gap-1 max-w-sm">
                  <span className="font-title text-title-md">
                    Nenhum gasto encontrado neste período
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Tente selecionar outro período ou limpar o filtro de cartão
                    e método para visualizar sua distribuição por categoria.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
                  {methodFilter !== "all" && (
                    <button
                      type="button"
                      onClick={() => setMethodFilter("all")}
                      className="px-gutter-lg h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm transition-editorial hover:opacity-90"
                    >
                      Mostrar todos os métodos
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openQuickAdd()}
                    className="inline-flex items-center gap-1 px-gutter-lg h-9 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm transition-editorial hover:opacity-95"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} />
                    <span>Registrar gasto</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
                {/* Donut Chart */}
                <div className="lg:col-span-5 relative h-64 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={summary.categoryBreakdown}
                        dataKey="amount"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={62}
                        outerRadius={90}
                        paddingAngle={summary.categoryBreakdown.length > 1 ? 3 : 0}
                        cornerRadius={6}
                        stroke="none"
                        onMouseLeave={() => setHighlightedCategoryKey(null)}
                      >
                        {summary.categoryBreakdown.map((entry) => {
                          const key = entry.categoryId ?? "__uncategorized__";
                          const isDimmed =
                            highlightedCategoryKey !== null &&
                            highlightedCategoryKey !== key;
                          return (
                            <Cell
                              key={key}
                              fill={entry.color}
                              fillOpacity={isDimmed ? 0.35 : 0.95}
                              onMouseEnter={() =>
                                setHighlightedCategoryKey(key)
                              }
                              style={{ cursor: "pointer", outline: "none" }}
                            />
                          );
                        })}
                      </Pie>
                      <Tooltip
                        content={<DonutTooltip privacyMode={privacyMode} />}
                      />
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Centro do Donut */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-12">
                    <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-[120px]">
                      {activeCategoryForCenter
                        ? activeCategoryForCenter.name
                        : "Total"}
                    </span>
                    <span className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      <SensitiveValue>
                        {formatCurrency(
                          activeCategoryForCenter
                            ? activeCategoryForCenter.amount
                            : summary.insights.totalSpent
                        )}
                      </SensitiveValue>
                    </span>
                    {activeCategoryForCenter && (
                      <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {formatPercentPT(activeCategoryForCenter.percentage)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Lista Lateral com Porcentagem e Valor Exato */}
                <ul className="lg:col-span-7 flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {summary.categoryBreakdown.map((item) => {
                    const key = item.categoryId ?? "__uncategorized__";
                    const Icon = getCategoryIcon(item.icon);
                    const isHighlighted = highlightedCategoryKey === key;

                    return (
                      <li
                        key={key}
                        onMouseEnter={() => setHighlightedCategoryKey(key)}
                        onMouseLeave={() => setHighlightedCategoryKey(null)}
                        className={`py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-gutter-md rounded-md transition-editorial ${
                          isHighlighted
                            ? "bg-light-surface dark:bg-dark-surface-container-lowest px-2 -mx-2"
                            : ""
                        }`}
                      >
                        <div className="flex items-center gap-gutter-md min-w-0">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${item.color}1F`,
                              color: item.color,
                            }}
                          >
                            <Icon className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                              {item.name}
                            </span>
                            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {item.itemsCount}{" "}
                              {item.itemsCount === 1
                                ? "lançamento"
                                : "lançamentos"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-gutter-md shrink-0">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] tabular-nums"
                            style={{
                              backgroundColor: `${item.color}1C`,
                              color: item.color,
                            }}
                          >
                            {formatPercentPT(item.percentage)}
                          </span>
                          <span className="font-title text-label-lg sm:text-title-md text-light-on-surface dark:text-dark-on-surface min-w-[70px] sm:min-w-[84px] text-right whitespace-nowrap">
                            <SensitiveValue>
                              {formatCurrency(item.amount)}
                            </SensitiveValue>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </article>

          {/* GRAFICOS 2 e 3 lado a lado no Desktop */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
            {/* GRAFICO 2: Evolucao Mensal (Ultimos 6 meses) */}
            <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-gutter-xs">
                    <TrendingUp
                      className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                      strokeWidth={1.5}
                    />
                    <h3 className="font-display text-headline-md leading-tight">
                      Evolução Mensal
                    </h3>
                  </div>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Comparativo mês a mês nos últimos 6 meses
                    {methodFilter !== "all" ? " (no filtro ativo)" : ""}
                  </span>
                </div>

                {globalGoalAmount > 0 && methodFilter === "all" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] tabular-nums">
                    <span className="w-2 h-0.5 bg-[#C49A6C] dark:bg-[#ECBE8E]" />
                    Meta:{" "}
                    <SensitiveValue>
                      {formatCurrency(globalGoalAmount)}
                    </SensitiveValue>
                  </span>
                )}
              </div>

              {!hasEvolutionData ? (
                <div className="h-64 flex flex-col items-center justify-center text-center gap-2">
                  <span className="font-title text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Sem histórico nos últimos 6 meses
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                    Conforme você registrar seus lançamentos, a curva mensal
                    aparecerá automaticamente aqui.
                  </span>
                </div>
              ) : (
                <div className="w-full h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={summary.monthlyEvolution}
                      margin={{ top: 12, right: 12, left: -8, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient
                          id="aureoEvolutionFill"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={sageStroke}
                            stopOpacity={0.28}
                          />
                          <stop
                            offset="100%"
                            stopColor={sageStroke}
                            stopOpacity={0.02}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        vertical={false}
                        stroke={gridColor}
                        strokeDasharray="3 4"
                      />
                      <XAxis
                        dataKey="shortMonth"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: axisColor, fontSize: 12 }}
                        dy={6}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: axisColor, fontSize: 11 }}
                        width={62}
                        tickFormatter={(val: number) =>
                          privacyMode ? "•••" : formatAxisBRL(val)
                        }
                      />
                      <Tooltip
                        content={<EvolutionTooltip privacyMode={privacyMode} />}
                      />
                      {globalGoalAmount > 0 && methodFilter === "all" && (
                        <ReferenceLine
                          y={globalGoalAmount}
                          stroke={sandStroke}
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="totalAmount"
                        stroke={sageStroke}
                        strokeWidth={2.2}
                        fill="url(#aureoEvolutionFill)"
                        dot={{
                          r: 3.5,
                          fill: isDark ? "#1F1D1A" : "#FFFFFF",
                          stroke: sageStroke,
                          strokeWidth: 2,
                        }}
                        activeDot={{
                          r: 5.5,
                          fill: sageStroke,
                          stroke: isDark ? "#1F1D1A" : "#FFFFFF",
                          strokeWidth: 2,
                        }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </article>

            {/* GRAFICO 3: Divisao por Cartao / Metodo (Barras Horizontais Limpas) */}
            <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg min-w-0">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-gutter-xs">
                  <CreditCard
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    strokeWidth={1.5}
                  />
                  <h3 className="font-display text-headline-md leading-tight">
                    Por Cartão e Método
                  </h3>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Onde seus gastos estão concentrados no período
                </span>
              </div>

              {summary.methodBreakdown.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center text-center gap-2">
                  <BarChart3
                    className="w-5 h-5 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    strokeWidth={1.5}
                  />
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Sem dados para comparar neste período.
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-md">
                  <div
                    className="w-full"
                    style={{
                      height: Math.max(
                        170,
                        summary.methodBreakdown.length * 46 + 24
                      ),
                    }}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.methodBreakdown}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                      >
                        <CartesianGrid
                          horizontal={false}
                          stroke={gridColor}
                          strokeDasharray="3 4"
                        />
                        <XAxis
                          type="number"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: axisColor, fontSize: 11 }}
                          tickFormatter={(val: number) =>
                            privacyMode ? "•••" : formatAxisBRL(val)
                          }
                        />
                        <YAxis
                          type="category"
                          dataKey="shortLabel"
                          axisLine={false}
                          tickLine={false}
                          width={80}
                          tick={{ fill: axisColor, fontSize: 11 }}
                        />
                        <Tooltip
                          cursor={{
                            fill: isDark
                              ? "rgba(247,245,240,0.04)"
                              : "rgba(30,28,26,0.03)",
                          }}
                          content={<MethodTooltip privacyMode={privacyMode} />}
                        />
                        <Bar
                          dataKey="amount"
                          radius={[0, 8, 8, 0]}
                          barSize={20}
                        >
                          {summary.methodBreakdown.map((item) => (
                            <Cell
                              key={item.key}
                              fill={item.color}
                              fillOpacity={0.9}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Detalhamento compacto abaixo das barras para leitura rapida */}
                  <ul className="flex flex-col gap-2 pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                    {summary.methodBreakdown.map((item) => (
                      <li
                        key={item.key}
                        className="flex items-center justify-between gap-gutter-sm font-body text-body-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate text-light-on-surface dark:text-dark-on-surface font-medium">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {formatPercentPT(item.percentage)}
                          </span>
                          <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                            <SensitiveValue>
                              {formatCurrency(item.amount)}
                            </SensitiveValue>
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          </div>
        </div>
      )}
    </div>
  );
}
