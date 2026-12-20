import { CardsManager } from "@/components/cards/cards-manager";
import { createClient } from "@/lib/supabase/server";
import type { Installment, Invoice, Transaction } from "@/types/database";

export const metadata = {
  title: "Meus Cartões",
};

export default async function CardsPage() {
  const supabase = await createClient();
  let transactions: Transaction[] = [];
  let installments: Installment[] = [];
  let invoices: Invoice[] = [];

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [txRes, instRes, invRes] = await Promise.all([
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .eq("type", "expense")
          .not("card_id", "is", null),
        supabase.from("installments").select("*").eq("user_id", user.id),
        supabase.from("invoices").select("*").eq("user_id", user.id),
      ]);

      transactions = (txRes.data as Transaction[] | null) ?? [];
      installments = (instRes.data as Installment[] | null) ?? [];
      invoices = (invRes.data as Invoice[] | null) ?? [];
    }
  }

  return (
    <CardsManager
      transactions={transactions}
      installments={installments}
      invoices={invoices}
    />
  );
}
