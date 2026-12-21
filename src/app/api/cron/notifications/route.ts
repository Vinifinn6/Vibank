import { NextResponse, type NextRequest } from "next/server";
import {
  generateAlertsForUser,
  getTodayInBrazilYMD,
} from "@/lib/notifications-engine";
import {
  getWebPushConfig,
  sendWebPushNotification,
} from "@/lib/push-server";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Budget,
  Card,
  Category,
  Installment,
  Invoice,
  NotificationItem,
  Profile,
  PushSubscriptionRecord,
  Receivable,
  Transaction,
} from "@/types/database";

export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = request.headers.get("authorization");
  if (authHeader === `Bearer ${secret}`) {
    return true;
  }

  const querySecret = request.nextUrl.searchParams.get("secret");
  if (querySecret && querySecret === secret) {
    return true;
  }

  return false;
}

async function handleCron(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { error: "Não autorizado. Configure CRON_SECRET." },
      { status: 401 }
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY não configurada no ambiente do servidor.",
      },
      { status: 503 }
    );
  }

  const pushConfig = getWebPushConfig();
  if (!pushConfig.isConfigured) {
    return NextResponse.json(
      { error: "Chaves VAPID não configuradas no ambiente do servidor." },
      { status: 503 }
    );
  }

  // Busca todas as inscricoes ativas agrupadas por usuario
  const subsRes = await admin.from("push_subscriptions").select("*");
  if (subsRes.error) {
    return NextResponse.json(
      { error: "Falha ao ler push_subscriptions.", details: subsRes.error.message },
      { status: 500 }
    );
  }

  const allSubs = (subsRes.data as PushSubscriptionRecord[] | null) ?? [];
  const subsByUser = new Map<string, PushSubscriptionRecord[]>();

  for (const sub of allSubs) {
    const list = subsByUser.get(sub.user_id) ?? [];
    list.push(sub);
    subsByUser.set(sub.user_id, list);
  }

  const userIds = Array.from(subsByUser.keys());
  if (userIds.length === 0) {
    return NextResponse.json({
      ok: true,
      processedUsers: 0,
      alertsCreated: 0,
      pushesSent: 0,
    });
  }

  const today = getTodayInBrazilYMD();
  let processedUsers = 0;
  let alertsCreated = 0;
  let pushesSent = 0;
  let expiredCleaned = 0;

  for (const userId of userIds) {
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
      admin.from("profiles").select("*").eq("id", userId).maybeSingle(),
      admin.from("cards").select("*").eq("user_id", userId),
      admin.from("categories").select("*").eq("user_id", userId),
      admin.from("transactions").select("*").eq("user_id", userId),
      admin.from("installments").select("*").eq("user_id", userId),
      admin.from("invoices").select("*").eq("user_id", userId),
      admin.from("budgets").select("*").eq("user_id", userId),
      admin
        .from("receivables")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "pending"),
    ]);

    const profile = (profileRes.data as Profile | null) ?? null;
    if (profile && profile.notifications_enabled === false) {
      continue;
    }

    processedUsers += 1;

    const generated = generateAlertsForUser({
      profile,
      cards: (cardsRes.data as Card[] | null) ?? [],
      categories: (categoriesRes.data as Category[] | null) ?? [],
      transactions: (transactionsRes.data as Transaction[] | null) ?? [],
      installments: (installmentsRes.data as Installment[] | null) ?? [],
      invoices: (invoicesRes.data as Invoice[] | null) ?? [],
      budgets: (budgetsRes.data as Budget[] | null) ?? [],
      receivables: (receivablesRes.data as Receivable[] | null) ?? [],
      today,
    });

    if (generated.length > 0) {
      const existingRes = await admin
        .from("notifications")
        .select("event_key")
        .eq("user_id", userId)
        .not("event_key", "is", null);

      const existingKeys = new Set(
        ((existingRes.data as Array<{ event_key: string | null }> | null) ?? [])
          .map((r) => r.event_key)
          .filter((k): k is string => Boolean(k))
      );

      const toInsert = generated
        .filter((a) => !existingKeys.has(a.event_key))
        .map((a) => ({
          user_id: userId,
          title: a.title,
          message: a.message,
          type: a.type,
          event_key: a.event_key,
          action_url: a.action_url,
          is_read: false,
          is_dismissed: false,
        }));

      if (toInsert.length > 0) {
        const ins = await admin
          .from("notifications")
          .upsert(toInsert, {
            onConflict: "user_id,event_key",
            ignoreDuplicates: true,
          })
          .select("id");
        alertsCreated += ins.data?.length ?? 0;
      }
    }

    // Busca alertas ativos ainda nao disparados via push (criados nos ultimos 2 dias)
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const unsentRes = await admin
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .eq("is_dismissed", false)
      .is("push_sent_at", null)
      .not("event_key", "is", null)
      .gte("created_at", twoDaysAgo)
      .order("trigger_at", { ascending: false })
      .limit(5);

    const unsentAlerts = (unsentRes.data as NotificationItem[] | null) ?? [];
    if (unsentAlerts.length === 0) continue;

    const userSubs = subsByUser.get(userId) ?? [];
    const expiredSubIds = new Set<string>();
    const sentAlertIds: string[] = [];

    for (const alert of unsentAlerts) {
      let deliveredToAny = false;

      for (const sub of userSubs) {
        if (expiredSubIds.has(sub.id)) continue;

        const res = await sendWebPushNotification(sub, {
          title: alert.title,
          body: alert.message,
          url: alert.action_url || "/",
          tag: alert.event_key || alert.id,
        });

        if (res.ok) {
          deliveredToAny = true;
          pushesSent += 1;
        } else if (res.expired) {
          expiredSubIds.add(sub.id);
        }
      }

      if (deliveredToAny) {
        sentAlertIds.push(alert.id);
      }
    }

    if (sentAlertIds.length > 0) {
      await admin
        .from("notifications")
        .update({ push_sent_at: new Date().toISOString() })
        .in("id", sentAlertIds);
    }

    if (expiredSubIds.size > 0) {
      await admin
        .from("push_subscriptions")
        .delete()
        .in("id", Array.from(expiredSubIds));
      expiredCleaned += expiredSubIds.size;
    }
  }

  return NextResponse.json({
    ok: true,
    today,
    processedUsers,
    alertsCreated,
    pushesSent,
    expiredCleaned,
  });
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
