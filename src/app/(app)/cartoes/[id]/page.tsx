import { notFound } from "next/navigation";
import { CardDetailView } from "@/components/cards/card-detail-view";
import { createClient } from "@/lib/supabase/server";
import type {
  Card,
  Category,
  Installment,
  Invoice,
  Transaction,
} from "@/types/database";

export const metadata = {
  title: "Detalhes do Cartão",
};

export default async function CardDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  if (!supabase) {
    notFound();
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    notFound();
  }

  const [cardResult, transactionsResult, invoicesResult, categoriesResult] =
    await Promise.all([
      supabase
        .from("cards")
        .select("*")
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user.id)
        .eq("card_id", id)
        .order("purchase_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("invoices")
        .select("*")
        .eq("user_id", user.id)
        .eq("card_id", id)
        .order("year", { ascending: false })
        .order("month", { ascending: false }),
      supabase
        .from("categories")
        .select("*")
        .eq("user_id", user.id)
        .order("name", { ascending: true }),
    ]);

  const card = cardResult.data as Card | null;
  if (!card) {
    notFound();
  }

  const transactions = (transactionsResult.data as Transaction[] | null) ?? [];
  const invoices = (invoicesResult.data as Invoice[] | null) ?? [];
  const categories = (categoriesResult.data as Category[] | null) ?? [];

  const installmentTxIds = transactions
    .filter((tx) => tx.is_installment && tx.total_installments > 1)
    .map((tx) => tx.id);

  let installments: Installment[] = [];
  if (installmentTxIds.length > 0) {
    const { data: instData } = await supabase
      .from("installments")
      .select("*")
      .eq("user_id", user.id)
      .in("transaction_id", installmentTxIds)
      .order("installment_number", { ascending: true });

    installments = (instData as Installment[] | null) ?? [];
  }

  return (
    <CardDetailView
      initialCard={card}
      transactions={transactions}
      initialInstallments={installments}
      initialInvoices={invoices}
      categories={categories}
    />
  );
}
