import {
  fromCents,
  getTodayYMD,
  parseISODate,
  toCents,
  type YMD,
} from "@/lib/billing-engine";
import type { Account, Transaction } from "@/types/database";

export interface AccountBalanceItem {
  account: Account;
  initialBalanceCents: number;
  totalInflowCents: number;
  totalOutflowCents: number;
  currentBalanceCents: number;
  currentBalance: number;
  monthInflowCents: number;
  monthOutflowCents: number;
  monthInflow: number;
  monthOutflow: number;
  transactionsCount: number;
}

export interface AccountsBalanceSummary {
  items: AccountBalanceItem[];
  totalBalanceCents: number;
  totalBalance: number;
  totalMonthInflowCents: number;
  totalMonthInflow: number;
  totalMonthOutflowCents: number;
  totalMonthOutflow: number;
}

export const ACCOUNT_COLOR_SWATCHES: Array<{ name: string; color: string }> = [
  { name: "Verde Sálvia", color: "#4E6E58" },
  { name: "Areia Dourada", color: "#C49A6C" },
  { name: "Ameixa Fosco", color: "#5E4366" },
  { name: "Azul Marinho", color: "#2F455C" },
  { name: "Terracota", color: "#B85D43" },
  { name: "Grafite Quente", color: "#3D3935" },
  { name: "Oliva Suave", color: "#6C7D68" },
  { name: "Café Expresso", color: "#6B4F3B" },
  { name: "Ardósia", color: "#4A6572" },
  { name: "Bordô Editorial", color: "#7D3540" },
];

/**
 * Calcula o saldo atual de cada conta bancaria/carteira com precisao em centavos:
 * Saldo Atual = Saldo Inicial + Receitas vinculadas - Despesas vinculadas.
 */
export function calculateAccountsBalanceSummary(params: {
  accounts: Account[];
  transactions: Transaction[];
  today?: YMD;
}): AccountsBalanceSummary {
  const { accounts, transactions, today = getTodayYMD() } = params;

  const activeAccounts = accounts.filter((acc) => acc.is_active);
  const byAccount = new Map<
    string,
    {
      totalInflowCents: number;
      totalOutflowCents: number;
      monthInflowCents: number;
      monthOutflowCents: number;
      transactionsCount: number;
    }
  >();

  for (const acc of activeAccounts) {
    byAccount.set(acc.id, {
      totalInflowCents: 0,
      totalOutflowCents: 0,
      monthInflowCents: 0,
      monthOutflowCents: 0,
      transactionsCount: 0,
    });
  }

  for (const tx of transactions) {
    if (!tx.account_id) continue;
    const bucket = byAccount.get(tx.account_id);
    if (!bucket) continue;

    const amountCents = toCents(Number(tx.total_amount));
    const parsed = parseISODate(tx.purchase_date);
    const isCurrentMonth =
      parsed.year === today.year && parsed.month === today.month;

    bucket.transactionsCount += 1;
    if (tx.type === "income") {
      bucket.totalInflowCents += amountCents;
      if (isCurrentMonth) {
        bucket.monthInflowCents += amountCents;
      }
    } else {
      bucket.totalOutflowCents += amountCents;
      if (isCurrentMonth) {
        bucket.monthOutflowCents += amountCents;
      }
    }
  }

  let totalBalanceCents = 0;
  let totalMonthInflowCents = 0;
  let totalMonthOutflowCents = 0;

  const items: AccountBalanceItem[] = activeAccounts.map((account) => {
    const initialRaw = Number(account.initial_balance) || 0;
    const initialBalanceCents = Math.round(initialRaw * 100);
    const bucket = byAccount.get(account.id) ?? {
      totalInflowCents: 0,
      totalOutflowCents: 0,
      monthInflowCents: 0,
      monthOutflowCents: 0,
      transactionsCount: 0,
    };

    const currentBalanceCents =
      initialBalanceCents + bucket.totalInflowCents - bucket.totalOutflowCents;

    totalBalanceCents += currentBalanceCents;
    totalMonthInflowCents += bucket.monthInflowCents;
    totalMonthOutflowCents += bucket.monthOutflowCents;

    return {
      account,
      initialBalanceCents,
      totalInflowCents: bucket.totalInflowCents,
      totalOutflowCents: bucket.totalOutflowCents,
      currentBalanceCents,
      currentBalance: fromCents(currentBalanceCents),
      monthInflowCents: bucket.monthInflowCents,
      monthOutflowCents: bucket.monthOutflowCents,
      monthInflow: fromCents(bucket.monthInflowCents),
      monthOutflow: fromCents(bucket.monthOutflowCents),
      transactionsCount: bucket.transactionsCount,
    };
  });

  return {
    items,
    totalBalanceCents,
    totalBalance: fromCents(totalBalanceCents),
    totalMonthInflowCents,
    totalMonthInflow: fromCents(totalMonthInflowCents),
    totalMonthOutflowCents,
    totalMonthOutflow: fromCents(totalMonthOutflowCents),
  };
}
