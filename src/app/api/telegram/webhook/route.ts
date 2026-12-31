import { timingSafeEqual } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getFortalezaDateTime,
  interpretTelegramMessageWithGemini,
} from "@/lib/telegram-ai";
import {
  buildHelpMessage,
  executeTelegramAiIntent,
  handleDueDatesCommand,
  handleReceivablesCommand,
  handleSummaryCommand,
  handleTelegramCallbackQuery,
  loadLightUserContext,
} from "@/lib/telegram-bot";
import {
  downloadTelegramFileAsBase64,
  getTelegramConfig,
  pickOptimalTelegramPhoto,
  sendTelegramChatAction,
  sendTelegramMessage,
  type TelegramUpdate,
} from "@/lib/telegram-client";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isValidSecretToken(
  received: string | null,
  expected: string
): boolean {
  if (!received || !expected) return false;
  const a = Buffer.from(received, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function extractSlashCommand(text?: string): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return null;
  const firstToken = trimmed.split(/\s+/)[0] ?? "";
  // Remove sufixo @NomeDoBot caso o comando venha qualificado
  const baseCommand = firstToken.split("@")[0]?.toLowerCase() ?? "";
  return baseCommand || null;
}

export async function POST(request: NextRequest) {
  const config = getTelegramConfig();

  // Camada 1 de seguranca: valida o cabecalho secreto do webhook do Telegram
  const headerSecret = request.headers.get("x-telegram-bot-api-secret-token");
  if (
    !config.webhookSecret ||
    !isValidSecretToken(headerSecret, config.webhookSecret)
  ) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  // Camada 2 de seguranca: valida estritamente o chat.id autorizado
  const incomingChatId =
    update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;

  if (
    incomingChatId === undefined ||
    !config.allowedChatId ||
    String(incomingChatId) !== config.allowedChatId
  ) {
    // Ignora silenciosamente sem chamar IA e sem acessar o banco
    return NextResponse.json({ ok: true });
  }

  // Verifica se as demais credenciais do servidor estao prontas
  if (!config.botToken || !config.ownerUserId) {
    return NextResponse.json({ ok: true });
  }

  const admin = createAdminClient();
  if (!admin) {
    await sendTelegramMessage({
      chatId: incomingChatId,
      text: "Configuração pendente: SUPABASE_SERVICE_ROLE_KEY não está definida na Vercel.",
    });
    return NextResponse.json({ ok: true });
  }

  try {
    // 1) Botoes inline (callback_query) — sem gastar IA
    if (update.callback_query) {
      await handleTelegramCallbackQuery(
        admin,
        config.ownerUserId,
        update.callback_query
      );
      return NextResponse.json({ ok: true });
    }

    const message = update.message;
    if (!message) {
      return NextResponse.json({ ok: true });
    }

    // 2) Comandos rapidos diretos — sem gastar IA
    const command = extractSlashCommand(message.text);
    if (command) {
      switch (command) {
        case "/start":
        case "/ajuda":
        case "/help":
          await sendTelegramMessage({
            chatId: incomingChatId,
            text: buildHelpMessage(),
          });
          return NextResponse.json({ ok: true });

        case "/resumo":
          await sendTelegramChatAction(incomingChatId, "typing");
          await handleSummaryCommand(admin, config.ownerUserId, incomingChatId);
          return NextResponse.json({ ok: true });

        case "/devendo":
          await sendTelegramChatAction(incomingChatId, "typing");
          await handleReceivablesCommand(
            admin,
            config.ownerUserId,
            incomingChatId
          );
          return NextResponse.json({ ok: true });

        case "/vencimentos":
          await sendTelegramChatAction(incomingChatId, "typing");
          await handleDueDatesCommand(
            admin,
            config.ownerUserId,
            incomingChatId
          );
          return NextResponse.json({ ok: true });

        default:
          await sendTelegramMessage({
            chatId: incomingChatId,
            text: "Comando não reconhecido. Envie /ajuda para ver os comandos disponíveis.",
          });
          return NextResponse.json({ ok: true });
      }
    }

    // 3) Mensagem multimodal (texto, audio/voz ou foto de notinha/Pix)
    const hasText = Boolean(message.text?.trim());
    const hasVoiceOrAudio = Boolean(message.voice || message.audio);
    const hasPhoto = Boolean(message.photo && message.photo.length > 0);

    if (!hasText && !hasVoiceOrAudio && !hasPhoto) {
      await sendTelegramMessage({
        chatId: incomingChatId,
        text: "Envie um texto, um áudio de voz ou uma foto de notinha/print de Pix. Para ver exemplos, envie /ajuda.",
      });
      return NextResponse.json({ ok: true });
    }

    await sendTelegramChatAction(incomingChatId, "typing");

    // Prepara midia em memoria (nunca grava no Storage nem em disco)
    let inlineMedia: {
      base64: string;
      mimeType: string;
      kind: "audio" | "image";
    } | null = null;

    if (message.voice || message.audio) {
      const audioSource = message.voice ?? message.audio!;
      const downloaded = await downloadTelegramFileAsBase64({
        fileId: audioSource.file_id,
        fallbackMimeType: message.voice ? "audio/ogg" : "audio/mpeg",
        knownMimeType: audioSource.mime_type,
      });

      if (!downloaded.ok) {
        await sendTelegramMessage({
          chatId: incomingChatId,
          text: `Não consegui baixar o áudio para transcrever: ${downloaded.error}`,
        });
        return NextResponse.json({ ok: true });
      }

      inlineMedia = {
        base64: downloaded.base64,
        mimeType: downloaded.mimeType,
        kind: "audio",
      };
    } else if (message.photo && message.photo.length > 0) {
      const bestPhoto = pickOptimalTelegramPhoto(message.photo);
      if (!bestPhoto) {
        await sendTelegramMessage({
          chatId: incomingChatId,
          text: "Não consegui abrir a foto enviada. Tente reenviar a imagem.",
        });
        return NextResponse.json({ ok: true });
      }

      const downloaded = await downloadTelegramFileAsBase64({
        fileId: bestPhoto.file_id,
        fallbackMimeType: "image/jpeg",
      });

      if (!downloaded.ok) {
        await sendTelegramMessage({
          chatId: incomingChatId,
          text: `Não consegui baixar a imagem para leitura: ${downloaded.error}`,
        });
        return NextResponse.json({ ok: true });
      }

      inlineMedia = {
        base64: downloaded.base64,
        mimeType: downloaded.mimeType,
        kind: "image",
      };
    }

    const now = getFortalezaDateTime();
    const context = await loadLightUserContext(admin, config.ownerUserId);

    const textPayload = message.text?.trim() || message.caption?.trim() || null;

    const aiResult = await interpretTelegramMessageWithGemini({
      text: textPayload,
      inlineMedia,
      categories: context.categories,
      cards: context.cards,
      pendingReceivables: context.pendingReceivables,
      now,
    });

    // Descarta referencia da midia em memoria imediatamente apos a chamada do Gemini
    inlineMedia = null;

    if (!aiResult.ok) {
      const replyText = aiResult.isTemporary
        ? "A IA do Google AI Studio está temporariamente ocupada agora. Reenvie sua mensagem em alguns segundos."
        : "Não foi possível consultar a IA agora. Verifique se a chave GEMINI_API_KEY e o GEMINI_MODEL estão configurados corretamente na Vercel.";

      await sendTelegramMessage({
        chatId: incomingChatId,
        text: replyText,
      });
      return NextResponse.json({ ok: true });
    }

    await executeTelegramAiIntent({
      admin,
      userId: config.ownerUserId,
      chatId: incomingChatId,
      intent: aiResult.intent,
      profile: context.profile,
      categories: context.categories,
      cards: context.cards,
      pendingReceivables: context.pendingReceivables,
      now,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[telegram/webhook] Erro ao processar atualização:", error);
    try {
      await sendTelegramMessage({
        chatId: incomingChatId,
        text: "Ocorreu um erro temporário ao processar sua mensagem. Tente novamente em instantes.",
      });
    } catch {
      // evita erro secundario
    }
    return NextResponse.json({ ok: true });
  }
}
