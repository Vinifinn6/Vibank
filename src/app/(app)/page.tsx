import { HomeDashboard } from "@/components/home/home-dashboard";
import { fromCents, getTodayYMD } from "@/lib/billing-engine";
import {
  getMonthlyExpenseEntries,
  getMonthlyIncomeCents,
} from "@/lib/reports-engine";
import { createClient } from "@/lib/supabase/server";
import type {
  Budget,
  Card,
  Installment,
  Invoice,
  Receivable,
  Transaction,
} from "@/types/database";

export const metadata = {
  title: "Início",
};

export default async function HomePage() {
  const supabase = await createClient();

  const today = getTodayYMD();
  const currentMonthZeroBased = today.month - 1;

  let recentTransactions: Transaction[] = [];
  let allTransactions: Transaction[] = [];
  let allExpenseTransactions: Transaction[] = [];
  let installments: Installment[] = [];
  let invoices: Invoice[] = [];
  let pendingReceivables: Receivable[] = [];
  let monthlyExpenseTotal = 0;
  let monthlyIncomeTotal = 0;
  let monthlyCount = 0;
  let monthlyGoal = 0;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [
        allTxResult,
        installmentsResult,
        invoicesResult,
        cardsResult,
        globalBudgetResult,
        receivablesResult,
      ] = await Promise.all([
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .order("purchase_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase.from("installments").select("*").eq("user_id", user.id),
        supabase.from("invoices").select("*").eq("user_id", user.id),
        supabase
          .from("cards")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_active", true),
        supabase
          .from("budgets")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_global", true)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("receivables")
          .select("*")
          .eq("user_id", user.id)
          .eq("status", "pending")
          .order("expected_date", { ascending: true }),
      ]);

      const globalBudget = globalBudgetResult.data as Budget | null;
      if (globalBudget) {
        monthlyGoal = Number(globalBudget.amount) || 0;
      }

      allTransactions = (allTxResult.data as Transaction[] | null) ?? [];
      recentTransactions = allTransactions.slice(0, 15);
      allExpenseTransactions = allTransactions.filter(
        (tx) => tx.type === "expense"
      );
      installments = (installmentsResult.data as Installment[] | null) ?? [];
      invoices = (invoicesResult.data as Invoice[] | null) ?? [];
      pendingReceivables =
        (receivablesResult.data as Receivable[] | null) ?? [];
      const activeCards = (cardsResult.data as Card[] | null) ?? [];

      monthlyIncomeTotal = fromCents(
        getMonthlyIncomeCents({
          year: today.year,
          month: today.month,
          transactions: allTransactions,
        })
      );

      // Calcula Total do Mes com a mesma engine de competencia dos Relatorios e Metas
      const currentMonthEntries = getMonthlyExpenseEntries({
        year: today.year,
        month: today.month,
        cards: activeCards,
        transactions: allExpenseTransactions,
        installments,
        invoices,
        today,
      });

      const expenseCents = currentMonthEntries.reduce(
        (sum, entry) => sum + entry.amountCents,
        0
      );

      monthlyExpenseTotal = fromCents(expenseCents);
      monthlyCount = currentMonthEntries.length;
    }
  }

  return (
    <HomeDashboard
      recentTransactions={recentTransactions}
      allTransactions={allTransactions}
      allExpenseTransactions={allExpenseTransactions}
      installments={installments}
      invoices={invoices}
      pendingReceivables={pendingReceivables}
      monthlyExpenseTotal={monthlyExpenseTotal}
      monthlyIncomeTotal={monthlyIncomeTotal}
      monthlyCount={monthlyCount}
      monthlyGoal={monthlyGoal}
      currentMonthIndex={currentMonthZeroBased}
    />
  );
}
