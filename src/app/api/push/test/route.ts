import { NextResponse } from "next/server";
import {
  getWebPushConfig,
  sendWebPushNotification,
} from "@/lib/push-server";
import { createClient } from "@/lib/supabase/server";
import type { PushSubscriptionRecord } from "@/types/database";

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

  const pushConfig = getWebPushConfig();
  if (!pushConfig.isConfigured) {
    return NextResponse.json({
      ok: true,
      mode: "local_fallback",
      message: "Chaves VAPID ainda não configuradas; usando teste local.",
    });
  }

  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("*")
    .eq("user_id", user.id);

  if (error || !data || data.length === 0) {
    return NextResponse.json({
      ok: true,
      mode: "local_fallback",
      message: "Nenhuma inscrição Web Push encontrada; usando teste local.",
    });
  }

  const subscriptions = data as PushSubscriptionRecord[];
  let sent = 0;
  const expiredIds: string[] = [];

  for (const sub of subscriptions) {
    const result = await sendWebPushNotification(sub, {
      title: "Aureo · Notificações ativas",
      body: "Tudo pronto. Você será avisado com antecedência sobre faturas, contas e metas.",
      url: "/ajustes",
      tag: "aureo-test",
    });

    if (result.ok) {
      sent += 1;
    } else if (result.expired) {
      expiredIds.push(sub.id);
    }
  }

  if (expiredIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .in("id", expiredIds)
      .eq("user_id", user.id);
  }

  if (sent === 0) {
    return NextResponse.json({
      ok: true,
      mode: "local_fallback",
      message: "Inscrições expiradas foram limpas; usando teste local.",
    });
  }

  return NextResponse.json({
    ok: true,
    mode: "web_push",
    sentCount: sent,
  });
}
