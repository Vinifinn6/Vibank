import { HomeDashboard } from "@/components/home/home-dashboard";
import { createClient } from "@/lib/supabase/server";
import type { Transaction } from "@/types/database";

export const metadata = {
  title: "Início",
};

export default async function HomePage() {
  const supabase = await createClient();

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed
  const monthStartISO = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-01`;
  const nextMonthDate = new Date(currentYear, currentMonth + 1, 1);
  const nextMonthStartISO = `${nextMonthDate.getFullYear()}-${String(
    nextMonthDate.getMonth() + 1
  ).padStart(2, "0")}-01`;

  let recentTransactions: Transaction[] = [];
  let monthlyExpenseTotal = 0;
  let monthlyIncomeTotal = 0;
  let monthlyCount = 0;
  const spendByCardId: Record<string, number> = {};

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [recentResult, monthlyResult, cardSpendResult] = await Promise.all([
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .order("purchase_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(15),
        supabase
          .from("transactions")
          .select("total_amount, type")
          .eq("user_id", user.id)
          .gte("purchase_date", monthStartISO)
          .lt("purchase_date", nextMonthStartISO),
        supabase
          .from("transactions")
          .select("card_id, total_amount")
          .eq("user_id", user.id)
          .eq("type", "expense")
          .not("card_id", "is", null),
      ]);

      recentTransactions =
        (recentResult.data as Transaction[] | null) ?? [];

      const monthlyRows =
        (monthlyResult.data as Pick<
          Transaction,
          "total_amount" | "type"
        >[] | null) ?? [];

      monthlyCount = monthlyRows.length;
      for (const row of monthlyRows) {
        const amount = Number(row.total_amount || 0);
        if (row.type === "income") {
          monthlyIncomeTotal += amount;
        } else {
          monthlyExpenseTotal += amount;
        }
      }

      const cardRows =
        (cardSpendResult.data as Pick<
          Transaction,
          "card_id" | "total_amount"
        >[] | null) ?? [];

      for (const row of cardRows) {
        if (!row.card_id) continue;
        spendByCardId[row.card_id] =
          (spendByCardId[row.card_id] ?? 0) + Number(row.total_amount || 0);
      }
    }
  }

  return (
    <HomeDashboard
      recentTransactions={recentTransactions}
      monthlyExpenseTotal={monthlyExpenseTotal}
      monthlyIncomeTotal={monthlyIncomeTotal}
      monthlyCount={monthlyCount}
      spendByCardId={spendByCardId}
      currentMonthIndex={currentMonth}
    />
  );
}
