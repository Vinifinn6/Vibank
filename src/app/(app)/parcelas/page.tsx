import { InstallmentsDashboard } from "@/components/installments/installments-dashboard";
import { createClient } from "@/lib/supabase/server";
import type {
  Budget,
  Card,
  Category,
  Installment,
  Invoice,
  Transaction,
} from "@/types/database";

export const metadata = {
  title: "Parcelas",
};

export default async function ParcelasPage() {
  const supabase = await createClient();

  let transactions: Transaction[] = [];
  let installments: Installment[] = [];
  let invoices: Invoice[] = [];
  let cards: Card[] = [];
  let categories: Category[] = [];
  let monthlyGoal = 0;
  let globalBudgetId: string | null = null;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [
        transactionsRes,
        installmentsRes,
        invoicesRes,
        cardsRes,
        categoriesRes,
        budgetRes,
      ] = await Promise.all([
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .eq("type", "expense")
          .order("purchase_date", { ascending: false }),
        supabase
          .from("installments")
          .select("*")
          .eq("user_id", user.id)
          .order("reference_year", { ascending: true })
          .order("reference_month", { ascending: true }),
        supabase
          .from("invoices")
          .select("*")
          .eq("user_id", user.id),
        supabase
          .from("cards")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_active", true)
          .order("created_at", { ascending: true }),
        supabase
          .from("categories")
          .select("*")
          .eq("user_id", user.id)
          .order("name", { ascending: true }),
        supabase
          .from("budgets")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_global", true)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      transactions = (transactionsRes.data as Transaction[] | null) ?? [];
      installments = (installmentsRes.data as Installment[] | null) ?? [];
      invoices = (invoicesRes.data as Invoice[] | null) ?? [];
      cards = (cardsRes.data as Card[] | null) ?? [];
      categories = (categoriesRes.data as Category[] | null) ?? [];

      const globalBudget = budgetRes.data as Budget | null;
      if (globalBudget) {
        monthlyGoal = Number(globalBudget.amount) || 0;
        globalBudgetId = globalBudget.id;
      }
    }
  }

  return (
    <InstallmentsDashboard
      initialTransactions={transactions}
      initialInstallments={installments}
      initialInvoices={invoices}
      initialCards={cards}
      initialCategories={categories}
      initialMonthlyGoal={monthlyGoal}
      initialGlobalBudgetId={globalBudgetId}
    />
  );
}
