import { SettingsPanel } from "@/components/settings/settings-panel";
import { createClient } from "@/lib/supabase/server";
import type { Budget } from "@/types/database";

export const metadata = {
  title: "Ajustes",
};

export default async function AjustesPage() {
  const supabase = await createClient();
  let email = "";
  let initialMonthlyGoal = 0;
  let initialGlobalBudgetId: string | null = null;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    email = user?.email ?? "";

    if (user) {
      const { data } = await supabase
        .from("budgets")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_global", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const budget = data as Budget | null;
      if (budget) {
        initialMonthlyGoal = Number(budget.amount) || 0;
        initialGlobalBudgetId = budget.id;
      }
    }
  }

  return (
    <SettingsPanel
      userEmail={email}
      initialMonthlyGoal={initialMonthlyGoal}
      initialGlobalBudgetId={initialGlobalBudgetId}
    />
  );
}
