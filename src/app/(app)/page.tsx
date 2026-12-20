import { HomeDashboard } from "@/components/home/home-dashboard";
import {
  calculateCardInvoice,
  comparePeriods,
  fromCents,
  getTodayYMD,
  parseISODate,
  toCents,
} from "@/lib/billing-engine";
import { createClient } from "@/lib/supabase/server";
import type {
  Card,
  Installment,
  Invoice,
  Transaction,
} from "@/types/database";

export const metadata = {
  title: "Início",
};

export default async function HomePage() {
  const supabase = await createClient();

  const today = getTodayYMD();
  const currentYear = today.year;
  const currentMonthZeroBased = today.month - 1;
  const monthStartISO = `${currentYear}-${String(today.month).padStart(2, "0")}-01`;
  const nextMonthDate = new Date(currentYear, currentMonthZeroBased + 1, 1);
  const nextMonthStartISO = `${nextMonthDate.getFullYear()}-${String(
    nextMonthDate.getMonth() + 1
  ).padStart(2, "0")}-01`;

  let recentTransactions: Transaction[] = [];
  let allExpenseTransactions: Transaction[] = [];
  let installments: Installment[] = [];
  let invoices: Invoice[] = [];
  let monthlyExpenseTotal = 0;
  let monthlyIncomeTotal = 0;
  let monthlyCount = 0;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [
        recentResult,
        allExpensesResult,
        monthlyIncomeResult,
        installmentsResult,
        invoicesResult,
        cardsResult,
      ] = await Promise.all([
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .order("purchase_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(15),
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .eq("type", "expense")
          .order("purchase_date", { ascending: false }),
        supabase
          .from("transactions")
          .select("total_amount")
          .eq("user_id", user.id)
          .eq("type", "income")
          .gte("purchase_date", monthStartISO)
          .lt("purchase_date", nextMonthStartISO),
        supabase
          .from("installments")
          .select("*")
          .eq("user_id", user.id),
        supabase
          .from("invoices")
          .select("*")
          .eq("user_id", user.id),
        supabase
          .from("cards")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_active", true),
      ]);

      recentTransactions =
        (recentResult.data as Transaction[] | null) ?? [];
      allExpenseTransactions =
        (allExpensesResult.data as Transaction[] | null) ?? [];
      installments = (installmentsResult.data as Installment[] | null) ?? [];
      invoices = (invoicesResult.data as Invoice[] | null) ?? [];
      const activeCards = (cardsResult.data as Card[] | null) ?? [];

      const incomeRows =
        (monthlyIncomeResult.data as Pick<Transaction, "total_amount">[] | null) ??
        [];
      monthlyIncomeTotal = fromCents(
        incomeRows.reduce((sum, row) => sum + toCents(Number(row.total_amount)), 0)
      );

      // Calcula Total do Mes com precisao contabil:
      // 1) Faturas dos cartoes referentes ao mes atual
      let expenseCents = 0;
      let itemsCount = 0;

      for (const card of activeCards) {
        const cardInv = calculateCardInvoice({
          card,
          year: today.year,
          month: today.month,
          transactions: allExpenseTransactions,
          installments,
          invoices,
          today,
        });
        expenseCents += cardInv.totalCents;
        itemsCount += cardInv.items.length;
      }

      // 2) Despesas fora do cartao de credito no mes atual (Pix, Debito, Dinheiro, Boleto, Transferencia)
      const currentPeriod = { year: today.year, month: today.month };
      const installmentsByTx = new Map<string, Installment[]>();
      for (const inst of installments) {
        const list = installmentsByTx.get(inst.transaction_id) ?? [];
        list.push(inst);
        installmentsByTx.set(inst.transaction_id, list);
      }

      for (const tx of allExpenseTransactions) {
        if (tx.payment_method === "credit_card" && tx.card_id) continue;

        if (tx.is_installment && tx.total_installments > 1) {
          const txInsts = installmentsByTx.get(tx.id) ?? [];
          const match = txInsts.find(
            (i) =>
              i.reference_year === today.year &&
              i.reference_month === today.month
          );
          if (match) {
            expenseCents += toCents(Number(match.amount));
            itemsCount += 1;
          }
        } else if (tx.is_recurring) {
          const start = parseISODate(tx.purchase_date);
          if (
            comparePeriods(currentPeriod, {
              year: start.year,
              month: start.month,
            }) >= 0
          ) {
            expenseCents += toCents(Number(tx.total_amount));
            itemsCount += 1;
          }
        } else if (
          tx.purchase_date >= monthStartISO &&
          tx.purchase_date < nextMonthStartISO
        ) {
          expenseCents += toCents(Number(tx.total_amount));
          itemsCount += 1;
        }
      }

      monthlyExpenseTotal = fromCents(expenseCents);
      monthlyCount = itemsCount;
    }
  }

  return (
    <HomeDashboard
      recentTransactions={recentTransactions}
      allExpenseTransactions={allExpenseTransactions}
      installments={installments}
      invoices={invoices}
      monthlyExpenseTotal={monthlyExpenseTotal}
      monthlyIncomeTotal={monthlyIncomeTotal}
      monthlyCount={monthlyCount}
      currentMonthIndex={currentMonthZeroBased}
    />
  );
}
