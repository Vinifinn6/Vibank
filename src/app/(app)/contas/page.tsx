import { AccountsManager } from "@/components/accounts/accounts-manager";
import { createClient } from "@/lib/supabase/server";
import type { Account, Transaction } from "@/types/database";

export const metadata = {
  title: "Contas & Saldos",
};

export default async function ContasPage() {
  const supabase = await createClient();

  let accounts: Account[] = [];
  let transactions: Transaction[] = [];

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [accountsRes, transactionsRes] = await Promise.all([
        supabase
          .from("accounts")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_active", true)
          .order("created_at", { ascending: true }),
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", user.id)
          .order("purchase_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      accounts = (accountsRes.data as Account[] | null) ?? [];
      transactions = (transactionsRes.data as Transaction[] | null) ?? [];
    }
  }

  return (
    <AccountsManager
      initialAccounts={accounts}
      initialTransactions={transactions}
    />
  );
}
