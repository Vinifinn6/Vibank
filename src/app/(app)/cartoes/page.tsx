import { CardsManager } from "@/components/cards/cards-manager";
import { createClient } from "@/lib/supabase/server";
import type { Transaction } from "@/types/database";

export const metadata = {
  title: "Meus Cartões",
};

export default async function CardsPage() {
  const supabase = await createClient();
  const spendByCardId: Record<string, number> = {};

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data } = await supabase
        .from("transactions")
        .select("card_id, total_amount, type")
        .eq("user_id", user.id)
        .eq("type", "expense")
        .not("card_id", "is", null);

      const rows =
        (data as Pick<Transaction, "card_id" | "total_amount" | "type">[] | null) ??
        [];

      for (const row of rows) {
        if (!row.card_id) continue;
        spendByCardId[row.card_id] =
          (spendByCardId[row.card_id] ?? 0) + Number(row.total_amount || 0);
      }
    }
  }

  return <CardsManager spendByCardId={spendByCardId} />;
}
