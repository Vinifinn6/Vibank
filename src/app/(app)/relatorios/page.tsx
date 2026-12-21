import { ReportsDashboard } from "@/components/reports/reports-dashboard";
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
  title: "Relatórios",
};

interface RelatoriosPageProps {
  searchParams?: Promise<{ aba?: string }>;
}

export default async function RelatoriosPage({
  searchParams,
}: RelatoriosPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const initialTab = params?.aba === "metas" ? "metas" : "graficos";

  const supabase = await createClient();

  let transactions: Transaction[] = [];
  let installments: Installment[] = [];
  let invoices: Invoice[] = [];
  let cards: Card[] = [];
  let categories: Category[] = [];
  let budgets: Budget[] = [];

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
        budgetsRes,
      ] = await Promise.all([
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .order("purchase_date", { ascending: false }),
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
          .order("updated_at", { ascending: false }),
      ]);

      transactions = (transactionsRes.data as Transaction[] | null) ?? [];
      installments = (installmentsRes.data as Installment[] | null) ?? [];
      invoices = (invoicesRes.data as Invoice[] | null) ?? [];
      cards = (cardsRes.data as Card[] | null) ?? [];
      categories = (categoriesRes.data as Category[] | null) ?? [];
      budgets = (budgetsRes.data as Budget[] | null) ?? [];
    }
  }

  return (
    <ReportsDashboard
      initialTransactions={transactions}
      initialInstallments={installments}
      initialInvoices={invoices}
      initialCards={cards}
      initialCategories={categories}
      initialBudgets={budgets}
      initialTab={initialTab}
    />
  );
}
