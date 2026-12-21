import { FullStatementView } from "@/components/statement/full-statement-view";
import { createClient } from "@/lib/supabase/server";
import type { Card, Category, Transaction } from "@/types/database";

export const metadata = {
  title: "Extrato Completo",
};

export default async function ExtratoPage() {
  const supabase = await createClient();

  let transactions: Transaction[] = [];
  let cards: Card[] = [];
  let categories: Category[] = [];

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [transactionsRes, cardsRes, categoriesRes] = await Promise.all([
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .order("purchase_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("cards")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("categories")
          .select("*")
          .eq("user_id", user.id)
          .order("name", { ascending: true }),
      ]);

      transactions = (transactionsRes.data as Transaction[] | null) ?? [];
      cards = (cardsRes.data as Card[] | null) ?? [];
      categories = (categoriesRes.data as Category[] | null) ?? [];
    }
  }

  return (
    <FullStatementView
      initialTransactions={transactions}
      initialCards={cards}
      initialCategories={categories}
    />
  );
}
