import {
  addMonths,
  buildBillingInstallmentSchedule,
  comparePeriods,
  formatMonthShort,
  formatMonthYearFull,
  formatMonthYearShort,
  fromCents,
  getDaysInMonth,
  getTodayYMD,
  parseISODate,
  periodKey,
  toCents,
  type MonthPeriod,
  type YMD,
} from "@/lib/billing-engine";
import { getPaymentMethodLabel } from "@/lib/format";
import type {
  Card,
  Category,
  Installment,
  Invoice,
  PaymentMethod,
  Transaction,
} from "@/types/database";

export type ReportPeriodPreset =
  | "this_month"
  | "last_month"
  | "last_3_months"
  | "last_6_months"
  | "year";

export const REPORT_PERIOD_OPTIONS: Array<{
  id: ReportPeriodPreset;
  label: string;
  shortLabel: string;
}> = [
  { id: "this_month", label: "Este mês", shortLabel: "Este mês" },
  { id: "last_month", label: "Mês passado", shortLabel: "Mês passado" },
  { id: "last_3_months", label: "Últimos 3 meses", shortLabel: "3 meses" },
  { id: "last_6_months", label: "Últimos 6 meses", shortLabel: "6 meses" },
  { id: "year", label: "Este ano", shortLabel: "Ano" },
];

export type MethodFilterValue = "all" | `card:${string}` | `method:${PaymentMethod}`;

export interface ReportExpenseEntry {
  id: string;
  year: number;
  month: number;
  amountCents: number;
  amount: number;
  categoryId: string | null;
  methodKey: string; // "card:<id>" ou "method:<payment_method>"
  methodLabel: string;
  methodColor: string;
  methodKind: "card" | "direct";
  cardId: string | null;
  paymentMethod: PaymentMethod;
  transaction: Transaction;
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
  name: string;
  icon: string;
  color: string;
  amountCents: number;
  amount: number;
  percentage: number;
  itemsCount: number;
}

export interface MonthlyEvolutionPoint {
  key: string;
  year: number;
  month: number;
  label: string; // Ex: "Dez/26"
  shortMonth: string; // Ex: "Dez"
  fullLabel: string; // Ex: "Dezembro 2026"
  totalAmount: number;
  totalCents: number;
  itemsCount: number;
  variationPercent: number | null;
}

export interface MethodBreakdownItem {
  key: string;
  label: string;
  shortLabel: string;
  color: string;
  kind: "card" | "direct";
  amountCents: number;
  amount: number;
  percentage: number;
  itemsCount: number;
}

export interface ReportInsights {
  totalSpent: number;
  totalSpentCents: number;
  itemsCount: number;
  dailyAverage: number;
  elapsedDays: number;
  topCategory: CategoryBreakdownItem | null;
  variationPercent: number | null;
  previousPeriodTotal: number;
  comparisonLabel: string;
}

export interface ReportsSummaryResult {
  periods: MonthPeriod[];
  periodDescription: string;
  entries: ReportExpenseEntry[];
  categoryBreakdown: CategoryBreakdownItem[];
  monthlyEvolution: MonthlyEvolutionPoint[];
  methodBreakdown: MethodBreakdownItem[];
  insights: ReportInsights;
}

const DIRECT_METHOD_COLORS: Record<PaymentMethod, string> = {
  pix: "#4E6E58",
  debit: "#C49A6C",
  cash: "#8C6D53",
  boleto: "#B85D43",
  transfer: "#5E5066",
  credit_card: "#7A746C",
};

const UNCATEGORIZED_COLOR = "#969087";

export function getDirectMethodColor(method: PaymentMethod): string {
  return DIRECT_METHOD_COLORS[method] ?? "#7A746C";
}

export function getPeriodsForPreset(
  preset: ReportPeriodPreset,
  today: YMD = getTodayYMD()
): MonthPeriod[] {
  switch (preset) {
    case "this_month":
      return [{ year: today.year, month: today.month }];
    case "last_month":
      return [addMonths(today.year, today.month, -1)];
    case "last_3_months":
      return [-2, -1, 0].map((offset) => addMonths(today.year, today.month, offset));
    case "last_6_months":
      return [-5, -4, -3, -2, -1, 0].map((offset) =>
        addMonths(today.year, today.month, offset)
      );
    case "year": {
      const months: MonthPeriod[] = [];
      for (let m = 1; m <= today.month; m++) {
        months.push({ year: today.year, month: m });
      }
      return months;
    }
  }
}

export function getPreviousPeriodsForPreset(
  preset: ReportPeriodPreset,
  today: YMD = getTodayYMD()
): { periods: MonthPeriod[]; comparisonLabel: string } {
  switch (preset) {
    case "this_month":
      return {
        periods: [addMonths(today.year, today.month, -1)],
        comparisonLabel: "vs mês anterior",
      };
    case "last_month":
      return {
        periods: [addMonths(today.year, today.month, -2)],
        comparisonLabel: "vs mês anterior",
      };
    case "last_3_months":
      return {
        periods: [-5, -4, -3].map((offset) =>
          addMonths(today.year, today.month, offset)
        ),
        comparisonLabel: "vs 3 meses anteriores",
      };
    case "last_6_months":
      return {
        periods: [-11, -10, -9, -8, -7, -6].map((offset) =>
          addMonths(today.year, today.month, offset)
        ),
        comparisonLabel: "vs 6 meses anteriores",
      };
    case "year": {
      const prevYearPeriods: MonthPeriod[] = [];
      for (let m = 1; m <= today.month; m++) {
        prevYearPeriods.push({ year: today.year - 1, month: m });
      }
      return {
        periods: prevYearPeriods,
        comparisonLabel: `vs mesmo período em ${today.year - 1}`,
      };
    }
  }
}

export function describeReportPeriod(
  preset: ReportPeriodPreset,
  periods: MonthPeriod[]
): string {
  if (periods.length === 0) return "";
  if (periods.length === 1) {
    return formatMonthYearFull(periods[0].year, periods[0].month);
  }
  const first = periods[0];
  const last = periods[periods.length - 1];
  if (preset === "year") {
    return `${formatMonthShort(first.month)} a ${formatMonthShort(
      last.month
    )} de ${last.year}`;
  }
  return `${formatMonthYearShort(first.year, first.month)} a ${formatMonthYearShort(
    last.year,
    last.month
  )}`;
}

/**
 * Calcula quantos dias de calendario compoem o conjunto de meses selecionado.
 * Para o mes corrente em andamento, considera os dias ja decorridos (ate today.day).
 */
export function countElapsedDaysInPeriods(
  periods: MonthPeriod[],
  today: YMD = getTodayYMD()
): number {
  let totalDays = 0;
  for (const period of periods) {
    if (period.year === today.year && period.month === today.month) {
      totalDays += Math.max(1, today.day);
    } else if (comparePeriods(period, { year: today.year, month: today.month }) < 0) {
      totalDays += getDaysInMonth(period.year, period.month);
    }
  }
  return Math.max(1, totalDays);
}

/**
 * Extrai todos os lancamentos de despesa contabilizados no consumo de um mes (year, month)
 * pelo criterio de competencia (data do gasto), independentemente do dia de fechamento da fatura:
 * - Avulsas (cartao ou metodos diretos): entram no mes da data da compra (purchase_date).
 * - Recorrentes (fixos): entram a partir do mes de inicio (purchase_date) em diante.
 * - Parceladas: entram mes a mes a partir do mes da compra (1 parcela por mes, sem inflar o mes).
 *
 * Observacao: o calculo de faturas reais de cartao (fechamento/vencimento) continua exclusivo
 * do billing-engine.ts em /cartoes/[id], Proximos Prazos e /parcelas.
 */
export function getMonthlyExpenseEntries(params: {
  year: number;
  month: number;
  cards: Card[];
  transactions: Transaction[];
  installments: Installment[];
  invoices?: Invoice[];
  today?: YMD;
}): ReportExpenseEntry[] {
  const {
    year,
    month,
    cards,
    transactions,
    installments,
  } = params;

  const entries: ReportExpenseEntry[] = [];
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const targetPeriod: MonthPeriod = { year, month };

  // Indexa parcelas por transaction_id para lookup O(1)
  const installmentsByTx = new Map<string, Installment[]>();
  for (const inst of installments) {
    const list = installmentsByTx.get(inst.transaction_id) ?? [];
    list.push(inst);
    installmentsByTx.set(inst.transaction_id, list);
  }

  for (const tx of transactions) {
    if (tx.type !== "expense") continue;

    const card =
      tx.payment_method === "credit_card" && tx.card_id
        ? cardMap.get(tx.card_id) ?? null
        : null;

    const methodKey = card ? `card:${card.id}` : `method:${tx.payment_method}`;
    const methodLabel = card
      ? card.name
      : tx.payment_method === "credit_card"
        ? "Cartão (outro)"
        : getPaymentMethodLabel(tx.payment_method);
    const methodColor = card
      ? card.custom_color || "#4A314D"
      : getDirectMethodColor(tx.payment_method);
    const methodKind: "card" | "direct" = card ? "card" : "direct";

    const parsedDate = parseISODate(tx.purchase_date);

    // 1) Compra parcelada: 1 parcela por mes a partir do mes da compra
    if (tx.is_installment && tx.total_installments > 1) {
      const monthOffset =
        (year - parsedDate.year) * 12 + (month - parsedDate.month);
      if (monthOffset < 0 || monthOffset >= tx.total_installments) {
        continue;
      }

      const installmentNumber = monthOffset + 1;
      const txInsts = installmentsByTx.get(tx.id);
      const matchedInst = txInsts?.find(
        (inst) => inst.installment_number === installmentNumber
      );

      let amountCents: number;
      if (matchedInst) {
        amountCents = toCents(Number(matchedInst.amount));
      } else {
        const schedule = buildBillingInstallmentSchedule({
          totalCents: toCents(Number(tx.total_amount)),
          totalInstallments: tx.total_installments,
          purchaseDateISO: tx.purchase_date,
          closingDay: null,
        });
        amountCents = schedule[monthOffset]?.amountCents ?? 0;
      }

      if (amountCents > 0) {
        entries.push({
          id: `${year}-${month}-inst-${tx.id}-${installmentNumber}`,
          year,
          month,
          amountCents,
          amount: fromCents(amountCents),
          categoryId: tx.category_id,
          methodKey,
          methodLabel,
          methodColor,
          methodKind,
          cardId: card?.id ?? null,
          paymentMethod: tx.payment_method,
          transaction: tx,
        });
      }
      continue;
    }

    // 2) Gasto recorrente (fixo): conta a partir do mes de inicio (purchase_date)
    if (tx.is_recurring) {
      if (
        comparePeriods(targetPeriod, {
          year: parsedDate.year,
          month: parsedDate.month,
        }) >= 0
      ) {
        const amountCents = toCents(Number(tx.total_amount));
        entries.push({
          id: `${year}-${month}-rec-${tx.id}`,
          year,
          month,
          amountCents,
          amount: fromCents(amountCents),
          categoryId: tx.category_id,
          methodKey,
          methodLabel,
          methodColor,
          methodKind,
          cardId: card?.id ?? null,
          paymentMethod: tx.payment_method,
          transaction: tx,
        });
      }
      continue;
    }

    // 3) Compra avulsa: conta no mes da data da compra
    if (parsedDate.year === year && parsedDate.month === month) {
      const amountCents = toCents(Number(tx.total_amount));
      entries.push({
        id: `${year}-${month}-single-${tx.id}`,
        year,
        month,
        amountCents,
        amount: fromCents(amountCents),
        categoryId: tx.category_id,
        methodKey,
        methodLabel,
        methodColor,
        methodKind,
        cardId: card?.id ?? null,
        paymentMethod: tx.payment_method,
        transaction: tx,
      });
    }
  }

  return entries;
}

function matchesMethodFilter(
  entry: ReportExpenseEntry,
  methodFilter: MethodFilterValue
): boolean {
  if (methodFilter === "all") return true;
  return entry.methodKey === methodFilter;
}

/**
 * Calcula o resumo completo para a tela de Relatorios (graficos + insights).
 */
export function buildReportsSummary(params: {
  preset: ReportPeriodPreset;
  methodFilter: MethodFilterValue;
  cards: Card[];
  categories: Category[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  today?: YMD;
}): ReportsSummaryResult {
  const {
    preset,
    methodFilter,
    cards,
    categories,
    transactions,
    installments,
    invoices,
    today = getTodayYMD(),
  } = params;

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const monthCache = new Map<string, ReportExpenseEntry[]>();

  function getMonthEntriesCached(period: MonthPeriod): ReportExpenseEntry[] {
    const key = periodKey(period.year, period.month);
    const cached = monthCache.get(key);
    if (cached) return cached;

    const computed = getMonthlyExpenseEntries({
      year: period.year,
      month: period.month,
      cards,
      transactions,
      installments,
      invoices,
      today,
    });
    monthCache.set(key, computed);
    return computed;
  }

  // 1) Entradas do periodo selecionado (com filtro de metodo aplicado)
  const periods = getPeriodsForPreset(preset, today);
  const entries: ReportExpenseEntry[] = [];

  for (const period of periods) {
    const monthEntries = getMonthEntriesCached(period);
    for (const entry of monthEntries) {
      if (matchesMethodFilter(entry, methodFilter)) {
        entries.push(entry);
      }
    }
  }

  const totalSpentCents = entries.reduce((sum, e) => sum + e.amountCents, 0);
  const totalSpent = fromCents(totalSpentCents);

  // 2) Grafico 1: Gastos por Categoria
  const categoryBuckets = new Map<
    string,
    { categoryId: string | null; amountCents: number; itemsCount: number }
  >();

  for (const entry of entries) {
    const key = entry.categoryId ?? "__uncategorized__";
    const prev = categoryBuckets.get(key) ?? {
      categoryId: entry.categoryId,
      amountCents: 0,
      itemsCount: 0,
    };
    categoryBuckets.set(key, {
      categoryId: entry.categoryId,
      amountCents: prev.amountCents + entry.amountCents,
      itemsCount: prev.itemsCount + 1,
    });
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(
    categoryBuckets.values()
  )
    .map((bucket) => {
      const cat = bucket.categoryId ? categoryMap.get(bucket.categoryId) : null;
      const percentage =
        totalSpentCents > 0
          ? Math.round((bucket.amountCents / totalSpentCents) * 1000) / 10
          : 0;
      return {
        categoryId: bucket.categoryId,
        name: cat?.name ?? "Sem categoria",
        icon: cat?.icon ?? "tag",
        color: cat?.color ?? UNCATEGORIZED_COLOR,
        amountCents: bucket.amountCents,
        amount: fromCents(bucket.amountCents),
        percentage,
        itemsCount: bucket.itemsCount,
      };
    })
    .sort((a, b) => b.amountCents - a.amountCents);

  // 3) Grafico 2: Evolucao Mensal (ultimos 6 meses comparando mes a mes)
  const evolutionPeriods = [-5, -4, -3, -2, -1, 0].map((offset) =>
    addMonths(today.year, today.month, offset)
  );

  const monthlyEvolution: MonthlyEvolutionPoint[] = [];
  for (let i = 0; i < evolutionPeriods.length; i++) {
    const period = evolutionPeriods[i];
    const monthEntries = getMonthEntriesCached(period).filter((e) =>
      matchesMethodFilter(e, methodFilter)
    );
    const monthCents = monthEntries.reduce((sum, e) => sum + e.amountCents, 0);
    const prevCents = i > 0 ? monthlyEvolution[i - 1].totalCents : 0;
    const variationPercent =
      i > 0 && prevCents > 0
        ? Math.round(((monthCents - prevCents) / prevCents) * 1000) / 10
        : null;

    monthlyEvolution.push({
      key: periodKey(period.year, period.month),
      year: period.year,
      month: period.month,
      label: formatMonthYearShort(period.year, period.month),
      shortMonth: formatMonthShort(period.month),
      fullLabel: formatMonthYearFull(period.year, period.month),
      totalAmount: fromCents(monthCents),
      totalCents: monthCents,
      itemsCount: monthEntries.length,
      variationPercent,
    });
  }

  // 4) Grafico 3: Divisao por Cartao / Metodo
  const methodBuckets = new Map<
    string,
    {
      key: string;
      label: string;
      color: string;
      kind: "card" | "direct";
      amountCents: number;
      itemsCount: number;
    }
  >();

  for (const entry of entries) {
    const prev = methodBuckets.get(entry.methodKey) ?? {
      key: entry.methodKey,
      label: entry.methodLabel,
      color: entry.methodColor,
      kind: entry.methodKind,
      amountCents: 0,
      itemsCount: 0,
    };
    methodBuckets.set(entry.methodKey, {
      ...prev,
      amountCents: prev.amountCents + entry.amountCents,
      itemsCount: prev.itemsCount + 1,
    });
  }

  const methodBreakdown: MethodBreakdownItem[] = Array.from(
    methodBuckets.values()
  )
    .map((bucket) => {
      const percentage =
        totalSpentCents > 0
          ? Math.round((bucket.amountCents / totalSpentCents) * 1000) / 10
          : 0;
      const shortLabel =
        bucket.label.length > 16
          ? `${bucket.label.slice(0, 15)}…`
          : bucket.label;
      return {
        ...bucket,
        shortLabel,
        amount: fromCents(bucket.amountCents),
        percentage,
      };
    })
    .sort((a, b) => b.amountCents - a.amountCents);

  // 5) Insights do periodo selecionado
  const { periods: prevPeriods, comparisonLabel } = getPreviousPeriodsForPreset(
    preset,
    today
  );
  let previousCents = 0;
  for (const period of prevPeriods) {
    const prevEntries = getMonthEntriesCached(period).filter((e) =>
      matchesMethodFilter(e, methodFilter)
    );
    for (const e of prevEntries) {
      previousCents += e.amountCents;
    }
  }

  const variationPercent =
    previousCents > 0
      ? Math.round(((totalSpentCents - previousCents) / previousCents) * 1000) /
        10
      : null;

  const elapsedDays = countElapsedDaysInPeriods(periods, today);
  const dailyAverage = fromCents(Math.round(totalSpentCents / elapsedDays));

  return {
    periods,
    periodDescription: describeReportPeriod(preset, periods),
    entries,
    categoryBreakdown,
    monthlyEvolution,
    methodBreakdown,
    insights: {
      totalSpent,
      totalSpentCents,
      itemsCount: entries.length,
      dailyAverage,
      elapsedDays,
      topCategory: categoryBreakdown[0] ?? null,
      variationPercent,
      previousPeriodTotal: fromCents(previousCents),
      comparisonLabel,
    },
  };
}

/**
 * Calcula consumo do mes atual por categoria e global para o Sistema de Metas.
 */
export function buildMonthlySpendingByCategory(params: {
  year: number;
  month: number;
  cards: Card[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  today?: YMD;
}): {
  totalSpent: number;
  totalSpentCents: number;
  byCategoryId: Map<string, number>; // categoryId -> valor em reais
} {
  const entries = getMonthlyExpenseEntries(params);
  let totalSpentCents = 0;
  const centsMap = new Map<string, number>();

  for (const entry of entries) {
    totalSpentCents += entry.amountCents;
    if (entry.categoryId) {
      centsMap.set(
        entry.categoryId,
        (centsMap.get(entry.categoryId) ?? 0) + entry.amountCents
      );
    }
  }

  const byCategoryId = new Map<string, number>();
  for (const [catId, cents] of centsMap.entries()) {
    byCategoryId.set(catId, fromCents(cents));
  }

  return {
    totalSpent: fromCents(totalSpentCents),
    totalSpentCents,
    byCategoryId,
  };
}

export interface CashflowMonthPoint {
  key: string;
  year: number;
  month: number;
  shortMonth: string;
  fullLabel: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  incomeAmount: number;
  expenseAmount: number;
  netAmount: number;
}

export interface CashflowComparisonSummary {
  periodTotalIncome: number;
  periodTotalExpense: number;
  periodNetBalance: number;
  periodNetBalanceCents: number;
  savingsRatePercent: number | null;
  monthlySeries: CashflowMonthPoint[];
}

/**
 * Soma receitas do mes (avulsas no mes + receitas recorrentes a partir da data de inicio).
 */
export function getMonthlyIncomeCents(params: {
  year: number;
  month: number;
  transactions: Transaction[];
}): number {
  const { year, month, transactions } = params;
  const targetPeriod: MonthPeriod = { year, month };
  let totalCents = 0;

  for (const tx of transactions) {
    if (tx.type !== "income") continue;
    const parsed = parseISODate(tx.purchase_date);

    if (tx.is_recurring) {
      if (
        comparePeriods(targetPeriod, {
          year: parsed.year,
          month: parsed.month,
        }) >= 0
      ) {
        totalCents += toCents(Number(tx.total_amount));
      }
      continue;
    }

    if (parsed.year === year && parsed.month === month) {
      totalCents += toCents(Number(tx.total_amount));
    }
  }

  return totalCents;
}

/**
 * Comparativo Entradas vs Saidas para o Modulo 1 (Saldo, Contas e Receitas) nos Relatorios.
 */
export function buildCashflowComparison(params: {
  preset: ReportPeriodPreset;
  cards: Card[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  today?: YMD;
}): CashflowComparisonSummary {
  const {
    preset,
    cards,
    transactions,
    installments,
    invoices,
    today = getTodayYMD(),
  } = params;

  const selectedPeriods = getPeriodsForPreset(preset, today);
  let periodIncomeCents = 0;
  let periodExpenseCents = 0;

  for (const period of selectedPeriods) {
    periodIncomeCents += getMonthlyIncomeCents({
      year: period.year,
      month: period.month,
      transactions,
    });
    const expEntries = getMonthlyExpenseEntries({
      year: period.year,
      month: period.month,
      cards,
      transactions,
      installments,
      invoices,
      today,
    });
    for (const entry of expEntries) {
      periodExpenseCents += entry.amountCents;
    }
  }

  const periodNetBalanceCents = periodIncomeCents - periodExpenseCents;
  const savingsRatePercent =
    periodIncomeCents > 0
      ? Math.round((periodNetBalanceCents / periodIncomeCents) * 1000) / 10
      : null;

  // Serie dos ultimos 6 meses para o grafico comparativo
  const seriesPeriods = [-5, -4, -3, -2, -1, 0].map((offset) =>
    addMonths(today.year, today.month, offset)
  );

  const monthlySeries: CashflowMonthPoint[] = seriesPeriods.map((period) => {
    const incomeCents = getMonthlyIncomeCents({
      year: period.year,
      month: period.month,
      transactions,
    });
    const expEntries = getMonthlyExpenseEntries({
      year: period.year,
      month: period.month,
      cards,
      transactions,
      installments,
      invoices,
      today,
    });
    const expenseCents = expEntries.reduce((sum, e) => sum + e.amountCents, 0);
    const netCents = incomeCents - expenseCents;

    return {
      key: periodKey(period.year, period.month),
      year: period.year,
      month: period.month,
      shortMonth: formatMonthShort(period.month),
      fullLabel: formatMonthYearFull(period.year, period.month),
      incomeCents,
      expenseCents,
      netCents,
      incomeAmount: fromCents(incomeCents),
      expenseAmount: fromCents(expenseCents),
      netAmount: fromCents(netCents),
    };
  });

  return {
    periodTotalIncome: fromCents(periodIncomeCents),
    periodTotalExpense: fromCents(periodExpenseCents),
    periodNetBalance: fromCents(periodNetBalanceCents),
    periodNetBalanceCents,
    savingsRatePercent,
    monthlySeries,
  };
}
