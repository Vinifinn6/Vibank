import { NextResponse } from "next/server";
import {
  generateAlertsForUser,
  getTodayInBrazilYMD,
} from "@/lib/notifications-engine";
import { createClient } from "@/lib/supabase/server";
import type {
  Budget,
  Card,
  Category,
  Installment,
  Invoice,
  NotificationItem,
  Profile,
  Receivable,
  Transaction,
} from "@/types/database";

export const dynamic = "force-dynamic";

export async function POST() {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const [
    profileRes,
    cardsRes,
    categoriesRes,
    transactionsRes,
    installmentsRes,
    invoicesRes,
    budgetsRes,
    receivablesRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("cards").select("*").eq("user_id", user.id),
    supabase.from("categories").select("*").eq("user_id", user.id),
    supabase.from("transactions").select("*").eq("user_id", user.id),
    supabase.from("installments").select("*").eq("user_id", user.id),
    supabase.from("invoices").select("*").eq("user_id", user.id),
    supabase.from("budgets").select("*").eq("user_id", user.id),
    supabase
      .from("receivables")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "pending"),
  ]);

  const profile = (profileRes.data as Profile | null) ?? null;
  const cards = (cardsRes.data as Card[] | null) ?? [];
  const categories = (categoriesRes.data as Category[] | null) ?? [];
  const transactions = (transactionsRes.data as Transaction[] | null) ?? [];
  const installments = (installmentsRes.data as Installment[] | null) ?? [];
  const invoices = (invoicesRes.data as Invoice[] | null) ?? [];
  const budgets = (budgetsRes.data as Budget[] | null) ?? [];
  const receivables = (receivablesRes.data as Receivable[] | null) ?? [];

  const today = getTodayInBrazilYMD();
  const generated = generateAlertsForUser({
    profile,
    cards,
    categories,
    transactions,
    installments,
    invoices,
    budgets,
    receivables,
    today,
  });

  // Tenta sincronizar usando as colunas da migracao da Etapa 6 (event_key, is_dismissed, action_url)
  const existingWithKeys = await supabase
    .from("notifications")
    .select("id, event_key, is_dismissed")
    .eq("user_id", user.id)
    .not("event_key", "is", null);

  if (existingWithKeys.error) {
    // Fallback gracioso caso o usuario ainda nao tenha rodado o SQL da Etapa 6
    const fallbackExisting = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("trigger_at", { ascending: false })
      .limit(30);

    const dbItems = (fallbackExisting.data as NotificationItem[] | null) ?? [];
    const nowIso = new Date().toISOString();

    const syntheticAlerts: NotificationItem[] = generated.map((alert) => ({
      id: `local-${alert.event_key}`,
      user_id: user.id,
      title: alert.title,
      message: alert.message,
      type: alert.type,
      event_key: alert.event_key,
      action_url: alert.action_url,
      trigger_at: nowIso,
      is_read: false,
      is_dismissed: false,
      created_at: nowIso,
    }));

    return NextResponse.json({
      notifications: [...syntheticAlerts, ...dbItems],
      createdCount: 0,
      migrationPending: true,
    });
  }

  const existingKeys = new Set(
    (
      existingWithKeys.data as Array<{
        id: string;
        event_key: string | null;
        is_dismissed: boolean;
      }>
    )
      .map((row) => row.event_key)
      .filter((k): k is string => Boolean(k))
  );

  const toInsert = generated
    .filter((alert) => !existingKeys.has(alert.event_key))
    .map((alert) => ({
      user_id: user.id,
      title: alert.title,
      message: alert.message,
      type: alert.type,
      event_key: alert.event_key,
      action_url: alert.action_url,
      is_read: false,
      is_dismissed: false,
    }));

  let createdCount = 0;

  if (toInsert.length > 0) {
    const insertRes = await supabase
      .from("notifications")
      .upsert(toInsert, {
        onConflict: "user_id,event_key",
        ignoreDuplicates: true,
      })
      .select("id");

    if (!insertRes.error && insertRes.data) {
      createdCount = insertRes.data.length;
    }
  }

  const visibleRes = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_dismissed", false)
    .order("trigger_at", { ascending: false })
    .limit(40);

  return NextResponse.json({
    notifications: (visibleRes.data as NotificationItem[] | null) ?? [],
    createdCount,
    migrationPending: false,
  });
}
