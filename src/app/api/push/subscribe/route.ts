import { NextResponse, type NextRequest } from "next/server";
import { getWebPushConfig } from "@/lib/push-server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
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

  const { count, error } = await supabase
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  return NextResponse.json({
    vapidConfigured: pushConfig.isConfigured,
    vapidPublicKey: pushConfig.isConfigured ? pushConfig.publicKey : null,
    subscriptionsCount: error ? 0 : count ?? 0,
    migrationPending: Boolean(error),
  });
}

export async function POST(request: NextRequest) {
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

  let body: {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
    userAgent?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const endpoint = body.endpoint?.trim();
  const p256dh = body.keys?.p256dh?.trim();
  const auth = body.keys?.auth?.trim();

  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json(
      { error: "Inscrição Web Push incompleta." },
      { status: 400 }
    );
  }

  const { error: upsertError } = await supabase
    .from("push_subscriptions")
    .upsert(
      {
        user_id: user.id,
        endpoint,
        p256dh,
        auth,
        user_agent: (body.userAgent || request.headers.get("user-agent") || "").slice(
          0,
          300
        ),
      },
      { onConflict: "user_id,endpoint" }
    );

  if (upsertError) {
    return NextResponse.json(
      {
        error:
          "Tabela push_subscriptions ainda não foi criada no Supabase. Rode o arquivo migration_etapa6_notifications.sql.",
        migrationPending: true,
      },
      { status: 400 }
    );
  }

  // Atualiza flag no perfil (silencioso se coluna ainda estiver pendente)
  await supabase
    .from("profiles")
    .update({ notifications_enabled: true })
    .eq("id", user.id);

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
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

  let endpoint: string | undefined;
  let disableAll = false;

  try {
    const body = (await request.json()) as {
      endpoint?: string;
      disableAll?: boolean;
    };
    endpoint = body.endpoint?.trim();
    disableAll = Boolean(body.disableAll);
  } catch {
    // Corpo vazio -> remove todas as inscricoes do usuario
    disableAll = true;
  }

  if (endpoint && !disableAll) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", user.id)
      .eq("endpoint", endpoint);
  } else {
    await supabase.from("push_subscriptions").delete().eq("user_id", user.id);
  }

  const { count } = await supabase
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  if (!count || count === 0 || disableAll) {
    await supabase
      .from("profiles")
      .update({ notifications_enabled: false })
      .eq("id", user.id);
  }

  return NextResponse.json({ ok: true, remainingSubscriptions: count ?? 0 });
}
