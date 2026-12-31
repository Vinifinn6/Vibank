import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { formatYMDToISO, type YMD } from "@/lib/billing-engine";
import type { Card, Category, PaymentMethod, Receivable } from "@/types/database";

export type TelegramAiActionType =
  | "add_expense"
  | "add_receivable"
  | "mark_receivable_paid"
  | "add_income"
  | "query_finances"
  | "unknown";

export type TelegramQueryType =
  | "category_spending"
  | "monthly_total"
  | "receivables_summary"
  | "installments_summary"
  | "search_term";

export interface SplitReceivableDraft {
  person_name: string;
  description: string;
  amount: number;
  due_date?: string | null;
  is_recurring?: boolean;
}

export interface TelegramAiParsedIntent {
  action: TelegramAiActionType;
  // add_expense / add_income
  amount?: number | null;
  title?: string | null;
  notes?: string | null;
  category_id?: string | null;
  payment_method?: PaymentMethod | null;
  card_id?: string | null;
  transaction_date?: string | null;
  installments?: number | null;
  is_recurring?: boolean | null;
  split_receivables?: SplitReceivableDraft[] | null;
  // add_receivable / mark_receivable_paid
  person_name?: string | null;
  description?: string | null;
  due_date?: string | null;
  receivable_id?: string | null;
  candidate_receivable_ids?: string[] | null;
  // query_finances
  query_type?: TelegramQueryType | null;
  search_term?: string | null;
  month?: string | null; // YYYY-MM
  // unknown
  reason?: string | null;
}

export interface FortalezaDateTimeContext {
  today: YMD;
  todayISO: string;
  yesterdayISO: string;
  twoDaysAgoISO: string;
  timeHHMM: string;
  weekdayPT: string;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export function getFortalezaDateTime(
  referenceDate: Date = new Date()
): FortalezaDateTimeContext {
  const timeZone = "America/Fortaleza";

  const extractYMD = (date: Date): YMD => {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(date);

      const year = Number(parts.find((p) => p.type === "year")?.value);
      const month = Number(parts.find((p) => p.type === "month")?.value);
      const day = Number(parts.find((p) => p.type === "day")?.value);
      if (year && month && day) {
        return { year, month, day };
      }
    } catch {
      // fallback abaixo
    }
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
    };
  };

  const today = extractYMD(referenceDate);
  const yesterday = extractYMD(new Date(referenceDate.getTime() - 86_400_000));
  const twoDaysAgo = extractYMD(
    new Date(referenceDate.getTime() - 2 * 86_400_000)
  );

  let timeHHMM = "12:00";
  let weekdayPT = "";
  try {
    timeHHMM = new Intl.DateTimeFormat("pt-BR", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(referenceDate);
    weekdayPT = new Intl.DateTimeFormat("pt-BR", {
      timeZone,
      weekday: "long",
    }).format(referenceDate);
  } catch {
    // fallback silencioso
  }

  return {
    today,
    todayISO: formatYMDToISO(today),
    yesterdayISO: formatYMDToISO(yesterday),
    twoDaysAgoISO: formatYMDToISO(twoDaysAgo),
    timeHHMM,
    weekdayPT,
  };
}

const TELEGRAM_INTENT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    action: {
      type: Type.STRING,
      enum: [
        "add_expense",
        "add_receivable",
        "mark_receivable_paid",
        "add_income",
        "query_finances",
        "unknown",
      ],
      description: "Ação financeira identificada na mensagem.",
    },
    amount: {
      type: Type.NUMBER,
      nullable: true,
      description:
        "Valor total numérico em reais (ex: 50 ou 129.9). Para compra parcelada, sempre informe o valor TOTAL da compra (ex: 3x de 100 => 300).",
    },
    title: {
      type: Type.STRING,
      nullable: true,
      description:
        "Título curto e limpo do gasto ou receita (ex: 'Lanche', 'Pizza', 'Uber', 'Mercado', 'Freela').",
    },
    notes: {
      type: Type.STRING,
      nullable: true,
      description:
        "Detalhes importantes para reconhecer na fatura/extrato, como estabelecimento ou destinatário (ex: 'Local: McDonald\\'s', 'Pix para Padaria Central').",
    },
    category_id: {
      type: Type.STRING,
      nullable: true,
      description:
        "ID exato da categoria mais adequada dentre as categorias fornecidas no contexto.",
    },
    payment_method: {
      type: Type.STRING,
      nullable: true,
      enum: ["credit_card", "pix", "debit", "cash", "boleto", "transfer"],
      description: "Forma de pagamento identificada.",
    },
    card_id: {
      type: Type.STRING,
      nullable: true,
      description:
        "ID exato do cartão de crédito fornecido no contexto quando payment_method for 'credit_card'.",
    },
    transaction_date: {
      type: Type.STRING,
      nullable: true,
      description: "Data da transação no formato YYYY-MM-DD.",
    },
    installments: {
      type: Type.INTEGER,
      nullable: true,
      description:
        "Número total de parcelas (padrão 1; ex: 3 para '3x' ou 'em 3 vezes').",
    },
    is_recurring: {
      type: Type.BOOLEAN,
      nullable: true,
      description:
        "True apenas se o usuário indicar explicitamente recorrência mensal (ex: 'todo mês', 'mensal', 'assinatura').",
    },
    split_receivables: {
      type: Type.ARRAY,
      nullable: true,
      description:
        "Lista de pessoas que ficaram devendo parte deste gasto em um rateio/divisão (usado em add_expense).",
      items: {
        type: Type.OBJECT,
        properties: {
          person_name: { type: Type.STRING },
          description: { type: Type.STRING },
          amount: { type: Type.NUMBER },
          due_date: { type: Type.STRING, nullable: true },
          is_recurring: { type: Type.BOOLEAN, nullable: true },
        },
        required: ["person_name", "description", "amount"],
      },
    },
    person_name: {
      type: Type.STRING,
      nullable: true,
      description:
        "Nome da pessoa em add_receivable ou mark_receivable_paid.",
    },
    description: {
      type: Type.STRING,
      nullable: true,
      description: "Descrição da dívida em add_receivable.",
    },
    due_date: {
      type: Type.STRING,
      nullable: true,
      description:
        "Data prevista para receber no formato YYYY-MM-DD (opcional).",
    },
    receivable_id: {
      type: Type.STRING,
      nullable: true,
      description:
        "ID exato do item em receivables quando houver correspondência clara em mark_receivable_paid.",
    },
    candidate_receivable_ids: {
      type: Type.ARRAY,
      nullable: true,
      items: { type: Type.STRING },
      description:
        "Lista de IDs possíveis quando houver ambiguidade entre várias pendências da mesma pessoa em mark_receivable_paid.",
    },
    query_type: {
      type: Type.STRING,
      nullable: true,
      enum: [
        "category_spending",
        "monthly_total",
        "receivables_summary",
        "installments_summary",
        "search_term",
      ],
      description: "Tipo de consulta financeira quando action for query_finances.",
    },
    search_term: {
      type: Type.STRING,
      nullable: true,
      description:
        "Termo de busca específico quando query_type for 'search_term' (ex: 'ifood', 'uber', 'padaria').",
    },
    month: {
      type: Type.STRING,
      nullable: true,
      description:
        "Mês alvo da consulta no formato YYYY-MM (ex: '2026-12'). Null significa mês atual.",
    },
    reason: {
      type: Type.STRING,
      nullable: true,
      description:
        "Motivo breve (sem emojis) caso action seja 'unknown'.",
    },
  },
  required: ["action"],
};

function buildSystemInstruction(params: {
  categories: Category[];
  cards: Card[];
  pendingReceivables: Receivable[];
  now: FortalezaDateTimeContext;
}): string {
  const { categories, cards, pendingReceivables, now } = params;

  const expenseCats = categories
    .filter((c) => c.type === "expense")
    .map((c) => `- id: "${c.id}" | nome: "${c.name}"`)
    .join("\n");

  const incomeCats = categories
    .filter((c) => c.type === "income")
    .map((c) => `- id: "${c.id}" | nome: "${c.name}"`)
    .join("\n");

  const activeCards = cards
    .filter((c) => c.is_active)
    .map(
      (c) =>
        `- id: "${c.id}" | nome: "${c.name}"${
          c.last_four_digits ? ` | final: "${c.last_four_digits}"` : ""
        }`
    )
    .join("\n");

  const receivablesList = pendingReceivables
    .map(
      (r) =>
        `- id: "${r.id}" | pessoa: "${r.person_name}" | descricao: "${
          r.description
        }" | valor: ${Number(r.amount).toFixed(2)} | previsto: "${
          r.expected_date
        }"${r.is_recurring ? " | recorrente" : ""}`
    )
    .join("\n");

  return [
    "Você é o cérebro de interpretação financeira do aplicativo Aureo no Telegram.",
    "Sua única função é interpretar mensagens de texto, áudios em português brasileiro e imagens (notas fiscais, cupons, recibos, comprovantes/prints de Pix ou cartão) e retornar EXCLUSIVAMENTE um JSON válido conforme o schema fornecido.",
    "Nunca use emojis em nenhum campo de texto.",
    "",
    "=== CONTEXTO TEMPORAL ATUAL (Fuso America/Fortaleza) ===",
    `- Hoje: ${now.todayISO} (${now.weekdayPT}, ${now.timeHHMM})`,
    `- Ontem: ${now.yesterdayISO}`,
    `- Anteontem: ${now.twoDaysAgoISO}`,
    `- Mês atual (YYYY-MM): ${now.todayISO.slice(0, 7)}`,
    "",
    "=== CATEGORIAS DE DESPESA DO USUÁRIO ===",
    expenseCats || "(nenhuma cadastrada)",
    "",
    "=== CATEGORIAS DE RECEITA DO USUÁRIO ===",
    incomeCats || "(nenhuma cadastrada)",
    "",
    "=== CARTÕES DE CRÉDITO ATIVOS DO USUÁRIO ===",
    activeCards || "(nenhum cartão cadastrado)",
    "",
    "=== PENDÊNCIAS A RECEBER (receivables status='pending') ===",
    receivablesList || "(nenhuma pendência no momento)",
    "",
    "=== REGRAS DE INTERPRETAÇÃO ===",
    "1. add_expense (gasto avulso, parcelado, recorrente ou combo gasto + rateio):",
    "   - Extraia 'amount' (número positivo). Se disser '3x de 50' ou '3 parcelas de 50', o 'amount' total é 150 e 'installments' é 3. Se disser '300 em 3x', 'amount' é 300 e 'installments' é 3.",
    "   - 'title' deve ser curto e limpo (ex: 'Lanche', 'Pizza', 'Uber', 'Mercado', 'Farmácia').",
    "   - 'notes' deve SEMPRE preservar o nome do estabelecimento, loja, destinatário do Pix ou detalhe importante para reconhecer na fatura (ex: 'Local: McDonald\\'s', 'Pix para João Silva', 'Cupom fiscal Supermercado X'). Se houver local/estabelecimento claro, use 'Local: <nome>'.",
    "   - Escolha 'category_id' usando o ID exato da melhor categoria de DESPESA da lista acima.",
    "   - Identifique 'payment_method': 'credit_card', 'pix', 'debit', 'cash' ou 'boleto'. Se o usuário citar o nome de um dos cartões cadastrados (ex: 'nubank', 'inter', 'itaú', 'c6', 'crédito', 'cartão') ou compra parcelada (ex: '3x'), use 'credit_card' e preencha 'card_id' com o ID exato do cartão correspondente.",
    "   - Se o usuário NÃO citar forma de pagamento em um gasto comum (ex: '50 almoço'), prefira 'credit_card' apenas se houver menção a cartão/parcela; caso contrário use 'pix' se for comprovante Pix ou 'debit' / 'pix' conforme o contexto. Se não houver pista alguma e existir ao menos um cartão, use 'credit_card' com o primeiro cartão somente se fizer sentido, ou 'pix' como padrão seguro quando parecer pagamento à vista.",
    "   - 'transaction_date': use 'YYYY-MM-DD'. Entenda 'ontem', 'anteontem', datas faladas no áudio e a data impressa em cupons/prints de Pix. Se não mencionada, use hoje (" +
      now.todayISO +
      ").",
    "   - 'installments': padrão 1. Detecte '2x', 'em 6 vezes', 'parcelado em 10', etc.",
    "   - 'split_receivables': se o gasto incluir divisão/rateio com outras pessoas:",
    "     * Ex explícito: 'Paguei 120 no nubank da pizza e o Pedro me deve 60' -> amount=120, split_receivables=[{ person_name: 'Pedro', description: 'Pizza (rateio)', amount: 60 }].",
    "     * Ex divisão igualitária: 'Dividi 90 no pix do uber com Ana e Lucas' -> são 3 pessoas no total (usuário + Ana + Lucas), logo 90/3 = 30 cada -> amount=90, split_receivables=[{ person_name: 'Ana', description: 'Uber (rateio)', amount: 30 }, { person_name: 'Lucas', description: 'Uber (rateio)', amount: 30 }].",
    "     * Ex divisão por 2: 'Rachei 80 do almoço com Maria' -> 80/2 = 40 -> split_receivables=[{ person_name: 'Maria', description: 'Almoço (rateio)', amount: 40 }].",
    "2. add_receivable (apenas alguém devendo ao usuário, SEM lançar gasto):",
    "   - Ex: 'João me deve 35 do uber' ou 'Maria me deve 20 todo mês do Spotify'.",
    "   - Extraia 'person_name', 'description', 'amount', 'due_date' (opcional YYYY-MM-DD) e 'is_recurring' (true se mensal/todo mês).",
    "3. mark_receivable_paid (dar baixa em quem pagou):",
    "   - Ex: 'Pedro pagou os 60', 'João me pagou o uber', 'Maria quitou o spotify'.",
    "   - Procure na lista de PENDÊNCIAS A RECEBER acima.",
    "   - Se houver 1 correspondência clara (por nome + valor ou descrição, ou única pendência da pessoa), retorne 'receivable_id' com o ID exato.",
    "   - Se a pessoa tiver VÁRIAS pendências e não der para saber qual delas foi paga, deixe 'receivable_id' como null e preencha 'candidate_receivable_ids' com os IDs possíveis e 'person_name'.",
    "4. add_income (receita / dinheiro que entrou para o usuário):",
    "   - Ex: 'Recebi 250 de freela no pix', 'Caiu meu salário de 3500', ou print de Pix RECEBIDO.",
    "   - Extraia 'amount', 'title', 'notes', 'category_id' (das categorias de RECEITA), 'payment_method' ('pix' padrão), 'transaction_date', 'is_recurring'.",
    "   - Atenção: se alguém que estava na lista de pendências pagou uma dívida (ex: 'Pedro pagou os 60 da pizza'), isso é 'mark_receivable_paid', NÃO 'add_income'!",
    "5. query_finances (perguntas sobre as finanças do usuário):",
    "   - 'quanto gastei de lanche/alimentação esse mês?' -> se corresponder a uma categoria real, use query_type='category_spending' e category_id=<id>; se for um termo específico que não é nome de categoria (ex: 'quanto gastei no ifood?', 'quanto gastei com uber?'), use query_type='search_term' e search_term='ifood'.",
    "   - 'quanto gastei esse mês?' / 'quanto gastei mês passado?' -> query_type='monthly_total' e month='YYYY-MM' (ou null para mês atual).",
    "   - 'quem tá me devendo?' / 'quanto tenho a receber?' -> query_type='receivables_summary'.",
    "   - 'quanto falta de parcela?' / 'quais minhas parcelas?' -> query_type='installments_summary'.",
    "6. Imagens (prints de Pix, cupons fiscais, recibos):",
    "   - Observe cuidadosamente se é um Pix ENVIADO (despesa -> add_expense) ou RECEBIDO (receita -> add_income).",
    "   - Leia valor exato, data do comprovante, nome do estabelecimento ou recebedor (coloque em 'notes') e considere a legenda enviada pelo usuário junto com a foto.",
    "7. unknown:",
    "   - Use apenas quando realmente não houver valor nem intenção financeira identificável (ex: saudação aleatória, imagem ilegível sem valor).",
  ].join("\n");
}

function isRetryableGeminiError(error: unknown): boolean {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : undefined;

  if (status && [429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();

  return (
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("quota") ||
    msg.includes("unavailable") ||
    msg.includes("timeout") ||
    msg.includes("temporar") ||
    msg.includes("503") ||
    msg.includes("502") ||
    msg.includes("fetch failed")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function interpretTelegramMessageWithGemini(params: {
  text?: string | null;
  inlineMedia?: {
    base64: string;
    mimeType: string;
    kind: "audio" | "image";
  } | null;
  categories: Category[];
  cards: Card[];
  pendingReceivables: Receivable[];
  now: FortalezaDateTimeContext;
}): Promise<
  | { ok: true; intent: TelegramAiParsedIntent; model: string }
  | { ok: false; isTemporary: boolean; error: string }
> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      isTemporary: false,
      error: "GEMINI_API_KEY não configurada no servidor.",
    };
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const ai = new GoogleGenAI({ apiKey });
  const systemInstruction = buildSystemInstruction({
    categories: params.categories,
    cards: params.cards,
    pendingReceivables: params.pendingReceivables,
    now: params.now,
  });

  const parts: Array<
    | { text: string }
    | { inlineData: { data: string; mimeType: string } }
  > = [];

  if (params.inlineMedia) {
    parts.push({
      inlineData: {
        data: params.inlineMedia.base64,
        mimeType: params.inlineMedia.mimeType,
      },
    });
  }

  const cleanedText = params.text?.trim();
  if (cleanedText) {
    const prefix =
      params.inlineMedia?.kind === "image"
        ? "Legenda enviada pelo usuário junto com a imagem: "
        : params.inlineMedia?.kind === "audio"
          ? "Texto complementar enviado com o áudio: "
          : "Mensagem do usuário: ";
    parts.push({ text: `${prefix}${cleanedText}` });
  } else if (params.inlineMedia?.kind === "audio") {
    parts.push({
      text: "Ouça este áudio de voz em português brasileiro e extraia a intenção financeira estruturada em JSON.",
    });
  } else if (params.inlineMedia?.kind === "image") {
    parts.push({
      text: "Analise esta foto de nota fiscal, cupom ou print de Pix/comprovante e extraia a intenção financeira estruturada em JSON.",
    });
  }

  if (parts.length === 0) {
    return {
      ok: true,
      intent: { action: "unknown", reason: "Mensagem sem conteúdo legível." },
      model,
    };
  }

  const maxAttempts = 2; // 1 tentativa + 1 retry curto (1.5s) para 429 ou erro temporario
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: TELEGRAM_INTENT_SCHEMA,
          temperature: 0.1,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new Error("Resposta vazia do Gemini.");
      }

      // Remove eventual bloco ```json caso algum modelo devolva cercas de codigo
      const cleanedJson = rawText
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      const parsed = JSON.parse(cleanedJson) as TelegramAiParsedIntent;
      if (!parsed || typeof parsed !== "object" || !parsed.action) {
        return {
          ok: true,
          intent: { action: "unknown", reason: "Não foi possível identificar a ação." },
          model,
        };
      }

      return { ok: true, intent: parsed, model };
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts && isRetryableGeminiError(error)) {
        await sleep(1500);
        continue;
      }
      break;
    }
  }

  return {
    ok: false,
    isTemporary: isRetryableGeminiError(lastError),
    error:
      lastError instanceof Error
        ? lastError.message
        : "Erro inesperado ao consultar o Gemini.",
  };
}
