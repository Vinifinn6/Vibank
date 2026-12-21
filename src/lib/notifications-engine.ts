import {
  addMonths,
  buildUpcomingDeadlines,
  calculateCardInvoice,
  diffCalendarDays,
  formatYMDShortPT,
  formatYMDToISO,
  parseISODate,
  type YMD,
} from "@/lib/billing-engine";
import { formatCurrency } from "@/lib/format";
import { buildMonthlySpendingByCategory } from "@/lib/reports-engine";
import type {
  Budget,
  Card,
  Category,
  Installment,
  Invoice,
  Profile,
  Receivable,
  Transaction,
} from "@/types/database";

export const DEFAULT_NOTIFY_DAYS_BEFORE: number[] = [3, 1, 0];

export const AVAILABLE_NOTIFY_LEAD_DAYS: Array<{
  day: number;
  label: string;
  shortLabel: string;
}> = [
  { day: 7, label: "7 dias antes", shortLabel: "7 dias" },
  { day: 5, label: "5 dias antes", shortLabel: "5 dias" },
  { day: 3, label: "3 dias antes", shortLabel: "3 dias" },
  { day: 1, label: "1 dia antes", shortLabel: "1 dia" },
  { day: 0, label: "No dia do vencimento", shortLabel: "No dia" },
];

export interface GeneratedAlert {
  event_key: string;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "due_date";
  action_url: string;
  priority: number; // maior = mais urgente
}

export function normalizeNotifyDaysBefore(
  raw?: number[] | null
): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_NOTIFY_DAYS_BEFORE];
  const valid = new Set<number>();
  for (const val of raw) {
    const n = Number(val);
    if (Number.isInteger(n) && n >= 0 && n <= 30) {
      valid.add(n);
    }
  }
  return Array.from(valid).sort((a, b) => b - a);
}

/**
 * Retorna a data de hoje (YMD) no fuso horario de Brasilia (America/Sao_Paulo),
 * garantindo que o Cron rodando em UTC na Vercel gere lembretes na data correta do Brasil.
 */
export function getTodayInBrazilYMD(referenceDate: Date = new Date()): YMD {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = formatter.formatToParts(referenceDate);
    const year = Number(parts.find((p) => p.type === "year")?.value);
    const month = Number(parts.find((p) => p.type === "month")?.value);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    if (year && month && day) {
      return { year, month, day };
    }
  } catch {
    // Fallback local
  }
  return {
    year: referenceDate.getFullYear(),
    month: referenceDate.getMonth() + 1,
    day: referenceDate.getDate(),
  };
}

export function generateAlertsForUser(params: {
  profile: Pick<
    Profile,
    | "enable_receivables"
    | "notify_days_before"
    | "notify_invoice_closing"
    | "notify_budget_alerts"
    | "notify_receivables_overdue"
  > | null;
  cards: Card[];
  categories: Category[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  budgets: Budget[];
  receivables: Receivable[];
  today?: YMD;
}): GeneratedAlert[] {
  const {
    profile,
    cards,
    categories,
    transactions,
    installments,
    invoices,
    budgets,
    receivables,
    today = getTodayInBrazilYMD(),
  } = params;

  const alerts: GeneratedAlert[] = [];
  const leadDays = normalizeNotifyDaysBefore(profile?.notify_days_before);
  const leadDaysSet = new Set(leadDays);

  const notifyClosing = profile?.notify_invoice_closing ?? true;
  const notifyBudgets = profile?.notify_budget_alerts ?? true;
  const notifyReceivables = profile?.notify_receivables_overdue ?? true;

  const expenseTransactions = transactions.filter((t) => t.type === "expense");

  // ---------------------------------------------------------------------------
  // (A) FATURA FECHADA (nos ultimos 7 dias, nao paga e com valor > 0)
  // ---------------------------------------------------------------------------
  if (notifyClosing) {
    const candidatePeriods = [
      addMonths(today.year, today.month, -1),
      { year: today.year, month: today.month },
    ];

    for (const card of cards) {
      if (!card.is_active) continue;

      for (const period of candidatePeriods) {
        const inv = calculateCardInvoice({
          card,
          year: period.year,
          month: period.month,
          transactions: expenseTransactions,
          installments,
          invoices,
          today,
        });

        if (inv.status !== "closed" || inv.totalCents <= 0) continue;

        const daysSinceClosing = diffCalendarDays(inv.closingDate, today);
        if (daysSinceClosing >= 0 && daysSinceClosing <= 7) {
          const periodTag = `${period.year}-${String(period.month).padStart(2, "0")}`;
          const dueLabel = formatYMDShortPT(inv.dueDate, today.year);

          alerts.push({
            event_key: `inv-closed:${card.id}:${periodTag}`,
            type: "info",
            title: `Fatura ${card.name} fechou`,
            message: `Valor fechado de ${formatCurrency(inv.totalAmount)} com vencimento em ${dueLabel}.`,
            action_url: `/cartoes/${card.id}`,
            priority: 60,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // (B) VENCIMENTOS: Faturas e contas recorrentes (leadDays configurados + atraso)
  // ---------------------------------------------------------------------------
  const maxLead = leadDays.length > 0 ? Math.max(...leadDays) : 3;
  const deadlines = buildUpcomingDeadlines({
    cards: cards.filter((c) => c.is_active),
    transactions: expenseTransactions,
    installments,
    invoices,
    today,
    horizonDays: Math.max(7, maxLead),
  });

  for (const item of deadlines) {
    const dueISO = formatYMDToISO(item.dueDate);
    const actionUrl = item.cardId ? `/cartoes/${item.cardId}` : "/";

    // Vencida (1 a 7 dias de atraso)
    if (item.daysUntilDue < 0 && item.daysUntilDue >= -7) {
      const overdueDays = Math.abs(item.daysUntilDue);
      alerts.push({
        event_key: `${item.id}:overdue:${dueISO}`,
        type: "warning",
        title: `${item.title} está em atraso`,
        message: `${formatCurrency(item.amount)} · venceu há ${overdueDays} ${
          overdueDays === 1 ? "dia" : "dias"
        } (${item.dueDateLabel}).`,
        action_url: actionUrl,
        priority: 100,
      });
      continue;
    }

    // Dentro dos dias de antecedencia configurados (padrao: 3 dias, 1 dia e hoje)
    if (item.daysUntilDue >= 0 && leadDaysSet.has(item.daysUntilDue)) {
      const title =
        item.daysUntilDue === 0
          ? `${item.title} vence hoje`
          : item.daysUntilDue === 1
            ? `${item.title} vence amanhã`
            : `${item.title} vence em ${item.daysUntilDue} dias`;

      alerts.push({
        event_key: `${item.id}:d${item.daysUntilDue}:${dueISO}`,
        type: "due_date",
        title,
        message: `${formatCurrency(item.amount)} · vencimento em ${item.dueDateLabel}.`,
        action_url: actionUrl,
        priority: item.daysUntilDue === 0 ? 95 : item.daysUntilDue === 1 ? 85 : 75,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // (C) METAS DE GASTOS ATINGINDO 80% OU 100% NO MES ATUAL
  // ---------------------------------------------------------------------------
  if (notifyBudgets) {
    const monthTag = `${today.year}-${String(today.month).padStart(2, "0")}`;
    const spending = buildMonthlySpendingByCategory({
      year: today.year,
      month: today.month,
      cards,
      transactions: expenseTransactions,
      installments,
      invoices,
      today,
    });

    // Meta Global Mensal
    const globalBudget = budgets.find((b) => b.is_global && Number(b.amount) > 0);
    if (globalBudget) {
      const limit = Number(globalBudget.amount);
      const percent = Math.round((spending.totalSpent / limit) * 100);

      if (percent >= 100) {
        alerts.push({
          event_key: `budget-global:${monthTag}:100`,
          type: "warning",
          title: `Meta mensal atingida (${percent}%)`,
          message: `Seus gastos do mês somam ${formatCurrency(
            spending.totalSpent
          )} frente ao limite de ${formatCurrency(limit)}.`,
          action_url: "/relatorios?aba=metas",
          priority: 90,
        });
      } else if (percent >= 80) {
        alerts.push({
          event_key: `budget-global:${monthTag}:80`,
          type: "warning",
          title: `Meta mensal chegou a ${percent}%`,
          message: `Você já utilizou ${formatCurrency(
            spending.totalSpent
          )} da meta de ${formatCurrency(limit)} neste mês.`,
          action_url: "/relatorios?aba=metas",
          priority: 70,
        });
      }
    }

    // Metas Individuais por Categoria
    const budgetByCategory = new Map<string, number>();
    for (const b of budgets) {
      if (!b.is_global && b.category_id && Number(b.amount) > 0) {
        budgetByCategory.set(b.category_id, Number(b.amount));
      }
    }
    for (const cat of categories) {
      if (
        cat.type === "expense" &&
        !budgetByCategory.has(cat.id) &&
        cat.monthly_budget &&
        Number(cat.monthly_budget) > 0
      ) {
        budgetByCategory.set(cat.id, Number(cat.monthly_budget));
      }
    }

    for (const cat of categories) {
      const limit = budgetByCategory.get(cat.id);
      if (!limit || limit <= 0) continue;

      const spent = spending.byCategoryId.get(cat.id) ?? 0;
      if (spent <= 0) continue;

      const percent = Math.round((spent / limit) * 100);

      if (percent >= 100) {
        alerts.push({
          event_key: `budget-cat:${cat.id}:${monthTag}:100`,
          type: "warning",
          title: `Meta de ${cat.name} atingida (${percent}%)`,
          message: `${formatCurrency(spent)} gastos neste mês para o limite de ${formatCurrency(
            limit
          )}.`,
          action_url: "/relatorios?aba=metas",
          priority: 82,
        });
      } else if (percent >= 80) {
        alerts.push({
          event_key: `budget-cat:${cat.id}:${monthTag}:80`,
          type: "warning",
          title: `${cat.name} atingiu ${percent}% da meta`,
          message: `Você já utilizou ${formatCurrency(spent)} de ${formatCurrency(
            limit
          )} previstos para ${cat.name}.`,
          action_url: "/relatorios?aba=metas",
          priority: 65,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // (D) VALORES "A RECEBER" ATRASADOS (se modulo opcional ativo)
  // ---------------------------------------------------------------------------
  if (profile?.enable_receivables && notifyReceivables) {
    for (const rec of receivables) {
      if (rec.status !== "pending") continue;

      const expectedYMD = parseISODate(rec.expected_date);
      const daysOverdue = diffCalendarDays(expectedYMD, today);

      if (daysOverdue > 0) {
        const expectedLabel = formatYMDShortPT(expectedYMD, today.year);
        alerts.push({
          event_key: `receivable-overdue:${rec.id}:${rec.expected_date}`,
          type: "warning",
          title: `A receber atrasado · ${rec.person_name}`,
          message: `${rec.description} (${formatCurrency(
            Number(rec.amount)
          )}) tinha previsão para ${expectedLabel} (${daysOverdue} ${
            daysOverdue === 1 ? "dia" : "dias"
          } em atraso).`,
          action_url: "/receber",
          priority: 80,
        });
      }
    }
  }

  // Ordena por prioridade (mais urgentes primeiro)
  alerts.sort((a, b) => b.priority - a.priority);
  return alerts;
}
