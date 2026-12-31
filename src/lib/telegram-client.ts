/**
 * Cliente leve para a Bot API do Telegram (apenas servidor).
 * Zero dependencias externas — utiliza fetch nativo do Node/Next.js.
 */

export interface TelegramChat {
  id: number;
  type?: string;
  first_name?: string;
  username?: string;
}

export interface TelegramVoice {
  file_id: string;
  file_unique_id?: string;
  duration?: number;
  mime_type?: string;
  file_size?: number;
}

export interface TelegramAudio {
  file_id: string;
  file_unique_id?: string;
  duration?: number;
  mime_type?: string;
  file_name?: string;
  file_size?: number;
}

export interface TelegramPhotoSize {
  file_id: string;
  file_unique_id?: string;
  width: number;
  height: number;
  file_size?: number;
}

export interface TelegramMessage {
  message_id: number;
  date?: number;
  chat: TelegramChat;
  text?: string;
  caption?: string;
  voice?: TelegramVoice;
  audio?: TelegramAudio;
  photo?: TelegramPhotoSize[];
}

export interface TelegramCallbackQuery {
  id: string;
  from: { id: number; first_name?: string; username?: string };
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

export interface TelegramInlineKeyboardButton {
  text: string;
  callback_data: string;
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineKeyboardButton[][];
}

export interface TelegramEnvConfig {
  botToken: string;
  webhookSecret: string;
  allowedChatId: string;
  ownerUserId: string;
  isBotConfigured: boolean;
  isWebhookConfigured: boolean;
}

const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB de seguranca em memoria

export function getTelegramConfig(): TelegramEnvConfig {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? "";
  const allowedChatId = process.env.TELEGRAM_ALLOWED_CHAT_ID?.trim() ?? "";
  const ownerUserId = process.env.TELEGRAM_OWNER_USER_ID?.trim() ?? "";

  return {
    botToken,
    webhookSecret,
    allowedChatId,
    ownerUserId,
    isBotConfigured: Boolean(botToken && allowedChatId),
    isWebhookConfigured: Boolean(
      botToken && webhookSecret && allowedChatId && ownerUserId
    ),
  };
}

/**
 * Escapa caracteres reservados do modo HTML do Telegram.
 */
export function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function callTelegramApi<T = unknown>(
  method: string,
  payload: Record<string, unknown>,
  tokenOverride?: string
): Promise<{ ok: boolean; result?: T; description?: string }> {
  const token = tokenOverride ?? getTelegramConfig().botToken;
  if (!token) {
    return { ok: false, description: "TELEGRAM_BOT_TOKEN não configurado." };
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/${method}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
      }
    );

    const data = (await response.json()) as {
      ok?: boolean;
      result?: T;
      description?: string;
    };

    if (!response.ok || !data.ok) {
      return {
        ok: false,
        description: data.description || `HTTP ${response.status}`,
      };
    }

    return { ok: true, result: data.result };
  } catch (error) {
    return {
      ok: false,
      description:
        error instanceof Error ? error.message : "Erro de rede no Telegram.",
    };
  }
}

export async function sendTelegramMessage(params: {
  chatId: string | number;
  text: string;
  replyMarkup?: TelegramInlineKeyboardMarkup;
  parseMode?: "HTML";
}): Promise<{ ok: boolean; messageId?: number; description?: string }> {
  const { chatId, text, replyMarkup, parseMode = "HTML" } = params;
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: parseMode,
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  const res = await callTelegramApi<{ message_id: number }>(
    "sendMessage",
    payload
  );
  return {
    ok: res.ok,
    messageId: res.result?.message_id,
    description: res.description,
  };
}

export async function editTelegramMessage(params: {
  chatId: string | number;
  messageId: number;
  text: string;
  replyMarkup?: TelegramInlineKeyboardMarkup;
  parseMode?: "HTML";
}): Promise<{ ok: boolean; description?: string }> {
  const { chatId, messageId, text, replyMarkup, parseMode = "HTML" } = params;
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: parseMode,
    disable_web_page_preview: true,
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  const res = await callTelegramApi("editMessageText", payload);
  return { ok: res.ok, description: res.description };
}

export async function answerTelegramCallbackQuery(params: {
  callbackQueryId: string;
  text?: string;
  showAlert?: boolean;
}): Promise<void> {
  await callTelegramApi("answerCallbackQuery", {
    callback_query_id: params.callbackQueryId,
    text: params.text,
    show_alert: params.showAlert ?? false,
  });
}

export async function sendTelegramChatAction(
  chatId: string | number,
  action: "typing" = "typing"
): Promise<void> {
  await callTelegramApi("sendChatAction", {
    chat_id: chatId,
    action,
  });
}

/**
 * Seleciona a resolucao ideal de uma foto enviada no Telegram:
 * prefere uma resolucao nitida para OCR (entre 800px e 1600px) sem baixar arquivos gigantes desnecessarios.
 */
export function pickOptimalTelegramPhoto(
  photos: TelegramPhotoSize[]
): TelegramPhotoSize | null {
  if (!Array.isArray(photos) || photos.length === 0) return null;

  const sorted = [...photos].sort((a, b) => {
    const areaA = (a.width || 0) * (a.height || 0);
    const areaB = (b.width || 0) * (b.height || 0);
    return areaA - areaB;
  });

  // Filtra fotos abaixo de 4 MB
  const withinLimit = sorted.filter(
    (p) => !p.file_size || p.file_size <= 4 * 1024 * 1024
  );
  const candidates = withinLimit.length > 0 ? withinLimit : sorted;

  // Prefere a menor foto que ja tenha boa legibilidade para comprovantes (>= 900px no maior lado)
  const legible = candidates.find(
    (p) => Math.max(p.width || 0, p.height || 0) >= 900
  );

  return legible ?? candidates[candidates.length - 1];
}

function inferMimeTypeFromPath(
  filePath: string,
  fallbackMimeType: string
): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".ogg") || lower.endsWith(".oga") || lower.endsWith(".opus")) {
    return "audio/ogg";
  }
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".m4a") || lower.endsWith(".mp4")) return "audio/mp4";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".webm")) return "audio/webm";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return fallbackMimeType;
}

/**
 * Baixa um arquivo do Telegram em memoria e devolve em base64 (nunca grava em disco nem Storage).
 */
export async function downloadTelegramFileAsBase64(params: {
  fileId: string;
  fallbackMimeType: string;
  knownMimeType?: string;
}): Promise<
  | { ok: true; base64: string; mimeType: string; bytes: number }
  | { ok: false; error: string }
> {
  const token = getTelegramConfig().botToken;
  if (!token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN não configurado." };
  }

  const fileInfoRes = await callTelegramApi<{
    file_path?: string;
    file_size?: number;
  }>("getFile", { file_id: params.fileId }, token);

  if (!fileInfoRes.ok || !fileInfoRes.result?.file_path) {
    return {
      ok: false,
      error: fileInfoRes.description || "Não foi possível localizar o arquivo no Telegram.",
    };
  }

  if (
    fileInfoRes.result.file_size &&
    fileInfoRes.result.file_size > MAX_MEDIA_BYTES
  ) {
    return {
      ok: false,
      error: "O arquivo enviado é grande demais (limite de 10 MB).",
    };
  }

  try {
    const fileUrl = `https://api.telegram.org/file/bot${token}/${fileInfoRes.result.file_path}`;
    const response = await fetch(fileUrl, { cache: "no-store" });
    if (!response.ok) {
      return {
        ok: false,
        error: `Falha ao baixar mídia do Telegram (HTTP ${response.status}).`,
      };
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_MEDIA_BYTES) {
      return {
        ok: false,
        error: "O arquivo enviado é grande demais (limite de 10 MB).",
      };
    }

    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const mimeType =
      params.knownMimeType?.trim() ||
      inferMimeTypeFromPath(
        fileInfoRes.result.file_path,
        params.fallbackMimeType
      );

    return {
      ok: true,
      base64,
      mimeType,
      bytes: arrayBuffer.byteLength,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro ao baixar arquivo do Telegram.",
    };
  }
}
