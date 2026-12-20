import type { PaymentMethod } from "@/types/database";

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

/**
 * Converte centavos inteiros em string formatada em R$ (mascara estilo app bancario).
 */
export function centsToFormattedBRL(cents: number): string {
  const safeCents = Math.max(0, Math.floor(cents));
  return currencyFormatter.format(safeCents / 100);
}

/**
 * Extrai apenas digitos de uma entrada de texto para atualizar centavos.
 */
export function digitsToCents(rawValue: string): number {
  const digits = rawValue.replace(/\D/g, "").slice(0, 11);
  if (!digits) return 0;
  return parseInt(digits, 10);
}

export function centsToNumber(cents: number): number {
  return Math.round(cents) / 100;
}

export function numberToCents(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount * 100);
}

const MONTHS_SHORT = [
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

const MONTHS_FULL = [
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

const WEEKDAYS_PT = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

export function formatHeaderDate(date: Date = new Date()): {
  dayMonth: string;
  weekday: string;
} {
  const day = date.getDate();
  const month = MONTHS_SHORT[date.getMonth()];
  const weekday = WEEKDAYS_PT[date.getDay()];

  return {
    dayMonth: `${day} de ${month}`,
    weekday,
  };
}

export function getMonthLabel(monthIndexZeroBased: number): string {
  return MONTHS_FULL[monthIndexZeroBased] ?? "";
}

export function getTodayISODate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getOffsetISODate(offsetDays: number): string {
  const target = new Date();
  target.setDate(target.getDate() + offsetDays);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, "0");
  const day = String(target.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Formata uma data ISO (YYYY-MM-DD) de forma editorial concisa ("Hoje", "Ontem", "19 Dez").
 */
export function formatTransactionDate(isoDate: string): string {
  const [yStr, mStr, dStr] = isoDate.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  if (!year || !month || !day) return isoDate;

  const todayISO = getTodayISODate();
  if (isoDate === todayISO) return "Hoje";

  const yesterdayISO = getOffsetISODate(-1);
  if (isoDate === yesterdayISO) return "Ontem";

  const currentYear = new Date().getFullYear();
  const shortMonth = MONTHS_SHORT[month - 1] ?? "";
  if (year !== currentYear) {
    return `${String(day).padStart(2, "0")} ${shortMonth} ${year}`;
  }
  return `${String(day).padStart(2, "0")} ${shortMonth}`;
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case "credit_card":
      return "Cartão de Crédito";
    case "pix":
      return "Pix";
    case "debit":
      return "Débito";
    case "cash":
      return "Dinheiro";
    case "transfer":
      return "Transferência";
    case "boleto":
      return "Boleto";
    default:
      return "Outro";
  }
}

export function buildInstallmentSchedule(params: {
  totalCents: number;
  totalInstallments: number;
  purchaseDateISO: string;
}): Array<{
  installment_number: number;
  total_installments: number;
  amount: number;
  reference_month: number;
  reference_year: number;
}> {
  const { totalCents, totalInstallments, purchaseDateISO } = params;
  const count = Math.max(1, Math.min(24, Math.floor(totalInstallments)));
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;

  const [yStr, mStr] = purchaseDateISO.split("-");
  const startYear = Number(yStr) || new Date().getFullYear();
  const startMonth = (Number(mStr) || new Date().getMonth() + 1) - 1; // 0-indexed

  const rows = [];
  for (let i = 0; i < count; i++) {
    const absoluteMonth = startMonth + i;
    const year = startYear + Math.floor(absoluteMonth / 12);
    const month = (absoluteMonth % 12) + 1;
    // Ajusta eventual diferenca de centavos na primeira parcela
    const cents = i === 0 ? baseCents + remainderCents : baseCents;

    rows.push({
      installment_number: i + 1,
      total_installments: count,
      amount: Math.max(0.01, cents / 100),
      reference_month: month,
      reference_year: year,
    });
  }

  return rows;
}

export function getFirstName(fullName?: string | null, email?: string | null): string {
  const cleaned = fullName?.trim();
  if (cleaned) {
    return cleaned.split(/\s+/)[0];
  }
  if (email) {
    const prefix = email.split("@")[0];
    return prefix.charAt(0).toUpperCase() + prefix.slice(1);
  }
  return "Visitante";
}

export function getInitials(fullName?: string | null, email?: string | null): string {
  const cleaned = fullName?.trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return "AU";
}
