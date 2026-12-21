import { ReceivablesManager } from "@/components/receivables/receivables-manager";
import { createClient } from "@/lib/supabase/server";
import type { Receivable } from "@/types/database";

export const metadata = {
  title: "Dinheiro a Receber",
};

export default async function ReceberPage() {
  const supabase = await createClient();

  let receivables: Receivable[] = [];

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data } = await supabase
        .from("receivables")
        .select("*")
        .eq("user_id", user.id)
        .order("expected_date", { ascending: true })
        .order("created_at", { ascending: false });

      receivables = (data as Receivable[] | null) ?? [];
    }
  }

  return <ReceivablesManager initialReceivables={receivables} />;
}
