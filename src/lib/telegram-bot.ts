import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addMonths,
  buildBillingInstallmentSchedule,
  buildInstallmentPlans,
  buildUpcomingDeadlines,
  calculateCardInvoice,
  diffCalendarDays,
  formatMonthYearFull,
  formatMonthYearShort,
  formatYMDShortPT,
  formatYMDToISO,
  fromCents,
  getBestPurchaseDayInfo,
  getDaysInMonth,
  getDefaultCardInvoicePeriod,
  getInvoicePeriodForPurchase,
  parseISODate,
  toCents,
  type YMD,
} from "@/lib/billing-engine";
import { formatCurrency, getPaymentMethodLabel } from "@/lib/format";
import { normalizeNotifyDaysBefore } from "@/lib/notifications-engine";
import {
  buildMonthlySpendingByCategory,
  getMonthlyExpenseEntries,
} from "@/lib/reports-engine";
import {
  getFortalezaDateTime,
  type FortalezaDateTimeContext,
  type TelegramAiParsedIntent,
} from "@/lib/telegram-ai";
import {
  answerTelegramCallbackQuery,
  editTelegramMessage,
  escapeTelegramHtml,
  sendTelegramMessage,
  type TelegramCallbackQuery,
  type TelegramInlineKeyboardMarkup,
} from "@/lib/telegram-client";
import type {
  Budget,
  Card,
  Category,
  Installment,
  Invoice,
  PaymentMethod,
  Profile,
  Receivable,
  Transaction,
} from "@/types/database";

const VALID_EXPENSE_METHODS: ReadonlySet<PaymentMethod> = new Set([
  "credit_card",
  "pix",
  "debit",
  "cash",
  "boleto",
  "transfer",
]);

const VALID_INCOME_METHODS: ReadonlySet<PaymentMethod> = new Set([
  "pix",
  "debit",
  "cash",
  "transfer",
  "boleto",
]);

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isValidISODate(value?: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  return d <= getDaysInMonth(y, m);
}

function parseMonthYM(
  monthStr?: string | null
): { year: number; month: number } | null {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return null;
  const [y, m] = monthStr.split("-").map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12) return null;
  return { year: y, month: m };
}

function formatDatePT(isoDate: string, referenceYear?: number): string {
  return formatYMDShortPT(parseISODate(isoDate), referenceYear);
}

function advanceOneMonthISO(isoDate: string): string {
  const parsed = parseISODate(isoDate);
  const next = addMonths(parsed.year, parsed.month, 1);
  const clampedDay = Math.min(parsed.day, getDaysInMonth(next.year, next.month));
  return formatYMDToISO({ year: next.year, month: next.month, day: clampedDay });
}

function truncateButtonLabel(text: string, maxLen = 46): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message || "").toLowerCase();
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    msg.includes("linked_transaction_id")
  );
}

export interface UserFinancialSnapshot {
  profile: Profile | null;
  cards: Card[];
  categories: Category[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  budgets: Budget[];
  receivables: Receivable[];
}

export async function loadUserFinancialSnapshot(
  admin: SupabaseClient,
  userId: string
): Promise<UserFinancialSnapshot> {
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
    admin
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .order("purchase_date", { ascending: false }),
    admin.from("installments").select("*").eq("user_id", userId),
    admin.from("invoices").select("*").eq("user_id", userId),
    admin.from("budgets").select("*").eq("user_id", userId),
    admin
      .from("receivables")
      .select("*")
      .eq("user_id", userId)
      .order("expected_date", { ascending: true }),
  ]);

  return {
    profile: (profileRes.data as Profile | null) ?? null,
    cards: (cardsRes.data as Card[] | null) ?? [],
    categories: (categoriesRes.data as Category[] | null) ?? [],
    transactions: (transactionsRes.data as Transaction[] | null) ?? [],
    installments: (installmentsRes.data as Installment[] | null) ?? [],
    invoices: (invoicesRes.data as Invoice[] | null) ?? [],
    budgets: (budgetsRes.data as Budget[] | null) ?? [],
    receivables: (receivablesRes.data as Receivable[] | null) ?? [],
  };
}

export async function loadLightUserContext(
  admin: SupabaseClient,
  userId: string
): Promise<{
  profile: Profile | null;
  categories: Category[];
  cards: Card[];
  pendingReceivables: Receivable[];
}> {
  const [profileRes, categoriesRes, cardsRes, receivablesRes] =
    await Promise.all([
      admin.from("profiles").select("*").eq("id", userId).maybeSingle(),
      admin.from("categories").select("*").eq("user_id", userId),
      admin
        .from("cards")
        .select("*")
        .eq("user_id", userId)
        .eq("is_active", true),
      admin
        .from("receivables")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "pending")
        .order("expected_date", { ascending: true }),
    ]);

  return {
    profile: (profileRes.data as Profile | null) ?? null,
    categories: (categoriesRes.data as Category[] | null) ?? [],
    cards: (cardsRes.data as Card[] | null) ?? [],
    pendingReceivables: (receivablesRes.data as Receivable[] | null) ?? [],
  };
}

// ============================================================================
// COMANDOS RAPIDOS DIRETOS (ZERO CUSTO DE IA)
// ============================================================================

export function buildHelpMessage(): string {
  return [
    "<b>Aureo · Assistente Financeiro Pessoal</b>",
    "",
    "Você pode enviar mensagens naturais por texto, áudio ou foto:",
    "• <b>Gasto rápido:</b> <code>50 nubank lanche mcdonalds</code>",
    "• <b>Parcelado:</b> <code>300 inter tenis em 3x</code>",
    "• <b>Gasto + rateio:</b> <code>120 nubank pizza e Pedro me deve 60</code>",
    "• <b>A receber:</b> <code>Joao me deve 35 do uber</code>",
    "• <b>Baixa de dívida:</b> <code>Pedro pagou os 60 da pizza</code>",
    "• <b>Receita:</b> <code>Recebi 250 de freela no pix</code>",
    "• <b>Áudio:</b> grave falando um gasto ou consulta normalmente",
    "• <b>Foto / Print:</b> envie foto de notinha ou print de Pix",
    "• <b>Consultas:</b> <code>quanto gastei de alimentacao esse mes?</code>",
    "",
    "<b>Comandos diretos (instantâneos):</b>",
    "• /resumo — gastos do mês, meta, faturas e a receber",
    "• /devendo — pendências a receber com botão para marcar recebido",
    "• /vencimentos — faturas e contas vencendo nos próximos 7 dias",
    "• /ajuda — exibe esta lista novamente",
  ].join("\n");
}

export async function handleSummaryCommand(
  admin: SupabaseClient,
  userId: string,
  chatId: string | number
): Promise<void> {
  const now = getFortalezaDateTime();
  const snapshot = await loadUserFinancialSnapshot(admin, userId);

  const expenseTxs = snapshot.transactions.filter((t) => t.type === "expense");
  const spending = buildMonthlySpendingByCategory({
    year: now.today.year,
    month: now.today.month,
    cards: snapshot.cards,
    transactions: expenseTxs,
    installments: snapshot.installments,
    invoices: snapshot.invoices,
    today: now.today,
  });

  const globalBudget = snapshot.budgets.find(
    (b) => b.is_global && Number(b.amount) > 0
  );

  const lines: string[] = [
    `<b>Resumo de ${escapeTelegramHtml(formatMonthYearFull(now.today.year, now.today.month))}</b>`,
    "",
    `<b>Total gasto no mês:</b> ${escapeTelegramHtml(formatCurrency(spending.totalSpent))}`,
  ];

  if (globalBudget) {
    const limit = Number(globalBudget.amount);
    const pct = Math.round((spending.totalSpent / limit) * 100);
    const statusText =
      pct >= 100
        ? "meta ultrapassada"
        : pct >= 80
          ? "atenção ao limite"
          : "dentro da meta";
    lines.push(
      `<b>Meta mensal:</b> ${pct}% de ${escapeTelegramHtml(formatCurrency(limit))} (${statusText})`
    );
  }

  // Faturas abertas / fechadas nao pagas de cada cartao ativo
  const activeCards = snapshot.cards.filter((c) => c.is_active);
  if (activeCards.length > 0) {
    lines.push("");
    lines.push("<b>Faturas dos cartões ativos:</b>");
    for (const card of activeCards) {
      const period = getDefaultCardInvoicePeriod({
        card,
        transactions: expenseTxs,
        installments: snapshot.installments,
        invoices: snapshot.invoices,
        today: now.today,
      });
      const inv = calculateCardInvoice({
        card,
        year: period.year,
        month: period.month,
        transactions: expenseTxs,
        installments: snapshot.installments,
        invoices: snapshot.invoices,
        today: now.today,
      });
      const statusLabel =
        inv.status === "paid"
          ? "Paga"
          : inv.isOverdue
            ? "Em atraso"
            : inv.status === "closed"
              ? "Fechada"
              : "Aberta";
      const periodLabel = formatMonthYearShort(period.year, period.month);
      const dueLabel = formatYMDShortPT(inv.dueDate, now.today.year);

      lines.push(
        `• <b>${escapeTelegramHtml(card.name)}</b> (${periodLabel} · ${statusLabel}): ${escapeTelegramHtml(formatCurrency(inv.totalAmount))} · vence ${escapeTelegramHtml(dueLabel)}`
      );
    }
  }

  // Pendentes a receber
  const pendingRecs = snapshot.receivables.filter((r) => r.status === "pending");
  if (pendingRecs.length > 0) {
    const totalPendingCents = pendingRecs.reduce(
      (sum, r) => sum + toCents(Number(r.amount)),
      0
    );
    lines.push("");
    lines.push(
      `<b>A receber pendente:</b> ${escapeTelegramHtml(formatCurrency(fromCents(totalPendingCents)))} (${pendingRecs.length} ${
        pendingRecs.length === 1 ? "item" : "itens"
      } · use /devendo)`
    );
  }

  await sendTelegramMessage({ chatId, text: lines.join("\n") });
}

export function buildPendingReceivablesPayload(params: {
  pending: Receivable[];
  todayISO: string;
  referenceYear: number;
  headerNote?: string;
}): { text: string; replyMarkup?: TelegramInlineKeyboardMarkup } {
  const { pending, todayISO, referenceYear, headerNote } = params;

  const lines: string[] = [];
  if (headerNote) {
    lines.push(headerNote);
    lines.push("");
  }

  if (pending.length === 0) {
    lines.push("<b>Pendências a receber</b>");
    lines.push("Nenhuma pendência em aberto no momento.");
    return { text: lines.join("\n") };
  }

  const totalCents = pending.reduce(
    (sum, r) => sum + toCents(Number(r.amount)),
    0
  );

  lines.push(
    `<b>Pendências a receber (${pending.length}) · Total: ${escapeTelegramHtml(formatCurrency(fromCents(totalCents)))}</b>`
  );
  lines.push("");

  const keyboardRows: TelegramInlineKeyboardMarkup["inline_keyboard"] = [];

  for (const item of pending.slice(0, 25)) {
    const overdueTag =
      item.expected_date < todayISO ? " · atrasado" : "";
    const recurringTag = item.is_recurring ? " · mensal" : "";
    const dateLabel = formatDatePT(item.expected_date, referenceYear);

    lines.push(
      `• <b>${escapeTelegramHtml(item.person_name)}</b> — ${escapeTelegramHtml(item.description)}: <b>${escapeTelegramHtml(formatCurrency(Number(item.amount)))}</b> (prev. ${escapeTelegramHtml(dateLabel)}${overdueTag}${recurringTag})`
    );

    keyboardRows.push([
      {
        text: truncateButtonLabel(
          `Recebido: ${item.person_name} (${formatCurrency(Number(item.amount))})`
        ),
        callback_data: `pay_rec:${item.id}`,
      },
    ]);
  }

  if (pending.length > 25) {
    lines.push("");
    lines.push(
      `<i>Mostrando as 25 primeiras pendências. Veja todas em /receber no app.</i>`
    );
  }

  lines.push("");
  lines.push("<i>Toque em um botão abaixo para marcar como recebido:</i>");

  return {
    text: lines.join("\n"),
    replyMarkup: { inline_keyboard: keyboardRows },
  };
}

export async function handleReceivablesCommand(
  admin: SupabaseClient,
  userId: string,
  chatId: string | number
): Promise<void> {
  const now = getFortalezaDateTime();
  const { data } = await admin
    .from("receivables")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "pending")
    .order("expected_date", { ascending: true });

  const pending = (data as Receivable[] | null) ?? [];
  const payload = buildPendingReceivablesPayload({
    pending,
    todayISO: now.todayISO,
    referenceYear: now.today.year,
  });

  await sendTelegramMessage({
    chatId,
    text: payload.text,
    replyMarkup: payload.replyMarkup,
  });
}

export async function handleDueDatesCommand(
  admin: SupabaseClient,
  userId: string,
  chatId: string | number
): Promise<void> {
  const now = getFortalezaDateTime();
  const snapshot = await loadUserFinancialSnapshot(admin, userId);

  const deadlines = buildUpcomingDeadlines({
    cards: snapshot.cards.filter((c) => c.is_active),
    transactions: snapshot.transactions.filter((t) => t.type === "expense"),
    installments: snapshot.installments,
    invoices: snapshot.invoices,
    today: now.today,
    horizonDays: 7,
  });

  const dueReceivables = snapshot.receivables.filter((r) => {
    if (r.status !== "pending") return false;
    const diff = diffCalendarDays(now.today, parseISODate(r.expected_date));
    return diff <= 7 && diff >= -15;
  });

  if (deadlines.length === 0 && dueReceivables.length === 0) {
    await sendTelegramMessage({
      chatId,
      text: [
        "<b>Vencimentos (próximos 7 dias)</b>",
        "",
        "Nenhuma fatura, conta fixa ou cobrança vencendo nos próximos 7 dias.",
      ].join("\n"),
    });
    return;
  }

  const lines: string[] = ["<b>Vencimentos (próximos 7 dias e atrasados)</b>"];

  if (deadlines.length > 0) {
    lines.push("");
    lines.push("<b>Faturas e contas a pagar:</b>");
    for (const item of deadlines) {
      lines.push(
        `• <b>${escapeTelegramHtml(item.title)}</b> (${escapeTelegramHtml(item.subtitle)}) — <b>${escapeTelegramHtml(formatCurrency(item.amount))}</b> · ${escapeTelegramHtml(item.urgencyLabel)} (${escapeTelegramHtml(item.dueDateLabel)})`
      );
    }
  }

  if (dueReceivables.length > 0) {
    lines.push("");
    lines.push("<b>Valores a receber previstos:</b>");
    for (const rec of dueReceivables) {
      const diff = diffCalendarDays(now.today, parseISODate(rec.expected_date));
      const statusText =
        diff < 0
          ? `atrasado há ${Math.abs(diff)} ${Math.abs(diff) === 1 ? "dia" : "dias"}`
          : diff === 0
            ? "previsto hoje"
            : diff === 1
              ? "previsto amanhã"
              : `em ${diff} dias`;
      lines.push(
        `• <b>${escapeTelegramHtml(rec.person_name)}</b> (${escapeTelegramHtml(rec.description)}) — <b>${escapeTelegramHtml(formatCurrency(Number(rec.amount)))}</b> · ${statusText}`
      );
    }
  }

  await sendTelegramMessage({ chatId, text: lines.join("\n") });
}

// ============================================================================
// CALLBACKS DE BOTOES INLINE (undo_tx, undo_rec, pay_rec)
// ============================================================================

async function markReceivableAsReceived(
  admin: SupabaseClient,
  userId: string,
  receivableId: string
): Promise<
  | { ok: true; item: Receivable; nextRecurring: Receivable | null }
  | { ok: false; alreadyReceived?: boolean; error: string }
> {
  const { data: existingData, error: fetchError } = await admin
    .from("receivables")
    .select("*")
    .eq("id", receivableId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError || !existingData) {
    return { ok: false, error: "Pendência não encontrada." };
  }

  const item = existingData as Receivable;
  if (item.status === "received") {
    return {
      ok: false,
      alreadyReceived: true,
      error: "Esta pendência já foi marcada como recebida.",
    };
  }

  const nowISO = new Date().toISOString();
  const { error: updateError } = await admin
    .from("receivables")
    .update({
      status: "received",
      received_at: nowISO,
    })
    .eq("id", item.id)
    .eq("user_id", userId);

  if (updateError) {
    return { ok: false, error: "Não foi possível atualizar o recebimento." };
  }

  let nextRecurring: Receivable | null = null;
  if (item.is_recurring) {
    const nextDate = advanceOneMonthISO(item.expected_date);
    const { data: insertedNext } = await admin
      .from("receivables")
      .insert({
        user_id: userId,
        person_name: item.person_name,
        description: item.description,
        amount: Number(item.amount),
        expected_date: nextDate,
        is_recurring: true,
        status: "pending",
      })
      .select("*")
      .single();

    if (insertedNext) {
      nextRecurring = insertedNext as Receivable;
    }
  }

  return { ok: true, item, nextRecurring };
}

export async function handleTelegramCallbackQuery(
  admin: SupabaseClient,
  userId: string,
  callback: TelegramCallbackQuery
): Promise<void> {
  const data = callback.data?.trim() ?? "";
  const chatId = callback.message?.chat.id;
  const messageId = callback.message?.message_id;

  if (!data || !chatId || !messageId) {
    await answerTelegramCallbackQuery({
      callbackQueryId: callback.id,
      text: "Ação indisponível.",
    });
    return;
  }

  // 1) Desfazer transacao (e parcelas + eventual rateio vinculado)
  if (data.startsWith("undo_tx:")) {
    const txId = data.slice("undo_tx:".length).trim();
    if (!txId) {
      await answerTelegramCallbackQuery({
        callbackQueryId: callback.id,
        text: "Identificador inválido.",
      });
      return;
    }

    const { data: existingTx } = await admin
      .from("transactions")
      .select("id, description, total_amount, total_installments")
      .eq("id", txId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!existingTx) {
      await answerTelegramCallbackQuery({
        callbackQueryId: callback.id,
        text: "Este lançamento já havia sido removido.",
      });
      await editTelegramMessage({
        chatId,
        messageId,
        text: "<b>Lançamento já removido.</b>",
      });
      return;
    }

    // Remove eventuais rateios vinculados (ignora erro se coluna ainda nao foi migrada)
    const { error: recDelErr } = await admin
      .from("receivables")
      .delete()
      .eq("linked_transaction_id", txId)
      .eq("user_id", userId);
    if (recDelErr && !isMissingColumnError(recDelErr)) {
      // segue para excluir a transacao normalmente
    }

    // Remove parcelas explicitamente e depois a transacao principal
    await admin
      .from("installments")
      .delete()
      .eq("transaction_id", txId)
      .eq("user_id", userId);

    const { error: delError } = await admin
      .from("transactions")
      .delete()
      .eq("id", txId)
      .eq("user_id", userId);

    if (delError) {
      await answerTelegramCallbackQuery({
        callbackQueryId: callback.id,
        text: "Não foi possível desfazer agora.",
        showAlert: true,
      });
      return;
    }

    const tx = existingTx as {
      description: string;
      total_amount: number;
      total_installments: number;
    };

    const extraInfo =
      tx.total_installments > 1
        ? ` (e todas as ${tx.total_installments} parcelas)`
        : "";

    await answerTelegramCallbackQuery({
      callbackQueryId: callback.id,
      text: "Lançamento desfeito.",
    });

    await editTelegramMessage({
      chatId,
      messageId,
      text: [
        "<b>Lançamento excluído</b>",
        `• ${escapeTelegramHtml(tx.description)} — ${escapeTelegramHtml(formatCurrency(Number(tx.total_amount)))}${extraInfo}`,
        "<i>Os dados foram removidos do Aureo.</i>",
      ].join("\n"),
    });
    return;
  }

  // 2) Desfazer lancamento isolado em receivables
  if (data.startsWith("undo_rec:")) {
    const recId = data.slice("undo_rec:".length).trim();
    const { data: existingRec } = await admin
      .from("receivables")
      .select("id, person_name, description, amount")
      .eq("id", recId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!existingRec) {
      await answerTelegramCallbackQuery({
        callbackQueryId: callback.id,
        text: "Este registro já havia sido removido.",
      });
      await editTelegramMessage({
        chatId,
        messageId,
        text: "<b>Registro a receber já removido.</b>",
      });
      return;
    }

    const { error: delErr } = await admin
      .from("receivables")
      .delete()
      .eq("id", recId)
      .eq("user_id", userId);

    if (delErr) {
      await answerTelegramCallbackQuery({
        callbackQueryId: callback.id,
        text: "Não foi possível remover agora.",
        showAlert: true,
      });
      return;
    }

    const rec = existingRec as {
      person_name: string;
      description: string;
      amount: number;
    };

    await answerTelegramCallbackQuery({
      callbackQueryId: callback.id,
      text: "Registro removido.",
    });

    await editTelegramMessage({
      chatId,
      messageId,
      text: [
        "<b>Valor a receber excluído</b>",
        `• ${escapeTelegramHtml(rec.person_name)} — ${escapeTelegramHtml(rec.description)} (${escapeTelegramHtml(formatCurrency(Number(rec.amount)))})`,
      ].join("\n"),
    });
    return;
  }

  // 3) Marcar pendencia em receivables como recebida
  if (data.startsWith("pay_rec:")) {
    const recId = data.slice("pay_rec:".length).trim();
    const result = await markReceivableAsReceived(admin, userId, recId);

    if (!result.ok) {
      await answerTelegramCallbackQuery({
        callbackQueryId: callback.id,
        text: result.error,
      });
      return;
    }

    const now = getFortalezaDateTime();
    const confirmationParts = [
      `<b>Recebimento confirmado:</b> ${escapeTelegramHtml(result.item.person_name)} — ${escapeTelegramHtml(result.item.description)} (${escapeTelegramHtml(formatCurrency(Number(result.item.amount)))})`,
    ];
    if (result.nextRecurring) {
      confirmationParts.push(
        `<i>Próxima cobrança mensal agendada para ${escapeTelegramHtml(formatDatePT(result.nextRecurring.expected_date, now.today.year))}.</i>`
      );
    }

    await answerTelegramCallbackQuery({
      callbackQueryId: callback.id,
      text: "Marcado como recebido.",
    });

    // Atualiza a lista de pendencias restante na mesma mensagem
    const { data: remainingData } = await admin
      .from("receivables")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "pending")
      .order("expected_date", { ascending: true });

    const remaining = (remainingData as Receivable[] | null) ?? [];
    const refreshed = buildPendingReceivablesPayload({
      pending: remaining,
      todayISO: now.todayISO,
      referenceYear: now.today.year,
      headerNote: confirmationParts.join("\n"),
    });

    await editTelegramMessage({
      chatId,
      messageId,
      text: refreshed.text,
      replyMarkup: refreshed.replyMarkup,
    });
    return;
  }

  await answerTelegramCallbackQuery({
    callbackQueryId: callback.id,
    text: "Ação não reconhecida.",
  });
}

// ============================================================================
// EXECUCAO DAS ACOES CLASSIFICADAS PELO GEMINI
// ============================================================================

async function insertReceivableWithFallback(
  admin: SupabaseClient,
  row: {
    user_id: string;
    person_name: string;
    description: string;
    amount: number;
    expected_date: string;
    is_recurring: boolean;
    status: "pending";
    linked_transaction_id?: string | null;
  }
): Promise<{ data: Receivable | null; error: string | null }> {
  const firstAttempt = await admin
    .from("receivables")
    .insert(row)
    .select("*")
    .single();

  if (!firstAttempt.error && firstAttempt.data) {
    return { data: firstAttempt.data as Receivable, error: null };
  }

  // Se o usuario ainda nao rodou a migracao da coluna linked_transaction_id, salva sem ela
  if (row.linked_transaction_id && isMissingColumnError(firstAttempt.error)) {
    const fallbackRow = {
      user_id: row.user_id,
      person_name: row.person_name,
      description: row.description,
      amount: row.amount,
      expected_date: row.expected_date,
      is_recurring: row.is_recurring,
      status: row.status,
    };
    const secondAttempt = await admin
      .from("receivables")
      .insert(fallbackRow)
      .select("*")
      .single();

    if (!secondAttempt.error && secondAttempt.data) {
      return { data: secondAttempt.data as Receivable, error: null };
    }
    return {
      data: null,
      error: secondAttempt.error?.message || "Erro ao salvar valor a receber.",
    };
  }

  return {
    data: null,
    error: firstAttempt.error?.message || "Erro ao salvar valor a receber.",
  };
}

export async function executeTelegramAiIntent(params: {
  admin: SupabaseClient;
  userId: string;
  chatId: string | number;
  intent: TelegramAiParsedIntent;
  profile: Profile | null;
  categories: Category[];
  cards: Card[];
  pendingReceivables: Receivable[];
  now: FortalezaDateTimeContext;
}): Promise<void> {
  const {
    admin,
    userId,
    chatId,
    intent,
    profile,
    categories,
    cards,
    pendingReceivables,
    now,
  } = params;

  switch (intent.action) {
    case "add_expense": {
      const amount = Number(intent.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        await sendTelegramMessage({
          chatId,
          text: [
            "<b>Não consegui identificar o valor do gasto.</b>",
            "Tente enviar novamente informando o valor, por exemplo:",
            "<code>50 nubank lanche mcdonalds</code>",
          ].join("\n"),
        });
        return;
      }

      const amountCents = toCents(amount);
      const totalAmount = fromCents(amountCents);
      const title = (intent.title || "Gasto").trim().slice(0, 120);
      const notes = intent.notes?.trim() ? intent.notes.trim().slice(0, 400) : null;
      const purchaseDate = isValidISODate(intent.transaction_date)
        ? intent.transaction_date
        : now.todayISO;

      const expenseCategories = categories.filter((c) => c.type === "expense");
      const matchedCategory =
        expenseCategories.find((c) => c.id === intent.category_id) ?? null;

      const activeCards = cards.filter((c) => c.is_active);
      let selectedCard =
        activeCards.find((c) => c.id === intent.card_id) ?? null;

      let paymentMethod: PaymentMethod =
        intent.payment_method && VALID_EXPENSE_METHODS.has(intent.payment_method)
          ? intent.payment_method
          : selectedCard
            ? "credit_card"
            : "pix";

      const rawInstallments = Math.floor(Number(intent.installments) || 1);
      const totalInstallments = Math.max(1, Math.min(120, rawInstallments));
      const isInstallment = totalInstallments > 1;
      const isRecurring = !isInstallment && Boolean(intent.is_recurring);

      if (isInstallment && paymentMethod !== "credit_card" && activeCards.length > 0) {
        paymentMethod = "credit_card";
      }

      let cardFallbackNote: string | null = null;
      if (paymentMethod === "credit_card") {
        if (!selectedCard && activeCards.length > 0) {
          selectedCard = activeCards[0];
        } else if (!selectedCard && activeCards.length === 0) {
          paymentMethod = "pix";
          cardFallbackNote =
            "Como você ainda não tem cartão cadastrado no Aureo, o gasto foi registrado como Pix.";
        }
      } else {
        selectedCard = null;
      }

      const recurrenceDay = isRecurring
        ? parseISODate(purchaseDate).day
        : null;

      const { data: insertedTx, error: txError } = await admin
        .from("transactions")
        .insert({
          user_id: userId,
          description: title,
          total_amount: totalAmount,
          purchase_date: purchaseDate,
          type: "expense",
          payment_method: paymentMethod,
          card_id: selectedCard?.id ?? null,
          account_id: null,
          category_id: matchedCategory?.id ?? null,
          is_installment: isInstallment,
          total_installments: totalInstallments,
          is_recurring: isRecurring,
          recurrence_day: recurrenceDay,
          notes,
        })
        .select("id")
        .single();

      if (txError || !insertedTx) {
        await sendTelegramMessage({
          chatId,
          text: "Não foi possível salvar este gasto no Aureo agora. Tente novamente em instantes.",
        });
        return;
      }

      const savedTxId = (insertedTx as { id: string }).id;

      // Gera parcelas usando o motor oficial billing-engine.ts
      let scheduleSummary: string | null = null;
      if (isInstallment) {
        const schedule = buildBillingInstallmentSchedule({
          totalCents: amountCents,
          totalInstallments,
          purchaseDateISO: purchaseDate,
          closingDay: selectedCard?.closing_day ?? null,
        });

        const installmentRows = schedule.map((row) => ({
          user_id: userId,
          transaction_id: savedTxId,
          installment_number: row.installment_number,
          total_installments: row.total_installments,
          amount: row.amount,
          reference_month: row.reference_month,
          reference_year: row.reference_year,
          payment_status: "pending" as const,
          invoice_id: null,
        }));

        const { error: instErr } = await admin
          .from("installments")
          .insert(installmentRows);

        if (instErr) {
          // Rollback limpo caso as parcelas falhem
          await admin
            .from("transactions")
            .delete()
            .eq("id", savedTxId)
            .eq("user_id", userId);
          await sendTelegramMessage({
            chatId,
            text: "Não foi possível gerar as parcelas deste lançamento. Tente novamente.",
          });
          return;
        }

        const first = schedule[0];
        const last = schedule[schedule.length - 1];
        scheduleSummary = `${totalInstallments}x de ${formatCurrency(first.amount)} (${formatMonthYearShort(first.reference_year, first.reference_month)} a ${formatMonthYearShort(last.reference_year, last.reference_month)})`;
      }

      // Cria eventuais rateios vinculados em receivables
      const createdSplits: Receivable[] = [];
      const rawSplits = Array.isArray(intent.split_receivables)
        ? intent.split_receivables
        : [];

      for (const split of rawSplits) {
        const splitAmount = Number(split?.amount);
        const person = split?.person_name?.trim();
        if (!person || !Number.isFinite(splitAmount) || splitAmount <= 0) {
          continue;
        }
        const splitDesc =
          split.description?.trim() || `${title} (rateio)`;
        const splitDue = isValidISODate(split.due_date)
          ? split.due_date
          : purchaseDate;

        const insertedSplit = await insertReceivableWithFallback(admin, {
          user_id: userId,
          person_name: person.slice(0, 80),
          description: splitDesc.slice(0, 140),
          amount: fromCents(toCents(splitAmount)),
          expected_date: splitDue,
          is_recurring: Boolean(split.is_recurring),
          status: "pending",
          linked_transaction_id: savedTxId,
        });

        if (insertedSplit.data) {
          createdSplits.push(insertedSplit.data);
        }
      }

      // Monta resumo limpo e editorial (zero emojis)
      const lines: string[] = [
        "<b>Gasto registrado</b>",
        "",
        `• <b>Valor:</b> ${escapeTelegramHtml(formatCurrency(totalAmount))}`,
        `• <b>Título:</b> ${escapeTelegramHtml(title)}`,
        `• <b>Categoria:</b> ${escapeTelegramHtml(matchedCategory?.name ?? "Sem categoria")}`,
      ];

      if (selectedCard) {
        const invoicePeriod = getInvoicePeriodForPurchase(
          purchaseDate,
          selectedCard.closing_day
        );
        const invoiceLabel = formatMonthYearShort(
          invoicePeriod.year,
          invoicePeriod.month
        );
        lines.push(
          `• <b>Cartão:</b> ${escapeTelegramHtml(selectedCard.name)} · Fatura ${escapeTelegramHtml(invoiceLabel)}`
        );
      } else {
        lines.push(
          `• <b>Pagamento:</b> ${escapeTelegramHtml(getPaymentMethodLabel(paymentMethod))}`
        );
      }

      if (scheduleSummary) {
        lines.push(`• <b>Parcelamento:</b> ${escapeTelegramHtml(scheduleSummary)}`);
      }
      if (isRecurring) {
        lines.push(
          `• <b>Recorrência:</b> mensal (todo dia ${String(recurrenceDay).padStart(2, "0")})`
        );
      }

      lines.push(
        `• <b>Data:</b> ${escapeTelegramHtml(formatDatePT(purchaseDate, now.today.year))}`
      );

      if (notes) {
        lines.push(`• <b>Observação:</b> ${escapeTelegramHtml(notes)}`);
      }

      if (createdSplits.length > 0) {
        lines.push("");
        lines.push("<b>Rateio adicionado em A Receber:</b>");
        for (const split of createdSplits) {
          lines.push(
            `• ${escapeTelegramHtml(split.person_name)} — ${escapeTelegramHtml(formatCurrency(Number(split.amount)))} (${escapeTelegramHtml(split.description)})`
          );
        }
        if (profile && !profile.enable_receivables) {
          lines.push(
            "<i>Dica: ative o módulo Dinheiro a Receber em Ajustes > Personalizar Recursos para acompanhar no aplicativo.</i>"
          );
        }
      }

      if (cardFallbackNote) {
        lines.push("");
        lines.push(`<i>${escapeTelegramHtml(cardFallbackNote)}</i>`);
      }

      await sendTelegramMessage({
        chatId,
        text: lines.join("\n"),
        replyMarkup: {
          inline_keyboard: [
            [
              {
                text: "Desfazer lançamento",
                callback_data: `undo_tx:${savedTxId}`,
              },
            ],
          ],
        },
      });
      return;
    }

    case "add_receivable": {
      const amount = Number(intent.amount);
      const person = intent.person_name?.trim();

      if (!person || !Number.isFinite(amount) || amount <= 0) {
        await sendTelegramMessage({
          chatId,
          text: [
            "<b>Não consegui identificar quem deve ou o valor.</b>",
            "Exemplo: <code>Joao me deve 35 do uber</code>",
          ].join("\n"),
        });
        return;
      }

      const description = (
        intent.description ||
        intent.title ||
        "Valor a receber"
      )
        .trim()
        .slice(0, 140);
      const expectedDate = isValidISODate(intent.due_date)
        ? intent.due_date
        : now.todayISO;
      const isRecurring = Boolean(intent.is_recurring);
      const normalizedAmount = fromCents(toCents(amount));

      const inserted = await insertReceivableWithFallback(admin, {
        user_id: userId,
        person_name: person.slice(0, 80),
        description,
        amount: normalizedAmount,
        expected_date: expectedDate,
        is_recurring: isRecurring,
        status: "pending",
      });

      if (!inserted.data) {
        await sendTelegramMessage({
          chatId,
          text: "Não foi possível salvar este valor a receber agora. Tente novamente.",
        });
        return;
      }

      const rec = inserted.data;
      const lines: string[] = [
        "<b>Valor a receber registrado</b>",
        "",
        `• <b>Pessoa:</b> ${escapeTelegramHtml(rec.person_name)}`,
        `• <b>Valor:</b> ${escapeTelegramHtml(formatCurrency(Number(rec.amount)))}`,
        `• <b>Descrição:</b> ${escapeTelegramHtml(rec.description)}`,
        `• <b>Previsão:</b> ${escapeTelegramHtml(formatDatePT(rec.expected_date, now.today.year))}${
          rec.is_recurring ? " (mensal recorrente)" : ""
        }`,
      ];

      if (profile && !profile.enable_receivables) {
        lines.push("");
        lines.push(
          "<i>Dica: ative o módulo Dinheiro a Receber em Ajustes > Personalizar Recursos para visualizar no aplicativo.</i>"
        );
      }

      await sendTelegramMessage({
        chatId,
        text: lines.join("\n"),
        replyMarkup: {
          inline_keyboard: [
            [
              {
                text: "Desfazer",
                callback_data: `undo_rec:${rec.id}`,
              },
            ],
          ],
        },
      });
      return;
    }

    case "mark_receivable_paid": {
      // 1) Correspondencia exata por ID
      const exactMatch = intent.receivable_id
        ? pendingReceivables.find((r) => r.id === intent.receivable_id) ?? null
        : null;

      if (exactMatch) {
        const res = await markReceivableAsReceived(admin, userId, exactMatch.id);
        if (!res.ok) {
          await sendTelegramMessage({ chatId, text: res.error });
          return;
        }

        const lines: string[] = [
          "<b>Recebimento registrado</b>",
          "",
          `• <b>Pessoa:</b> ${escapeTelegramHtml(res.item.person_name)}`,
          `• <b>Descrição:</b> ${escapeTelegramHtml(res.item.description)}`,
          `• <b>Valor:</b> ${escapeTelegramHtml(formatCurrency(Number(res.item.amount)))}`,
        ];
        if (res.nextRecurring) {
          lines.push(
            `• <b>Próxima cobrança mensal:</b> ${escapeTelegramHtml(formatDatePT(res.nextRecurring.expected_date, now.today.year))}`
          );
        }

        await sendTelegramMessage({ chatId, text: lines.join("\n") });
        return;
      }

      // 2) Ambiguidade ou busca por nome da pessoa
      let candidates: Receivable[] = [];
      if (
        Array.isArray(intent.candidate_receivable_ids) &&
        intent.candidate_receivable_ids.length > 0
      ) {
        const idSet = new Set(intent.candidate_receivable_ids);
        candidates = pendingReceivables.filter((r) => idSet.has(r.id));
      }

      if (candidates.length === 0 && intent.person_name) {
        const target = normalizeText(intent.person_name);
        candidates = pendingReceivables.filter((r) =>
          normalizeText(r.person_name).includes(target)
        );
      }

      if (candidates.length === 1) {
        const single = candidates[0];
        const res = await markReceivableAsReceived(admin, userId, single.id);
        if (!res.ok) {
          await sendTelegramMessage({ chatId, text: res.error });
          return;
        }
        const lines: string[] = [
          "<b>Recebimento registrado</b>",
          "",
          `• <b>Pessoa:</b> ${escapeTelegramHtml(res.item.person_name)}`,
          `• <b>Descrição:</b> ${escapeTelegramHtml(res.item.description)}`,
          `• <b>Valor:</b> ${escapeTelegramHtml(formatCurrency(Number(res.item.amount)))}`,
        ];
        if (res.nextRecurring) {
          lines.push(
            `• <b>Próxima cobrança mensal:</b> ${escapeTelegramHtml(formatDatePT(res.nextRecurring.expected_date, now.today.year))}`
          );
        }
        await sendTelegramMessage({ chatId, text: lines.join("\n") });
        return;
      }

      if (candidates.length > 1) {
        const lines = [
          "<b>Encontrei mais de uma pendência compatível.</b>",
          "Qual delas foi paga? Toque no botão correspondente:",
          "",
          ...candidates.map(
            (item) =>
              `• <b>${escapeTelegramHtml(item.person_name)}</b> — ${escapeTelegramHtml(item.description)}: <b>${escapeTelegramHtml(formatCurrency(Number(item.amount)))}</b>`
          ),
        ];

        await sendTelegramMessage({
          chatId,
          text: lines.join("\n"),
          replyMarkup: {
            inline_keyboard: candidates.slice(0, 10).map((item) => [
              {
                text: truncateButtonLabel(
                  `Recebido: ${item.person_name} · ${item.description} (${formatCurrency(Number(item.amount))})`
                ),
                callback_data: `pay_rec:${item.id}`,
              },
            ]),
          },
        });
        return;
      }

      await sendTelegramMessage({
        chatId,
        text: [
          "<b>Não encontrei nenhuma pendência compatível em aberto.</b>",
          "Envie /devendo para ver todas as pendências atuais.",
        ].join("\n"),
      });
      return;
    }

    case "add_income": {
      const amount = Number(intent.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        await sendTelegramMessage({
          chatId,
          text: [
            "<b>Não consegui identificar o valor da receita.</b>",
            "Exemplo: <code>Recebi 250 de freela no pix</code>",
          ].join("\n"),
        });
        return;
      }

      const totalAmount = fromCents(toCents(amount));
      const title = (intent.title || "Receita").trim().slice(0, 120);
      const notes = intent.notes?.trim() ? intent.notes.trim().slice(0, 400) : null;
      const purchaseDate = isValidISODate(intent.transaction_date)
        ? intent.transaction_date
        : now.todayISO;
      const isRecurring = Boolean(intent.is_recurring);
      const recurrenceDay = isRecurring ? parseISODate(purchaseDate).day : null;

      const incomeCategories = categories.filter((c) => c.type === "income");
      const matchedCategory =
        incomeCategories.find((c) => c.id === intent.category_id) ??
        incomeCategories[0] ??
        null;

      const paymentMethod: PaymentMethod =
        intent.payment_method && VALID_INCOME_METHODS.has(intent.payment_method)
          ? intent.payment_method
          : "pix";

      const { data: insertedTx, error: txError } = await admin
        .from("transactions")
        .insert({
          user_id: userId,
          description: title,
          total_amount: totalAmount,
          purchase_date: purchaseDate,
          type: "income",
          payment_method: paymentMethod,
          card_id: null,
          account_id: null,
          category_id: matchedCategory?.id ?? null,
          is_installment: false,
          total_installments: 1,
          is_recurring: isRecurring,
          recurrence_day: recurrenceDay,
          notes,
        })
        .select("id")
        .single();

      if (txError || !insertedTx) {
        await sendTelegramMessage({
          chatId,
          text: "Não foi possível salvar esta receita agora. Tente novamente.",
        });
        return;
      }

      const savedTxId = (insertedTx as { id: string }).id;
      const lines: string[] = [
        "<b>Receita registrada</b>",
        "",
        `• <b>Valor:</b> ${escapeTelegramHtml(formatCurrency(totalAmount))}`,
        `• <b>Título:</b> ${escapeTelegramHtml(title)}`,
        `• <b>Categoria:</b> ${escapeTelegramHtml(matchedCategory?.name ?? "Sem categoria")}`,
        `• <b>Forma:</b> ${escapeTelegramHtml(getPaymentMethodLabel(paymentMethod))}`,
        `• <b>Data:</b> ${escapeTelegramHtml(formatDatePT(purchaseDate, now.today.year))}`,
      ];

      if (notes) {
        lines.push(`• <b>Observação:</b> ${escapeTelegramHtml(notes)}`);
      }

      if (profile && !profile.enable_income_balance) {
        lines.push("");
        lines.push(
          "<i>Aviso: o módulo Saldo, Contas e Receitas está desativado no app. Para ver seu saldo e entradas na tela inicial, ative-o em Ajustes > Personalizar Recursos.</i>"
        );
      }

      await sendTelegramMessage({
        chatId,
        text: lines.join("\n"),
        replyMarkup: {
          inline_keyboard: [
            [
              {
                text: "Desfazer lançamento",
                callback_data: `undo_tx:${savedTxId}`,
              },
            ],
          ],
        },
      });
      return;
    }

    case "query_finances": {
      await handleFinanceQuery(admin, userId, chatId, intent, now);
      return;
    }

    case "unknown":
    default: {
      const reasonLine = intent.reason?.trim()
        ? `<i>${escapeTelegramHtml(intent.reason.trim())}</i>\n\n`
        : "";
      await sendTelegramMessage({
        chatId,
        text: [
          "<b>Não consegui entender o lançamento ou consulta.</b>",
          reasonLine + "Você pode enviar no formato natural, por exemplo:",
          "• <code>50 nubank lanche mcdonalds</code>",
          "• <code>120 nubank pizza e Pedro me deve 60</code>",
          "• <code>quanto gastei de alimentacao esse mes?</code>",
          "• ou envie /ajuda para ver todos os comandos.",
        ].join("\n"),
      });
    }
  }
}

async function handleFinanceQuery(
  admin: SupabaseClient,
  userId: string,
  chatId: string | number,
  intent: TelegramAiParsedIntent,
  now: FortalezaDateTimeContext
): Promise<void> {
  const queryType = intent.query_type ?? "monthly_total";

  if (queryType === "receivables_summary") {
    await handleReceivablesCommand(admin, userId, chatId);
    return;
  }

  const snapshot = await loadUserFinancialSnapshot(admin, userId);
  const expenseTxs = snapshot.transactions.filter((t) => t.type === "expense");
  const targetPeriod = parseMonthYM(intent.month) ?? {
    year: now.today.year,
    month: now.today.month,
  };
  const periodLabel = formatMonthYearFull(targetPeriod.year, targetPeriod.month);

  if (queryType === "installments_summary") {
    const plans = buildInstallmentPlans({
      transactions: expenseTxs,
      installments: snapshot.installments,
      cards: snapshot.cards,
    }).filter((p) => !p.isCompleted);

    if (plans.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: [
          "<b>Parcelamentos ativos</b>",
          "",
          "Você não possui parcelas pendentes no momento.",
        ].join("\n"),
      });
      return;
    }

    const totalRemainingCents = plans.reduce(
      (sum, p) => sum + toCents(p.remainingAmount),
      0
    );

    let currentMonthCents = 0;
    for (const inst of snapshot.installments) {
      if (
        inst.payment_status !== "paid" &&
        inst.reference_year === now.today.year &&
        inst.reference_month === now.today.month
      ) {
        currentMonthCents += toCents(Number(inst.amount));
      }
    }

    const lines: string[] = [
      `<b>Parcelamentos ativos (${plans.length})</b>`,
      "",
      `• <b>Saldo total restante:</b> ${escapeTelegramHtml(formatCurrency(fromCents(totalRemainingCents)))}`,
      `• <b>Parcelas neste mês:</b> ${escapeTelegramHtml(formatCurrency(fromCents(currentMonthCents)))}`,
      "",
    ];

    for (const plan of plans.slice(0, 12)) {
      const endLabel = formatMonthYearShort(
        plan.lastPeriod.year,
        plan.lastPeriod.month
      );
      const cardTag = plan.card ? ` · ${plan.card.name}` : "";
      lines.push(
        `• <b>${escapeTelegramHtml(plan.transaction.description)}</b>${escapeTelegramHtml(cardTag)}: ${plan.paidCount}/${plan.totalCount} pagas · falta ${escapeTelegramHtml(formatCurrency(plan.remainingAmount))} (quita em ${escapeTelegramHtml(endLabel)})`
      );
    }

    await sendTelegramMessage({ chatId, text: lines.join("\n") });
    return;
  }

  if (queryType === "category_spending") {
    const expenseCats = snapshot.categories.filter((c) => c.type === "expense");
    let category =
      expenseCats.find((c) => c.id === intent.category_id) ?? null;

    if (!category && intent.search_term) {
      const q = normalizeText(intent.search_term);
      category =
        expenseCats.find((c) => normalizeText(c.name).includes(q)) ?? null;
    }

    if (!category) {
      // Se nao bateu com nenhuma categoria, cai para busca por termo se houver
      if (intent.search_term) {
        await handleSearchTermQuery(
          chatId,
          intent.search_term,
          targetPeriod,
          Boolean(intent.month),
          snapshot,
          now
        );
        return;
      }
      await sendTelegramMessage({
        chatId,
        text: "Não encontrei essa categoria nas suas categorias cadastradas. Envie /resumo para ver o total do mês.",
      });
      return;
    }

    const entries = getMonthlyExpenseEntries({
      year: targetPeriod.year,
      month: targetPeriod.month,
      cards: snapshot.cards,
      transactions: expenseTxs,
      installments: snapshot.installments,
      invoices: snapshot.invoices,
      today: now.today,
    }).filter((e) => e.categoryId === category.id);

    const totalCents = entries.reduce((sum, e) => sum + e.amountCents, 0);
    const totalSpent = fromCents(totalCents);

    const catBudget =
      snapshot.budgets.find(
        (b) => !b.is_global && b.category_id === category.id && Number(b.amount) > 0
      )?.amount ?? category.monthly_budget;

    const lines: string[] = [
      `<b>${escapeTelegramHtml(category.name)} · ${escapeTelegramHtml(periodLabel)}</b>`,
      "",
      `• <b>Total gasto:</b> ${escapeTelegramHtml(formatCurrency(totalSpent))} (${entries.length} ${
        entries.length === 1 ? "lançamento" : "lançamentos"
      })`,
    ];

    if (catBudget && Number(catBudget) > 0) {
      const pct = Math.round((totalSpent / Number(catBudget)) * 100);
      lines.push(
        `• <b>Meta da categoria:</b> ${pct}% de ${escapeTelegramHtml(formatCurrency(Number(catBudget)))}`
      );
    }

    if (entries.length > 0) {
      lines.push("");
      lines.push("<b>Últimos lançamentos:</b>");
      const sorted = [...entries].sort((a, b) =>
        b.transaction.purchase_date.localeCompare(a.transaction.purchase_date)
      );
      for (const item of sorted.slice(0, 8)) {
        lines.push(
          `• ${escapeTelegramHtml(formatDatePT(item.transaction.purchase_date, now.today.year))} — ${escapeTelegramHtml(item.transaction.description)}: ${escapeTelegramHtml(formatCurrency(item.amount))}`
        );
      }
    }

    await sendTelegramMessage({ chatId, text: lines.join("\n") });
    return;
  }

  if (queryType === "search_term" && intent.search_term?.trim()) {
    await handleSearchTermQuery(
      chatId,
      intent.search_term.trim(),
      targetPeriod,
      Boolean(intent.month),
      snapshot,
      now
    );
    return;
  }

  // Padrao: monthly_total
  const entries = getMonthlyExpenseEntries({
    year: targetPeriod.year,
    month: targetPeriod.month,
    cards: snapshot.cards,
    transactions: expenseTxs,
    installments: snapshot.installments,
    invoices: snapshot.invoices,
    today: now.today,
  });

  const totalCents = entries.reduce((sum, e) => sum + e.amountCents, 0);
  const totalSpent = fromCents(totalCents);

  const catTotals = new Map<string, number>();
  for (const e of entries) {
    const key = e.categoryId ?? "__none__";
    catTotals.set(key, (catTotals.get(key) ?? 0) + e.amountCents);
  }
  const catMap = new Map(snapshot.categories.map((c) => [c.id, c.name]));
  const topCats = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const globalBudget = snapshot.budgets.find(
    (b) => b.is_global && Number(b.amount) > 0
  );

  const lines: string[] = [
    `<b>Gastos de ${escapeTelegramHtml(periodLabel)}</b>`,
    "",
    `• <b>Total:</b> ${escapeTelegramHtml(formatCurrency(totalSpent))} (${entries.length} ${
      entries.length === 1 ? "lançamento" : "lançamentos"
    })`,
  ];

  if (globalBudget) {
    const limit = Number(globalBudget.amount);
    const pct = Math.round((totalSpent / limit) * 100);
    lines.push(
      `• <b>Meta mensal:</b> ${pct}% de ${escapeTelegramHtml(formatCurrency(limit))}`
    );
  }

  if (topCats.length > 0) {
    lines.push("");
    lines.push("<b>Maiores categorias:</b>");
    for (const [catId, cents] of topCats) {
      const name =
        catId === "__none__" ? "Sem categoria" : (catMap.get(catId) ?? "Sem categoria");
      lines.push(
        `• ${escapeTelegramHtml(name)}: ${escapeTelegramHtml(formatCurrency(fromCents(cents)))}`
      );
    }
  }

  await sendTelegramMessage({ chatId, text: lines.join("\n") });
}

async function handleSearchTermQuery(
  chatId: string | number,
  searchTerm: string,
  targetPeriod: { year: number; month: number },
  hasExplicitMonth: boolean,
  snapshot: UserFinancialSnapshot,
  now: FortalezaDateTimeContext
): Promise<void> {
  const normalizedQuery = normalizeText(searchTerm);
  const expenseTxs = snapshot.transactions.filter((t) => t.type === "expense");

  // Busca nas entradas do mes alvo (padrao: mes atual)
  const entries = getMonthlyExpenseEntries({
    year: targetPeriod.year,
    month: targetPeriod.month,
    cards: snapshot.cards,
    transactions: expenseTxs,
    installments: snapshot.installments,
    invoices: snapshot.invoices,
    today: now.today,
  }).filter((e) => {
    const descMatch = normalizeText(e.transaction.description).includes(
      normalizedQuery
    );
    const notesMatch = e.transaction.notes
      ? normalizeText(e.transaction.notes).includes(normalizedQuery)
      : false;
    return descMatch || notesMatch;
  });

  const periodLabel = formatMonthYearFull(targetPeriod.year, targetPeriod.month);

  if (entries.length === 0) {
    await sendTelegramMessage({
      chatId,
      text: [
        `<b>Busca por "${escapeTelegramHtml(searchTerm)}" · ${escapeTelegramHtml(periodLabel)}</b>`,
        "",
        `Nenhum gasto encontrado com esse termo em ${escapeTelegramHtml(periodLabel)}${
          hasExplicitMonth ? "." : "."
        }`,
      ].join("\n"),
    });
    return;
  }

  const totalCents = entries.reduce((sum, e) => sum + e.amountCents, 0);
  const lines: string[] = [
    `<b>Busca por "${escapeTelegramHtml(searchTerm)}" · ${escapeTelegramHtml(periodLabel)}</b>`,
    "",
    `• <b>Total:</b> ${escapeTelegramHtml(formatCurrency(fromCents(totalCents)))} (${entries.length} ${
      entries.length === 1 ? "lançamento" : "lançamentos"
    })`,
    "",
  ];

  const sorted = [...entries].sort((a, b) =>
    b.transaction.purchase_date.localeCompare(a.transaction.purchase_date)
  );
  for (const item of sorted.slice(0, 8)) {
    const noteSuffix = item.transaction.notes
      ? ` (${item.transaction.notes})`
      : "";
    lines.push(
      `• ${escapeTelegramHtml(formatDatePT(item.transaction.purchase_date, now.today.year))} — ${escapeTelegramHtml(item.transaction.description)}${escapeTelegramHtml(noteSuffix)}: ${escapeTelegramHtml(formatCurrency(item.amount))}`
    );
  }

  await sendTelegramMessage({ chatId, text: lines.join("\n") });
}

// ============================================================================
// BONUS: MENSAGEM CONSOLIDADA MATINAL NO TELEGRAM PARA O CRON DIARIO
// ============================================================================

export function buildDailyTelegramDigest(params: {
  profile: Profile | null;
  cards: Card[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  receivables: Receivable[];
  today: YMD;
}): string | null {
  const {
    profile,
    cards,
    transactions,
    installments,
    invoices,
    receivables,
    today,
  } = params;

  const activeCards = cards.filter((c) => c.is_active);
  const expenseTxs = transactions.filter((t) => t.type === "expense");
  const leadDays = normalizeNotifyDaysBefore(profile?.notify_days_before);
  const leadDaysSet = new Set(leadDays);
  const maxLead = leadDays.length > 0 ? Math.max(...leadDays) : 3;

  // 1) Faturas e contas/boletos vencendo dentro do prazo notify_days_before, vencendo hoje ou atrasados
  const deadlines = buildUpcomingDeadlines({
    cards: activeCards,
    transactions: expenseTxs,
    installments,
    invoices,
    today,
    horizonDays: Math.max(7, maxLead),
  }).filter((item) => {
    if (item.daysUntilDue < 0 && item.daysUntilDue >= -15) return true; // atrasados
    if (item.daysUntilDue === 0) return true; // vencendo hoje
    return item.daysUntilDue > 0 && leadDaysSet.has(item.daysUntilDue);
  });

  // 2) Cartao entrando no "Melhor dia de compra" hoje
  const bestDayCards = activeCards
    .map((card) => ({
      card,
      info: getBestPurchaseDayInfo(card, today),
    }))
    .filter((entry) => entry.info.isBestDay);

  // 3) Cobrancas em receivables vencendo hoje
  const todayISO = formatYMDToISO(today);
  const receivablesDueToday = receivables.filter(
    (r) => r.status === "pending" && r.expected_date === todayISO
  );

  // Se nao houver nenhum alerta no dia, nao envia mensagem (anti-spam)
  if (
    deadlines.length === 0 &&
    bestDayCards.length === 0 &&
    receivablesDueToday.length === 0
  ) {
    return null;
  }

  const lines: string[] = [
    `<b>Aureo · Lembretes de hoje (${escapeTelegramHtml(formatYMDShortPT(today, today.year))})</b>`,
  ];

  if (deadlines.length > 0) {
    lines.push("");
    lines.push("<b>Vencimentos e prazos:</b>");
    for (const item of deadlines) {
      lines.push(
        `• <b>${escapeTelegramHtml(item.title)}</b> — ${escapeTelegramHtml(formatCurrency(item.amount))} · ${escapeTelegramHtml(item.urgencyLabel)} (${escapeTelegramHtml(item.dueDateLabel)})`
      );
    }
  }

  if (bestDayCards.length > 0) {
    lines.push("");
    lines.push("<b>Melhor dia de compra hoje:</b>");
    for (const { card, info } of bestDayCards) {
      const targetDueLabel = formatYMDShortPT(info.targetDueDate, today.year);
      lines.push(
        `• <b>${escapeTelegramHtml(card.name)}</b> — até ${info.daysToPay} dias para pagar (vence em ${escapeTelegramHtml(targetDueLabel)})`
      );
    }
  }

  if (receivablesDueToday.length > 0) {
    lines.push("");
    lines.push("<b>A receber previsto para hoje:</b>");
    for (const rec of receivablesDueToday) {
      lines.push(
        `• <b>${escapeTelegramHtml(rec.person_name)}</b> — ${escapeTelegramHtml(rec.description)}: ${escapeTelegramHtml(formatCurrency(Number(rec.amount)))}`
      );
    }
    lines.push("<i>Use /devendo para dar baixa com 1 toque quando receber.</i>");
  }

  return lines.join("\n");
}
