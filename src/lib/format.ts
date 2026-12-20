const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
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
