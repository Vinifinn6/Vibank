import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { AppPreferencesProvider } from "@/components/providers/app-preferences-provider";
import { SetupNotice } from "@/components/ui/setup-notice";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type {
  Account,
  Card,
  Category,
  NotificationItem,
  Profile,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { isConfigured } = getSupabaseEnv();

  if (!isConfigured) {
    return <SetupNotice />;
  }

  const supabase = await createClient();
  if (!supabase) {
    return <SetupNotice />;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [
    profileResult,
    notificationsResult,
    cardsResult,
    categoriesResult,
    accountsResult,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_dismissed", false)
      .order("trigger_at", { ascending: false })
      .limit(40),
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
      .order("type", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("accounts")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
  ]);

  let notifications =
    (notificationsResult.data as NotificationItem[] | null) ?? [];

  // Fallback gracioso se a coluna is_dismissed (Etapa 6) ainda nao foi criada no Supabase
  if (notificationsResult.error) {
    const fallbackRes = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("trigger_at", { ascending: false })
      .limit(40);
    notifications = (fallbackRes.data as NotificationItem[] | null) ?? [];
  }

  const profile = (profileResult.data as Profile | null) ?? null;
  const cards = (cardsResult.data as Card[] | null) ?? [];
  const categories = (categoriesResult.data as Category[] | null) ?? [];
  const accounts = (accountsResult.data as Account[] | null) ?? [];

  return (
    <AppPreferencesProvider
      initialProfile={profile}
      initialNotifications={notifications}
      initialCards={cards}
      initialCategories={categories}
      initialAccounts={accounts}
    >
      <AppShell userEmail={user.email}>{children}</AppShell>
    </AppPreferencesProvider>
  );
}
