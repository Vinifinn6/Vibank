import type { Card, Installment, Invoice, Transaction } from "@/types/database";

export interface YMD {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface MonthPeriod {
  year: number;
  month: number; // 1..12
}

const MONTHS_SHORT_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const MONTHS_FULL_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const MS_PER_DAY = 86_400_000;

// ============================================================================
// PRIMITIVAS DE CALENDARIO E PRECISAO EM CENTAVOS
// ============================================================================

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Retorna a quantidade exata de dias de um mes (28, 29 em bissexto, 30 ou 31).
 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * Ajusta um dia alvo (1..31) para o ultimo dia valido daquele mes/ano.
 * Ex: dia 31 em Fev/2026 -> 28; dia 31 em Fev/2028 (bissexto) -> 29; dia 31 em Abr -> 30.
 */
export function clampDayToMonth(
  year: number,
  month: number,
  day: number
): number {
  const safeDay = Math.max(1, Math.floor(day));
  return Math.min(safeDay, getDaysInMonth(year, month));
}

/**
 * Soma ou subtrai meses lidando perfeitamente com viradas de ano positivas e negativas.
 */
export function addMonths(
  year: number,
  month: number,
  deltaMonths: number
): MonthPeriod {
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = (((zeroBased % 12) + 12) % 12) + 1;
  return { year: nextYear, month: nextMonth };
}

export function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function comparePeriods(a: MonthPeriod, b: MonthPeriod): number {
  if (a.year !== b.year) return a.year - b.year;
  return a.month - b.month;
}

export function parseISODate(isoDate: string): YMD {
  const [yStr, mStr, dStr] = isoDate.split("-");
  const now = new Date();
  const year = Number(yStr) || now.getFullYear();
  const month = Math.min(12, Math.max(1, Number(mStr) || now.getMonth() + 1));
  const rawDay = Number(dStr) || now.getDate();
  const day = clampDayToMonth(year, month, rawDay);
  return { year, month, day };
}

export function formatYMDToISO(date: YMD): string {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(
    date.day
  ).padStart(2, "0")}`;
}

export function getTodayYMD(referenceDate: Date = new Date()): YMD {
  return {
    year: referenceDate.getFullYear(),
    month: referenceDate.getMonth() + 1,
    day: referenceDate.getDate(),
  };
}

export function compareYMD(a: YMD, b: YMD): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

/**
 * Diferenca exata em dias de calendario (to - from) usando UTC para evitar desvios de horario de verao.
 */
export function diffCalendarDays(from: YMD, to: YMD): number {
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

export function formatMonthYearFull(year: number, month: number): string {
  const label = MONTHS_FULL_PT[month - 1] ?? "";
  return `${label} ${year}`;
}

export function formatMonthShort(month: number): string {
  return MONTHS_SHORT_PT[month - 1] ?? "";
}

export function formatMonthYearShort(year: number, month: number): string {
  const shortMonth = MONTHS_SHORT_PT[month - 1] ?? "";
  return `${shortMonth}/${String(year).slice(-2)}`;
}

export function formatYMDShortPT(date: YMD, referenceYear?: number): string {
  const day = String(date.day).padStart(2, "0");
  const monthShort = MONTHS_SHORT_PT[date.month - 1] ?? "";
  if (referenceYear !== undefined && date.year !== referenceYear) {
    return `${day} ${monthShort} ${date.year}`;
  }
  return `${day} ${monthShort}`;
}

// ============================================================================
// REGRA REAL DE CARTAO DE CREDITO BRASILEIRO
// ============================================================================

/**
 * Determina em qual fatura (mes/ano) uma compra no cartao cai:
 * - Se o dia da compra for ANTERIOR ao dia de fechamento efetivo do mes: entra na fatura do mes atual.
 * - Se for NO DIA ou APOS o dia de fechamento efetivo do mes: vai para a fatura do mes seguinte.
 */
export function getInvoicePeriodForPurchase(
  purchaseDateISO: string,
  closingDay: number
): MonthPeriod {
  const purchase = parseISODate(purchaseDateISO);
  const effectiveClosing = clampDayToMonth(
    purchase.year,
    purchase.month,
    closingDay
  );

  if (purchase.day < effectiveClosing) {
    return { year: purchase.year, month: purchase.month };
  }

  return addMonths(purchase.year, purchase.month, 1);
}

/**
 * Calcula as datas exatas de fechamento e vencimento de uma fatura (year, month).
 * - Fechamento: (year, month, clamp(closing_day)).
 * - Vencimento:
 *   - Se due_day > closing_day: vence no mesmo mes (year, month, clamp(due_day)).
 *   - Se due_day <= closing_day: vence no mes seguinte (ex: fecha dia 25, vence dia 05 do proximo mes).
 */
export function getInvoiceDates(
  card: Pick<Card, "closing_day" | "due_day">,
  year: number,
  month: number
): { closingDate: YMD; dueDate: YMD } {
  const closingDate: YMD = {
    year,
    month,
    day: clampDayToMonth(year, month, card.closing_day),
  };

  if (card.due_day > card.closing_day) {
    const dueDate: YMD = {
      year,
      month,
      day: clampDayToMonth(year, month, card.due_day),
    };
    return { closingDate, dueDate };
  }

  const next = addMonths(year, month, 1);
  const dueDate: YMD = {
    year: next.year,
    month: next.month,
    day: clampDayToMonth(next.year, next.month, card.due_day),
  };
  return { closingDate, dueDate };
}

/**
 * Gera o cronograma de parcelas respeitando:
 * - Regra do dia de fechamento na 1a parcela (quando ha closingDay de cartao de credito).
 * - Virada de ano automatica.
 * - Divisao exata em centavos (eventual diferenca de centavos alocada na 1a parcela).
 */
export function buildBillingInstallmentSchedule(params: {
  totalCents: number;
  totalInstallments: number;
  purchaseDateISO: string;
  closingDay?: number | null;
}): Array<{
  installment_number: number;
  total_installments: number;
  amount: number;
  amountCents: number;
  reference_month: number;
  reference_year: number;
}> {
  const { totalCents, totalInstallments, purchaseDateISO, closingDay } = params;
  const count = Math.max(1, Math.min(120, Math.floor(totalInstallments)));
  const safeTotalCents = Math.max(count, Math.round(totalCents));
  const baseCents = Math.floor(safeTotalCents / count);
  const remainderCents = safeTotalCents - baseCents * count;

  const firstPeriod: MonthPeriod =
    typeof closingDay === "number" && closingDay >= 1 && closingDay <= 31
      ? getInvoicePeriodForPurchase(purchaseDateISO, closingDay)
      : (() => {
          const parsed = parseISODate(purchaseDateISO);
          return { year: parsed.year, month: parsed.month };
        })();

  const rows = [];
  for (let i = 0; i < count; i++) {
    const period = addMonths(firstPeriod.year, firstPeriod.month, i);
    const amountCents = i === 0 ? baseCents + remainderCents : baseCents;

    rows.push({
      installment_number: i + 1,
      total_installments: count,
      amount: fromCents(amountCents),
      amountCents,
      reference_month: period.month,
      reference_year: period.year,
    });
  }

  return rows;
}

// ============================================================================
// SELO "MELHOR DIA DE COMPRA"
// ============================================================================

export interface BestPurchaseDayInfo {
  isBestDay: boolean; // Hoje e exatamente o dia do fechamento (prazo maximo absoluto)
  isBestWindow: boolean; // Hoje esta no periodo logo apos o fechamento (0 a 4 dias)
  daysToPay: number; // Quantos dias faltam de hoje ate o vencimento da fatura onde a compra cairia
  daysSinceClosing: number;
  targetInvoicePeriod: MonthPeriod;
  targetDueDate: YMD;
  nextBestDate: YMD;
  badgeLabel: string | null;
}

export function getBestPurchaseDayInfo(
  card: Pick<Card, "closing_day" | "due_day">,
  today: YMD = getTodayYMD()
): BestPurchaseDayInfo {
  const todayISO = formatYMDToISO(today);
  const targetInvoicePeriod = getInvoicePeriodForPurchase(
    todayISO,
    card.closing_day
  );
  const { dueDate: targetDueDate } = getInvoiceDates(
    card,
    targetInvoicePeriod.year,
    targetInvoicePeriod.month
  );

  const daysToPay = Math.max(0, diffCalendarDays(today, targetDueDate));

  const thisMonthClosingDay = clampDayToMonth(
    today.year,
    today.month,
    card.closing_day
  );
  const thisMonthClosing: YMD = {
    year: today.year,
    month: today.month,
    day: thisMonthClosingDay,
  };

  let mostRecentClosing: YMD;
  let nextBestDate: YMD;

  if (today.day >= thisMonthClosingDay) {
    mostRecentClosing = thisMonthClosing;
    const nextMonth = addMonths(today.year, today.month, 1);
    nextBestDate = {
      year: nextMonth.year,
      month: nextMonth.month,
      day: clampDayToMonth(nextMonth.year, nextMonth.month, card.closing_day),
    };
  } else {
    const prevMonth = addMonths(today.year, today.month, -1);
    mostRecentClosing = {
      year: prevMonth.year,
      month: prevMonth.month,
      day: clampDayToMonth(prevMonth.year, prevMonth.month, card.closing_day),
    };
    nextBestDate = thisMonthClosing;
  }

  const daysSinceClosing = diffCalendarDays(mostRecentClosing, today);
  const isBestDay = daysSinceClosing === 0;
  const isBestWindow = daysSinceClosing >= 0 && daysSinceClosing <= 4;

  let badgeLabel: string | null = null;
  if (isBestDay) {
    badgeLabel = `Melhor dia · ${daysToPay} dias p/ pagar`;
  } else if (isBestWindow) {
    badgeLabel = `Melhor período · ${daysToPay} dias p/ pagar`;
  }

  return {
    isBestDay,
    isBestWindow,
    daysToPay,
    daysSinceClosing,
    targetInvoicePeriod,
    targetDueDate,
    nextBestDate,
    badgeLabel,
  };
}

// ============================================================================
// MOTOR DE CALCULO DE FATURA MENSAL E LIMITE UTILIZADO
// ============================================================================

export type InvoiceStatus = "open" | "closed" | "paid";

export interface InvoiceLineItem {
  id: string;
  kind: "single" | "installment" | "recurring";
  transaction: Transaction;
  installment?: Installment;
  amount: number;
  amountCents: number;
  dateISO: string;
  isPaid: boolean;
  installmentLabel?: string;
}

export interface InvoiceBreakdown {
  singlePurchasesTotal: number;
  installmentsTotal: number;
  recurringTotal: number;
  singleCount: number;
  installmentsCount: number;
  recurringCount: number;
}

export interface CardInvoiceSummary {
  cardId: string;
  year: number;
  month: number;
  closingDate: YMD;
  dueDate: YMD;
  status: InvoiceStatus;
  isOverdue: boolean;
  paidAt: string | null;
  persistedInvoiceId: string | null;
  totalAmount: number;
  totalCents: number;
  breakdown: InvoiceBreakdown;
  items: InvoiceLineItem[];
}

export function calculateCardInvoice(params: {
  card: Card;
  year: number;
  month: number;
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  today?: YMD;
}): CardInvoiceSummary {
  const {
    card,
    year,
    month,
    transactions,
    installments,
    invoices,
    today = getTodayYMD(),
  } = params;

  const targetPeriod: MonthPeriod = { year, month };
  const { closingDate, dueDate } = getInvoiceDates(card, year, month);

  const persistedInvoice = invoices.find(
    (inv) =>
      inv.card_id === card.id && inv.year === year && inv.month === month
  );

  const cardTransactions = transactions.filter(
    (tx) =>
      tx.type === "expense" &&
      tx.payment_method === "credit_card" &&
      tx.card_id === card.id
  );

  // Indexa parcelas por transaction_id para lookup O(1)
  const installmentsByTx = new Map<string, Installment[]>();
  for (const inst of installments) {
    const list = installmentsByTx.get(inst.transaction_id) ?? [];
    list.push(inst);
    installmentsByTx.set(inst.transaction_id, list);
  }

  const items: InvoiceLineItem[] = [];
  let singleCents = 0;
  let installmentsCents = 0;
  let recurringCents = 0;
  let singleCount = 0;
  let installmentsCount = 0;
  let recurringCount = 0;

  const isInvoicePaid = persistedInvoice?.status === "paid";

  for (const tx of cardTransactions) {
    // (1) Compras parceladas: usa as parcelas registradas na tabela installments
    if (tx.is_installment && tx.total_installments > 1) {
      const txInstallments = installmentsByTx.get(tx.id);

      if (txInstallments && txInstallments.length > 0) {
        const matching = txInstallments.find(
          (inst) =>
            inst.reference_year === year && inst.reference_month === month
        );

        if (matching) {
          const amountCents = toCents(Number(matching.amount));
          installmentsCents += amountCents;
          installmentsCount += 1;

          items.push({
            id: `inst-${matching.id}`,
            kind: "installment",
            transaction: tx,
            installment: matching,
            amount: fromCents(amountCents),
            amountCents,
            dateISO: tx.purchase_date,
            isPaid: isInvoicePaid || matching.payment_status === "paid",
            installmentLabel: `${matching.installment_number}/${matching.total_installments}`,
          });
        }
      } else {
        // Fallback de seguranca caso alguma compra parcelada nao tenha linhas em installments
        const schedule = buildBillingInstallmentSchedule({
          totalCents: toCents(Number(tx.total_amount)),
          totalInstallments: tx.total_installments,
          purchaseDateISO: tx.purchase_date,
          closingDay: card.closing_day,
        });
        const matching = schedule.find(
          (row) => row.reference_year === year && row.reference_month === month
        );
        if (matching) {
          installmentsCents += matching.amountCents;
          installmentsCount += 1;

          items.push({
            id: `inst-fallback-${tx.id}-${matching.installment_number}`,
            kind: "installment",
            transaction: tx,
            amount: matching.amount,
            amountCents: matching.amountCents,
            dateISO: tx.purchase_date,
            isPaid: isInvoicePaid,
            installmentLabel: `${matching.installment_number}/${matching.total_installments}`,
          });
        }
      }
      continue;
    }

    // (2) Assinaturas / gastos recorrentes cadastrados no cartao
    if (tx.is_recurring) {
      const firstPeriod = getInvoicePeriodForPurchase(
        tx.purchase_date,
        card.closing_day
      );
      if (comparePeriods(targetPeriod, firstPeriod) >= 0) {
        const amountCents = toCents(Number(tx.total_amount));
        recurringCents += amountCents;
        recurringCount += 1;

        const recurringDay = clampDayToMonth(
          year,
          month,
          tx.recurrence_day ?? parseISODate(tx.purchase_date).day
        );
        const dateISO = formatYMDToISO({ year, month, day: recurringDay });

        items.push({
          id: `rec-${tx.id}-${year}-${month}`,
          kind: "recurring",
          transaction: tx,
          amount: fromCents(amountCents),
          amountCents,
          dateISO,
          isPaid: isInvoicePaid,
        });
      }
      continue;
    }

    // (3) Compra avulsa: respeita estritamente a regra do dia_fechamento
    const purchasePeriod = getInvoicePeriodForPurchase(
      tx.purchase_date,
      card.closing_day
    );
    if (
      purchasePeriod.year === year &&
      purchasePeriod.month === month
    ) {
      const amountCents = toCents(Number(tx.total_amount));
      singleCents += amountCents;
      singleCount += 1;

      items.push({
        id: `single-${tx.id}`,
        kind: "single",
        transaction: tx,
        amount: fromCents(amountCents),
        amountCents,
        dateISO: tx.purchase_date,
        isPaid: isInvoicePaid,
      });
    }
  }

  // Ordena os itens por data mais recente primeiro (com recorrentes agrupados de forma limpa)
  items.sort((a, b) => b.dateISO.localeCompare(a.dateISO));

  const totalCents = singleCents + installmentsCents + recurringCents;
  const totalAmount = fromCents(totalCents);

  // Determina status da fatura: Paga -> Fechada (hoje >= fechamento) -> Aberta
  let status: InvoiceStatus;
  if (persistedInvoice?.status === "paid") {
    status = "paid";
  } else if (
    persistedInvoice?.status === "closed" ||
    compareYMD(today, closingDate) >= 0
  ) {
    status = "closed";
  } else {
    status = "open";
  }

  const isOverdue =
    status !== "paid" && totalCents > 0 && compareYMD(today, dueDate) > 0;

  return {
    cardId: card.id,
    year,
    month,
    closingDate,
    dueDate,
    status,
    isOverdue,
    paidAt: persistedInvoice?.paid_at ?? null,
    persistedInvoiceId: persistedInvoice?.id ?? null,
    totalAmount,
    totalCents,
    breakdown: {
      singlePurchasesTotal: fromCents(singleCents),
      installmentsTotal: fromCents(installmentsCents),
      recurringTotal: fromCents(recurringCents),
      singleCount,
      installmentsCount,
      recurringCount,
    },
    items,
  };
}

/**
 * Escolhe o mes padrao ideal para abrir a fatura de um cartao:
 * - Se a fatura do mes atual ja foi paga, avanca para a proxima fatura aberta.
 * - Se ja passou do fechamento e a fatura do mes atual esta zerada, mostra a proxima fatura (ciclo aberto).
 * - Caso contrario, mostra a fatura do mes atual (aberta ou fechada aguardando pagamento).
 */
export function getDefaultCardInvoicePeriod(params: {
  card: Card;
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  today?: YMD;
}): MonthPeriod {
  const { card, transactions, installments, invoices, today = getTodayYMD() } =
    params;

  const currentSummary = calculateCardInvoice({
    card,
    year: today.year,
    month: today.month,
    transactions,
    installments,
    invoices,
    today,
  });

  if (currentSummary.status === "paid") {
    return addMonths(today.year, today.month, 1);
  }

  if (
    currentSummary.status === "closed" &&
    currentSummary.totalCents === 0
  ) {
    return addMonths(today.year, today.month, 1);
  }

  return { year: today.year, month: today.month };
}

/**
 * Calcula o limite real ocupado em um cartao brasileiro:
 * - Compras avulsas cujas faturas ainda NAO foram marcadas como pagas
 * - Todas as parcelas ainda NAO pagas (comprometem o limite ate a quitacao)
 * - Assinaturas/recorrentes ativas na fatura corrente nao paga
 */
export function calculateCardUsedLimit(params: {
  card: Card;
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  today?: YMD;
}): {
  usedLimit: number;
  availableLimit: number;
  usedPercent: number;
} {
  const { card, transactions, installments, invoices, today = getTodayYMD() } =
    params;

  const paidInvoiceKeys = new Set(
    invoices
      .filter((inv) => inv.card_id === card.id && inv.status === "paid")
      .map((inv) => periodKey(inv.year, inv.month))
  );

  const cardTransactions = transactions.filter(
    (tx) =>
      tx.type === "expense" &&
      tx.payment_method === "credit_card" &&
      tx.card_id === card.id
  );

  const installmentsByTx = new Map<string, Installment[]>();
  for (const inst of installments) {
    const list = installmentsByTx.get(inst.transaction_id) ?? [];
    list.push(inst);
    installmentsByTx.set(inst.transaction_id, list);
  }

  const activePeriod = getDefaultCardInvoicePeriod({
    card,
    transactions,
    installments,
    invoices,
    today,
  });

  let usedCents = 0;

  for (const tx of cardTransactions) {
    if (tx.is_installment && tx.total_installments > 1) {
      const txInstallments = installmentsByTx.get(tx.id);
      if (txInstallments && txInstallments.length > 0) {
        for (const inst of txInstallments) {
          const instPeriodKey = periodKey(
            inst.reference_year,
            inst.reference_month
          );
          if (
            inst.payment_status !== "paid" &&
            !paidInvoiceKeys.has(instPeriodKey)
          ) {
            usedCents += toCents(Number(inst.amount));
          }
        }
      } else {
        usedCents += toCents(Number(tx.total_amount));
      }
      continue;
    }

    if (tx.is_recurring) {
      const firstPeriod = getInvoicePeriodForPurchase(
        tx.purchase_date,
        card.closing_day
      );
      if (
        comparePeriods(activePeriod, firstPeriod) >= 0 &&
        !paidInvoiceKeys.has(periodKey(activePeriod.year, activePeriod.month))
      ) {
        usedCents += toCents(Number(tx.total_amount));
      }
      continue;
    }

    // Compra avulsa
    const period = getInvoicePeriodForPurchase(
      tx.purchase_date,
      card.closing_day
    );
    if (!paidInvoiceKeys.has(periodKey(period.year, period.month))) {
      usedCents += toCents(Number(tx.total_amount));
    }
  }

  const creditLimit = Number(card.credit_limit) || 0;
  const usedLimit = fromCents(usedCents);
  const availableLimit = Math.max(0, fromCents(toCents(creditLimit) - usedCents));
  const usedPercent =
    creditLimit > 0
      ? Math.min(100, Math.round((usedLimit / creditLimit) * 100))
      : 0;

  return { usedLimit, availableLimit, usedPercent };
}

// ============================================================================
// MOTOR DE PARCELAMENTOS E LINHA DO TEMPO DO ALIVIO
// ============================================================================

export interface InstallmentPlanSummary {
  transaction: Transaction;
  card: Card | null;
  installments: Installment[];
  paidCount: number;
  pendingCount: number;
  totalCount: number;
  progressPercent: number;
  installmentAmount: number;
  remainingAmount: number;
  paidAmount: number;
  firstPeriod: MonthPeriod;
  lastPeriod: MonthPeriod;
  nextPendingInstallment: Installment | null;
  isCompleted: boolean;
}

export function buildInstallmentPlans(params: {
  transactions: Transaction[];
  installments: Installment[];
  cards: Card[];
}): InstallmentPlanSummary[] {
  const { transactions, installments, cards } = params;
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  const installmentsByTx = new Map<string, Installment[]>();
  for (const inst of installments) {
    const list = installmentsByTx.get(inst.transaction_id) ?? [];
    list.push(inst);
    installmentsByTx.set(inst.transaction_id, list);
  }

  const plans: InstallmentPlanSummary[] = [];

  for (const tx of transactions) {
    if (!tx.is_installment || tx.total_installments <= 1) continue;

    const txInsts = [...(installmentsByTx.get(tx.id) ?? [])].sort(
      (a, b) => a.installment_number - b.installment_number
    );

    if (txInsts.length === 0) continue;

    const paidInsts = txInsts.filter((i) => i.payment_status === "paid");
    const pendingInsts = txInsts.filter((i) => i.payment_status !== "paid");
    const totalCount = txInsts.length;
    const paidCount = paidInsts.length;
    const pendingCount = pendingInsts.length;

    const remainingCents = pendingInsts.reduce(
      (sum, i) => sum + toCents(Number(i.amount)),
      0
    );
    const paidCents = paidInsts.reduce(
      (sum, i) => sum + toCents(Number(i.amount)),
      0
    );

    const nextPending = pendingInsts[0] ?? null;
    const representative = nextPending ?? txInsts[txInsts.length - 1];
    const first = txInsts[0];
    const last = txInsts[txInsts.length - 1];

    plans.push({
      transaction: tx,
      card: tx.card_id ? cardMap.get(tx.card_id) ?? null : null,
      installments: txInsts,
      paidCount,
      pendingCount,
      totalCount,
      progressPercent: Math.round((paidCount / totalCount) * 100),
      installmentAmount: Number(representative.amount),
      remainingAmount: fromCents(remainingCents),
      paidAmount: fromCents(paidCents),
      firstPeriod: {
        year: first.reference_year,
        month: first.reference_month,
      },
      lastPeriod: {
        year: last.reference_year,
        month: last.reference_month,
      },
      nextPendingInstallment: nextPending,
      isCompleted: pendingCount === 0,
    });
  }

  // Ativos primeiro (ordenados pelo mes de quitacao mais proximo), depois quitados
  plans.sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    const byEnd = comparePeriods(a.lastPeriod, b.lastPeriod);
    if (byEnd !== 0) return byEnd;
    return b.remainingAmount - a.remainingAmount;
  });

  return plans;
}

export interface ReliefTimelinePoint {
  key: string;
  year: number;
  month: number;
  label: string; // Ex: "Dez/26"
  shortMonth: string; // Ex: "Dez"
  fullLabel: string; // Ex: "Dezembro 2026"
  committedAmount: number; // Parcelas pendentes naquele mes
  committedCents: number;
  activeInstallmentsCount: number;
  reliefDelta: number; // Quanto caiu em relacao ao mes anterior (positivo = alivio)
}

export function buildReliefTimeline(params: {
  transactions: Transaction[];
  installments: Installment[];
  today?: YMD;
  monthsCount?: number;
}): ReliefTimelinePoint[] {
  const {
    transactions,
    installments,
    today = getTodayYMD(),
    monthsCount = 12,
  } = params;

  const validTxIds = new Set(
    transactions
      .filter((tx) => tx.is_installment && tx.total_installments > 1)
      .map((tx) => tx.id)
  );

  const byPeriod = new Map<string, { cents: number; count: number }>();

  for (const inst of installments) {
    if (!validTxIds.has(inst.transaction_id)) continue;
    if (inst.payment_status === "paid") continue;

    const key = periodKey(inst.reference_year, inst.reference_month);
    const prev = byPeriod.get(key) ?? { cents: 0, count: 0 };
    byPeriod.set(key, {
      cents: prev.cents + toCents(Number(inst.amount)),
      count: prev.count + 1,
    });
  }

  const points: ReliefTimelinePoint[] = [];

  for (let offset = 0; offset < monthsCount; offset++) {
    const period = addMonths(today.year, today.month, offset);
    const key = periodKey(period.year, period.month);
    const bucket = byPeriod.get(key) ?? { cents: 0, count: 0 };
    const committedAmount = fromCents(bucket.cents);
    const prevAmount = offset > 0 ? points[offset - 1].committedAmount : committedAmount;

    points.push({
      key,
      year: period.year,
      month: period.month,
      label: formatMonthYearShort(period.year, period.month),
      shortMonth: formatMonthShort(period.month),
      fullLabel: formatMonthYearFull(period.year, period.month),
      committedAmount,
      committedCents: bucket.cents,
      activeInstallmentsCount: bucket.count,
      reliefDelta:
        offset > 0 ? fromCents(toCents(prevAmount) - bucket.cents) : 0,
    });
  }

  return points;
}

// ============================================================================
// SIMULADOR "POSSO COMPRAR ISSO?" (100% EM MEMORIA — ZERO ESCRITA NO BANCO)
// ============================================================================

export interface SimulationMonthRow {
  key: string;
  year: number;
  month: number;
  label: string;
  fullLabel: string;
  cardInvoiceBefore: number;
  addedAmount: number;
  cardInvoiceAfter: number;
  totalMonthlyBefore: number;
  totalMonthlyAfter: number;
  exceedsGoal: boolean;
  goalOverflow: number;
}

export interface PurchaseSimulationResult {
  firstPeriod: MonthPeriod;
  lastPeriod: MonthPeriod;
  installmentAmount: number;
  months: SimulationMonthRow[];
  cardAvailableLimit: number;
  exceedsCardLimit: boolean;
  cardLimitOverflow: number;
  exceededGoalMonthsCount: number;
  peakMonthlyTotal: number;
  peakMonthLabel: string;
}

export function simulatePurchaseImpact(params: {
  amountCents: number;
  totalInstallments: number;
  selectedCard: Card;
  purchaseDateISO: string;
  allCards: Card[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  monthlyGoal: number;
  today?: YMD;
}): PurchaseSimulationResult {
  const {
    amountCents,
    totalInstallments,
    selectedCard,
    purchaseDateISO,
    allCards,
    transactions,
    installments,
    invoices,
    monthlyGoal,
    today = getTodayYMD(),
  } = params;

  const schedule = buildBillingInstallmentSchedule({
    totalCents: amountCents,
    totalInstallments,
    purchaseDateISO,
    closingDay: selectedCard.closing_day,
  });

  const addedByPeriod = new Map<string, number>();
  for (const row of schedule) {
    addedByPeriod.set(
      periodKey(row.reference_year, row.reference_month),
      row.amountCents
    );
  }

  const firstPeriod: MonthPeriod = {
    year: schedule[0].reference_year,
    month: schedule[0].reference_month,
  };
  const lastPeriod: MonthPeriod = {
    year: schedule[schedule.length - 1].reference_year,
    month: schedule[schedule.length - 1].reference_month,
  };

  // Gastos recorrentes fora do cartao (Pix/Boleto/Debito) que tambem entram no orcamento mensal
  const nonCardRecurringTransactions = transactions.filter(
    (tx) =>
      tx.type === "expense" &&
      tx.is_recurring &&
      tx.payment_method !== "credit_card"
  );

  // Calcula quantos meses exibir a partir da 1a parcela (minimo 6, maximo 12)
  const startMonthOffset = Math.max(
    0,
    (firstPeriod.year - today.year) * 12 + (firstPeriod.month - today.month)
  );
  const horizonMonths = Math.max(
    6,
    Math.min(12, totalInstallments + (startMonthOffset > 0 ? 1 : 0))
  );

  const months: SimulationMonthRow[] = [];
  let exceededGoalMonthsCount = 0;
  let peakMonthlyTotal = 0;
  let peakMonthLabel = "";

  const goalCents = toCents(monthlyGoal);

  for (let i = 0; i < horizonMonths; i++) {
    const period = addMonths(today.year, today.month, i);
    const key = periodKey(period.year, period.month);

    let cardBeforeCents = 0;
    let allBeforeCents = 0;

    for (const card of allCards) {
      const inv = calculateCardInvoice({
        card,
        year: period.year,
        month: period.month,
        transactions,
        installments,
        invoices,
        today,
      });
      allBeforeCents += inv.totalCents;
      if (card.id === selectedCard.id) {
        cardBeforeCents = inv.totalCents;
      }
    }

    // Soma recorrentes fora do cartao ativos nesse mes
    for (const tx of nonCardRecurringTransactions) {
      const parsed = parseISODate(tx.purchase_date);
      const startPeriod: MonthPeriod = {
        year: parsed.year,
        month: parsed.month,
      };
      if (comparePeriods(period, startPeriod) >= 0) {
        allBeforeCents += toCents(Number(tx.total_amount));
      }
    }

    const addedCents = addedByPeriod.get(key) ?? 0;
    const cardAfterCents = cardBeforeCents + addedCents;
    const allAfterCents = allBeforeCents + addedCents;

    const exceedsGoal = goalCents > 0 && allAfterCents > goalCents;
    const goalOverflow = exceedsGoal
      ? fromCents(allAfterCents - goalCents)
      : 0;

    if (exceedsGoal) {
      exceededGoalMonthsCount += 1;
    }

    const totalMonthlyAfter = fromCents(allAfterCents);
    const label = formatMonthYearShort(period.year, period.month);

    if (totalMonthlyAfter >= peakMonthlyTotal) {
      peakMonthlyTotal = totalMonthlyAfter;
      peakMonthLabel = label;
    }

    months.push({
      key,
      year: period.year,
      month: period.month,
      label,
      fullLabel: formatMonthYearFull(period.year, period.month),
      cardInvoiceBefore: fromCents(cardBeforeCents),
      addedAmount: fromCents(addedCents),
      cardInvoiceAfter: fromCents(cardAfterCents),
      totalMonthlyBefore: fromCents(allBeforeCents),
      totalMonthlyAfter,
      exceedsGoal,
      goalOverflow,
    });
  }

  const { availableLimit } = calculateCardUsedLimit({
    card: selectedCard,
    transactions,
    installments,
    invoices,
    today,
  });

  const purchaseTotal = fromCents(amountCents);
  const exceedsCardLimit =
    Number(selectedCard.credit_limit) > 0 && purchaseTotal > availableLimit;
  const cardLimitOverflow = exceedsCardLimit
    ? fromCents(amountCents - toCents(availableLimit))
    : 0;

  return {
    firstPeriod,
    lastPeriod,
    installmentAmount: schedule[0].amount,
    months,
    cardAvailableLimit: availableLimit,
    exceedsCardLimit,
    cardLimitOverflow,
    exceededGoalMonthsCount,
    peakMonthlyTotal,
    peakMonthLabel,
  };
}

// ============================================================================
// PROXIMOS PRAZOS (FATURAS + CONTAS RECORRENTES) PARA A HOME
// ============================================================================

export type DeadlineUrgencyLevel = "overdue" | "urgent" | "soon" | "upcoming";

export interface UpcomingDeadlineItem {
  id: string;
  kind: "invoice" | "recurring";
  title: string;
  subtitle: string;
  amount: number;
  dueDate: YMD;
  dueDateLabel: string;
  daysUntilDue: number;
  urgencyLabel: string;
  urgencyLevel: DeadlineUrgencyLevel;
  accentColor?: string;
  cardId?: string;
  transaction?: Transaction;
}

export function formatDeadlineUrgency(daysUntilDue: number): {
  label: string;
  level: DeadlineUrgencyLevel;
} {
  if (daysUntilDue < 0) {
    const overdueDays = Math.abs(daysUntilDue);
    return {
      label: `Venceu há ${overdueDays} ${overdueDays === 1 ? "dia" : "dias"}`,
      level: "overdue",
    };
  }
  if (daysUntilDue === 0) {
    return { label: "Vence hoje", level: "urgent" };
  }
  if (daysUntilDue === 1) {
    return { label: "Vence amanhã", level: "urgent" };
  }
  if (daysUntilDue <= 5) {
    return { label: `Vence em ${daysUntilDue} dias`, level: "soon" };
  }
  return { label: `Vence em ${daysUntilDue} dias`, level: "upcoming" };
}

export function buildUpcomingDeadlines(params: {
  cards: Card[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  today?: YMD;
  horizonDays?: number;
}): UpcomingDeadlineItem[] {
  const {
    cards,
    transactions,
    installments,
    invoices,
    today = getTodayYMD(),
    horizonDays = 35,
  } = params;

  const items: UpcomingDeadlineItem[] = [];

  // 1. Proximas faturas de cartao de credito (nao pagas e com valor > 0)
  for (const card of cards) {
    // Avalia mes anterior (se vencida e nao paga), mes atual e proximo mes
    const candidatePeriods = [
      addMonths(today.year, today.month, -1),
      { year: today.year, month: today.month },
      addMonths(today.year, today.month, 1),
    ];

    for (const period of candidatePeriods) {
      const inv = calculateCardInvoice({
        card,
        year: period.year,
        month: period.month,
        transactions,
        installments,
        invoices,
        today,
      });

      if (inv.status === "paid" || inv.totalCents <= 0) continue;

      const daysUntilDue = diffCalendarDays(today, inv.dueDate);
      if (daysUntilDue > horizonDays) continue;
      // Ignora faturas historicas vencidas ha mais de 15 dias para nao ocultar a fatura ativa do ciclo atual
      if (daysUntilDue < -15) continue;

      const urgency = formatDeadlineUrgency(daysUntilDue);

      items.push({
        id: `inv-${card.id}-${period.year}-${period.month}`,
        kind: "invoice",
        title: `Fatura ${card.name}`,
        subtitle: `${
          inv.status === "closed" ? "Fechada" : "Aberta"
        } · ${formatMonthShort(period.month)}/${String(period.year).slice(-2)}`,
        amount: inv.totalAmount,
        dueDate: inv.dueDate,
        dueDateLabel: formatYMDShortPT(inv.dueDate, today.year),
        daysUntilDue,
        urgencyLabel: urgency.label,
        urgencyLevel: urgency.level,
        accentColor: card.custom_color,
        cardId: card.id,
      });
      // Mostra a fatura mais urgente de cada cartao primeiro (evita duplicar 2 meses do mesmo cartao se ja houver uma pendente)
      break;
    }
  }

  // 2. Contas recorrentes fora do cartao de credito (Pix, Boleto, Debito, Dinheiro)
  for (const tx of transactions) {
    if (
      tx.type !== "expense" ||
      !tx.is_recurring ||
      tx.payment_method === "credit_card"
    ) {
      continue;
    }

    const startDate = parseISODate(tx.purchase_date);
    const targetDay = tx.recurrence_day ?? startDate.day;

    let dueDate: YMD;
    if (compareYMD(startDate, today) > 0) {
      dueDate = startDate;
    } else {
      const thisMonthDue: YMD = {
        year: today.year,
        month: today.month,
        day: clampDayToMonth(today.year, today.month, targetDay),
      };
      if (compareYMD(thisMonthDue, today) >= 0) {
        dueDate = thisMonthDue;
      } else {
        const nextMonth = addMonths(today.year, today.month, 1);
        dueDate = {
          year: nextMonth.year,
          month: nextMonth.month,
          day: clampDayToMonth(nextMonth.year, nextMonth.month, targetDay),
        };
      }
    }

    const daysUntilDue = diffCalendarDays(today, dueDate);
    if (daysUntilDue > horizonDays) continue;

    const urgency = formatDeadlineUrgency(daysUntilDue);

    items.push({
      id: `rec-${tx.id}`,
      kind: "recurring",
      title: tx.description,
      subtitle: `Conta fixa · Todo dia ${String(targetDay).padStart(2, "0")}`,
      amount: Number(tx.total_amount),
      dueDate,
      dueDateLabel: formatYMDShortPT(dueDate, today.year),
      daysUntilDue,
      urgencyLabel: urgency.label,
      urgencyLevel: urgency.level,
      transaction: tx,
    });
  }

  // Ordena por urgencia (menor numero de dias ate o vencimento primeiro)
  items.sort((a, b) => {
    if (a.daysUntilDue !== b.daysUntilDue) {
      return a.daysUntilDue - b.daysUntilDue;
    }
    return b.amount - a.amount;
  });

  return items;
}
