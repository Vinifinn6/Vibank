import webpush from "web-push";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface StoredPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function getWebPushConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:notificacoes@aureo.app";

  const isConfigured = Boolean(publicKey && privateKey);

  return {
    publicKey,
    privateKey,
    subject,
    isConfigured,
  };
}

let vapidInitialized = false;

function ensureVapidConfigured(): boolean {
  const cfg = getWebPushConfig();
  if (!cfg.isConfigured) return false;
  if (!vapidInitialized) {
    webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
    vapidInitialized = true;
  }
  return true;
}

export async function sendWebPushNotification(
  subscription: StoredPushSubscription,
  payload: PushPayload
): Promise<{ ok: boolean; expired?: boolean; error?: string }> {
  if (!ensureVapidConfigured()) {
    return { ok: false, error: "Chaves VAPID não configuradas no servidor." };
  }

  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.p256dh,
          auth: subscription.auth,
        },
      },
      JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url ?? "/",
        tag: payload.tag ?? "aureo-alert",
      }),
      {
        TTL: 60 * 60 * 12, // 12 horas
        urgency: "normal",
      }
    );

    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" &&
      err !== null &&
      "statusCode" in err &&
      typeof (err as { statusCode?: unknown }).statusCode === "number"
        ? (err as { statusCode: number }).statusCode
        : undefined;

    if (statusCode === 404 || statusCode === 410) {
      return { ok: false, expired: true, error: "Inscrição expirada." };
    }

    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erro ao enviar notificação push.",
    };
  }
}
