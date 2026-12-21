"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { CardStudioModal } from "@/components/cards/card-studio-modal";
import { PhysicalCard } from "@/components/cards/physical-card";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  addMonths,
  calculateCardInvoice,
  calculateCardUsedLimit,
  formatMonthYearFull,
  formatMonthYearShort,
  formatYMDShortPT,
  getBestPurchaseDayInfo,
  getDefaultCardInvoicePeriod,
  getTodayYMD,
  periodKey,
  type MonthPeriod,
} from "@/lib/billing-engine";
import { getCategoryIcon } from "@/lib/category-icons";
import { formatCurrency, formatTransactionDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type {
  Card,
  Category,
  Installment,
  Invoice,
  Transaction,
} from "@/types/database";

interface CardDetailViewProps {
  initialCard: Card;
  transactions: Transaction[];
  initialInstallments: Installment[];
  initialInvoices: Invoice[];
  categories: Category[];
}

export function CardDetailView({
  initialCard,
  transactions,
  initialInstallments,
  initialInvoices,
  categories,
}: CardDetailViewProps) {
  const router = useRouter();
  const { openQuickAdd, openEditTransaction } = useAppPreferences();
  const [card, setCard] = useState<Card>(initialCard);
  const [installments, setInstallments] =
    useState<Installment[]>(initialInstallments);
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices);
  const [isStudioOpen, setIsStudioOpen] = useState(false);

  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);
  const [justPaidPeriod, setJustPaidPeriod] = useState<MonthPeriod | null>(
    null
  );
  const [actionFeedback, setActionFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Sincroniza quando o Server Component recarrega via router.refresh()
  useEffect(() => {
    setCard(initialCard);
  }, [initialCard]);

  useEffect(() => {
    setInstallments(initialInstallments);
  }, [initialInstallments]);

  useEffect(() => {
    setInvoices(initialInvoices);
  }, [initialInvoices]);

  const today = useMemo(() => getTodayYMD(), []);

  const defaultPeriod = useMemo(
    () =>
      getDefaultCardInvoicePeriod({
        card: initialCard,
        transactions,
        installments: initialInstallments,
        invoices: initialInvoices,
        today,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialCard.id]
  );

  const [selectedPeriod, setSelectedPeriod] =
    useState<MonthPeriod>(defaultPeriod);

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat])),
    [categories]
  );

  // Gera lista de meses para o seletor (6 meses anteriores ate 12 meses futuros ou ultima parcela)
  const selectableMonths = useMemo(() => {
    let maxFutureOffset = 12;
    for (const inst of installments) {
      const diff =
        (inst.reference_year - today.year) * 12 +
        (inst.reference_month - today.month);
      if (diff > maxFutureOffset) {
        maxFutureOffset = Math.min(24, diff);
      }
    }

    const list: MonthPeriod[] = [];
    for (let offset = -6; offset <= maxFutureOffset; offset++) {
      list.push(addMonths(today.year, today.month, offset));
    }
    return list;
  }, [installments, today]);

  // Calcula fatura do mes selecionado
  const selectedInvoice = useMemo(
    () =>
      calculateCardInvoice({
        card,
        year: selectedPeriod.year,
        month: selectedPeriod.month,
        transactions,
        installments,
        invoices,
        today,
      }),
    [card, selectedPeriod, transactions, installments, invoices, today]
  );

  // Calcula a PROXIMA fatura em relacao ao mes selecionado
  const nextPeriod = useMemo(
    () => addMonths(selectedPeriod.year, selectedPeriod.month, 1),
    [selectedPeriod]
  );

  const nextInvoice = useMemo(
    () =>
      calculateCardInvoice({
        card,
        year: nextPeriod.year,
        month: nextPeriod.month,
        transactions,
        installments,
        invoices,
        today,
      }),
    [card, nextPeriod, transactions, installments, invoices, today]
  );

  // Calcula limite real usado vs disponivel
  const limitStats = useMemo(
    () =>
      calculateCardUsedLimit({
        card,
        transactions,
        installments,
        invoices,
        today,
      }),
    [card, transactions, installments, invoices, today]
  );

  // Calcula o selo "Melhor dia de compra"
  const bestDayInfo = useMemo(
    () => getBestPurchaseDayInfo(card, today),
    [card, today]
  );

  // Mapa de status e totais para os chips do seletor de mes
  const monthPreviewMap = useMemo(() => {
    const map = new Map<string, { status: string; totalCents: number }>();
    for (const p of selectableMonths) {
      const inv = calculateCardInvoice({
        card,
        year: p.year,
        month: p.month,
        transactions,
        installments,
        invoices,
        today,
      });
      map.set(periodKey(p.year, p.month), {
        status: inv.status,
        totalCents: inv.totalCents,
      });
    }
    return map;
  }, [selectableMonths, card, transactions, installments, invoices, today]);

  function handleStepMonth(delta: number) {
    setActionFeedback(null);
    setJustPaidPeriod(null);
    setSelectedPeriod((prev) => addMonths(prev.year, prev.month, delta));
  }

  async function handleMarkInvoicePaid() {
    setIsUpdatingPayment(true);
    setActionFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error("Sessão expirada. Entre novamente.");
      }

      const paidAt = new Date().toISOString();

      // 1. Registra a fatura daquele mes como PAGA na tabela invoices
      const { data: upsertedInvoice, error: invError } = await supabase
        .from("invoices")
        .upsert(
          {
            user_id: user.id,
            card_id: card.id,
            month: selectedPeriod.month,
            year: selectedPeriod.year,
            status: "paid",
            paid_at: paidAt,
            calculated_total: selectedInvoice.totalAmount,
          },
          { onConflict: "card_id,month,year" }
        )
        .select("*")
        .single();

      if (invError) throw invError;
      const savedInvoice = upsertedInvoice as Invoice;

      // 2. Marca todas as parcelas deste cartao naquele mes como PAGAS
      const monthInstallmentIds = selectedInvoice.items
        .filter((item) => item.kind === "installment" && item.installment?.id)
        .map((item) => item.installment!.id);

      if (monthInstallmentIds.length > 0) {
        const { error: instError } = await supabase
          .from("installments")
          .update({
            payment_status: "paid",
            invoice_id: savedInvoice.id,
          })
          .in("id", monthInstallmentIds)
          .eq("user_id", user.id);

        if (instError) throw instError;
      }

      // 3. Atualiza estado local imediatamente para feedback instantaneo
      setInvoices((prev) => {
        const filtered = prev.filter(
          (inv) =>
            !(
              inv.card_id === card.id &&
              inv.year === selectedPeriod.year &&
              inv.month === selectedPeriod.month
            )
        );
        return [savedInvoice, ...filtered];
      });

      if (monthInstallmentIds.length > 0) {
        const paidSet = new Set(monthInstallmentIds);
        setInstallments((prev) =>
          prev.map((inst) =>
            paidSet.has(inst.id)
              ? {
                  ...inst,
                  payment_status: "paid",
                  invoice_id: savedInvoice.id,
                }
              : inst
          )
        );
      }

      setJustPaidPeriod(selectedPeriod);
      setActionFeedback({
        type: "success",
        text: `Fatura de ${formatMonthYearFull(
          selectedPeriod.year,
          selectedPeriod.month
        )} marcada como paga. Veja abaixo o valor atualizado da próxima fatura.`,
      });
      router.refresh();
    } catch (err) {
      setActionFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Não foi possível registrar o pagamento agora.",
      });
    } finally {
      setIsUpdatingPayment(false);
    }
  }

  async function handleReopenInvoice() {
    setIsUpdatingPayment(true);
    setActionFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error("Sessão expirada. Entre novamente.");
      }

      // Remove o registro de pagamento da fatura (volta ao estado automatico Aberta/Fechada)
      const { error: delError } = await supabase
        .from("invoices")
        .delete()
        .eq("user_id", user.id)
        .eq("card_id", card.id)
        .eq("year", selectedPeriod.year)
        .eq("month", selectedPeriod.month);

      if (delError) throw delError;

      // Reverte parcelas daquele mes para pending
      const monthInstallmentIds = selectedInvoice.items
        .filter((item) => item.kind === "installment" && item.installment?.id)
        .map((item) => item.installment!.id);

      if (monthInstallmentIds.length > 0) {
        const { error: instError } = await supabase
          .from("installments")
          .update({
            payment_status: "pending",
            invoice_id: null,
          })
          .in("id", monthInstallmentIds)
          .eq("user_id", user.id);

        if (instError) throw instError;
      }

      setInvoices((prev) =>
        prev.filter(
          (inv) =>
            !(
              inv.card_id === card.id &&
              inv.year === selectedPeriod.year &&
              inv.month === selectedPeriod.month
            )
        )
      );

      if (monthInstallmentIds.length > 0) {
        const revertedSet = new Set(monthInstallmentIds);
        setInstallments((prev) =>
          prev.map((inst) =>
            revertedSet.has(inst.id)
              ? { ...inst, payment_status: "pending", invoice_id: null }
              : inst
          )
        );
      }

      setJustPaidPeriod(null);
      setActionFeedback({
        type: "success",
        text: "Pagamento desfeito. A fatura voltou ao estado automático do ciclo.",
      });
      router.refresh();
    } catch {
      setActionFeedback({
        type: "error",
        text: "Não foi possível desfazer o pagamento agora.",
      });
    } finally {
      setIsUpdatingPayment(false);
    }
  }

  const creditLimit = Number(card.credit_limit) || 0;

  const statusMeta =
    selectedInvoice.status === "paid"
      ? {
          label: "Paga",
          className:
            "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container",
        }
      : selectedInvoice.isOverdue
        ? {
            label: "Fechada · Vencida",
            className:
              "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container",
          }
        : selectedInvoice.status === "closed"
          ? {
              label: "Fechada",
              className:
                "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container",
            }
          : {
              label: "Aberta",
              className:
                "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container",
            };

  const showNextInvoiceHighlight =
    selectedInvoice.status === "paid" ||
    (justPaidPeriod !== null &&
      justPaidPeriod.year === selectedPeriod.year &&
      justPaidPeriod.month === selectedPeriod.month);

  return (
    <div className="flex flex-col gap-section">
      {/* Cabecalho contextual */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md min-w-0">
          <Link
            href="/"
            aria-label="Voltar para início"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high shrink-0"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          </Link>
          <div className="flex flex-col min-w-0">
            <h2 className="font-display text-headline-md leading-tight truncate">
              {card.name}
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {card.last_four_digits
                ? `Final •••• ${card.last_four_digits}`
                : "Cartão de crédito"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setIsStudioOpen(true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
          >
            <Pencil className="w-4 h-4" strokeWidth={1.5} />
            <span>Editar cartão</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openQuickAdd({ defaultCardId: card.id, defaultType: "expense" })
            }
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Lançar gasto</span>
          </button>
        </div>
      </div>

      {/* Seletor de Mes (Passados, Fatura Atual e Projecoes Futuras) */}
      <section
        aria-label="Seletor de mês da fatura"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-md shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-sm"
      >
        <div className="flex items-center justify-between gap-gutter-sm px-1">
          <button
            type="button"
            onClick={() => handleStepMonth(-1)}
            aria-label="Mês anterior"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-editorial shrink-0"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
          </button>

          <div className="flex items-center gap-gutter-sm min-w-0">
            <Calendar
              className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
              strokeWidth={1.5}
            />
            <span className="font-display text-title-lg min-[400px]:text-headline-md leading-tight text-center tabular-nums">
              Fatura de{" "}
              {formatMonthYearFull(selectedPeriod.year, selectedPeriod.month)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleStepMonth(1)}
            aria-label="Próximo mês"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-editorial shrink-0"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Trilha horizontal clicavel de meses */}
        <div className="flex gap-gutter-xs overflow-x-auto no-scrollbar pb-0.5">
          {selectableMonths.map((period) => {
            const key = periodKey(period.year, period.month);
            const isSelected =
              period.year === selectedPeriod.year &&
              period.month === selectedPeriod.month;
            const isCurrentCalendarMonth =
              period.year === today.year && period.month === today.month;
            const preview = monthPreviewMap.get(key);

            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActionFeedback(null);
                  setJustPaidPeriod(null);
                  setSelectedPeriod(period);
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-label-sm tabular-nums transition-editorial ${
                  isSelected
                    ? "bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary"
                    : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                <span>{formatMonthYearShort(period.year, period.month)}</span>
                {preview?.status === "paid" ? (
                  <span
                    aria-label="Fatura paga"
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSelected
                        ? "bg-light-on-primary dark:bg-dark-on-primary"
                        : "bg-light-primary dark:bg-dark-primary"
                    }`}
                  />
                ) : preview && preview.totalCents > 0 ? (
                  <span
                    aria-label="Possui lançamentos"
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSelected
                        ? "bg-light-on-primary/80 dark:bg-dark-on-primary/80"
                        : isCurrentCalendarMonth
                          ? "bg-golden-sand"
                          : "bg-light-outline/60 dark:bg-dark-outline/60"
                    }`}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Grade 2 colunas: Cartao + Motor da Fatura | Lancamentos da Fatura */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
        <div className="lg:col-span-5 flex flex-col gap-gutter-xl min-w-0">
          <PhysicalCard
            name={card.name}
            holderName={card.holder_name}
            lastFourDigits={card.last_four_digits}
            bankStyle={card.bank_style}
            customColor={card.custom_color}
            customGradient={card.custom_gradient}
            closingDay={card.closing_day}
            dueDay={card.due_day}
            bestDayBadge={bestDayInfo.badgeLabel}
          />

          {/* Cartao de Resumo da Fatura Selecionada */}
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Valor da fatura
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${statusMeta.className}`}
              >
                {selectedInvoice.status === "paid" ? (
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                ) : (
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                )}
                <span>{statusMeta.label}</span>
              </span>
            </div>

            <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              <SensitiveValue>
                {formatCurrency(selectedInvoice.totalAmount)}
              </SensitiveValue>
            </p>

            {/* Composicao da fatura selecionada */}
            <div className="flex flex-col gap-gutter-sm min-[400px]:grid min-[400px]:grid-cols-3 rounded-md p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center justify-between gap-gutter-sm min-[400px]:flex-col min-[400px]:items-start min-[400px]:justify-start min-[400px]:gap-0.5 min-w-0">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Avulsas
                </span>
                <span className="font-title text-body-md tabular-nums whitespace-nowrap min-[400px]:whitespace-normal">
                  <SensitiveValue>
                    {formatCurrency(
                      selectedInvoice.breakdown.singlePurchasesTotal
                    )}
                  </SensitiveValue>
                </span>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm min-[400px]:flex-col min-[400px]:items-start min-[400px]:justify-start min-[400px]:gap-0.5 min-w-0 pt-gutter-sm border-t min-[400px]:pt-0 min-[400px]:border-t-0 min-[400px]:border-l border-light-outline-variant dark:border-dark-outline-variant min-[400px]:pl-gutter-sm">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Parcelas
                </span>
                <span className="font-title text-body-md tabular-nums whitespace-nowrap min-[400px]:whitespace-normal">
                  <SensitiveValue>
                    {formatCurrency(
                      selectedInvoice.breakdown.installmentsTotal
                    )}
                  </SensitiveValue>
                </span>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm min-[400px]:flex-col min-[400px]:items-start min-[400px]:justify-start min-[400px]:gap-0.5 min-w-0 pt-gutter-sm border-t min-[400px]:pt-0 min-[400px]:border-t-0 min-[400px]:border-l border-light-outline-variant dark:border-dark-outline-variant min-[400px]:pl-gutter-sm">
                <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Recorrentes
                </span>
                <span className="font-title text-body-md tabular-nums whitespace-nowrap min-[400px]:whitespace-normal">
                  <SensitiveValue>
                    {formatCurrency(selectedInvoice.breakdown.recurringTotal)}
                  </SensitiveValue>
                </span>
              </div>
            </div>

            {/* Datas exatas de fechamento e vencimento do mes selecionado */}
            <div className="grid grid-cols-2 gap-gutter-md py-gutter-md border-y border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Data de fechamento
                </span>
                <span className="font-title text-title-md tabular-nums">
                  {formatYMDShortPT(selectedInvoice.closingDate, today.year)}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Data de vencimento
                </span>
                <span className="font-title text-title-md tabular-nums">
                  {formatYMDShortPT(selectedInvoice.dueDate, today.year)}
                </span>
              </div>
            </div>

            {/* Acao principal: Marcar fatura como paga / Desfazer */}
            {actionFeedback && (
              <div
                role="status"
                className={`rounded-md px-gutter-md py-gutter-sm font-body text-body-sm ${
                  actionFeedback.type === "success"
                    ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                }`}
              >
                {actionFeedback.text}
              </div>
            )}

            {selectedInvoice.status !== "paid" ? (
              <button
                type="button"
                disabled={isUpdatingPayment}
                onClick={() => void handleMarkInvoicePaid()}
                className="w-full inline-flex items-center justify-center gap-gutter-sm h-11 px-gutter-lg rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  {isUpdatingPayment
                    ? "Registrando pagamento..."
                    : "Marcar fatura como paga"}
                </span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-light-primary dark:text-dark-primary">
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                  <span>Fatura quitada e parcelas baixadas</span>
                </span>
                <button
                  type="button"
                  disabled={isUpdatingPayment}
                  onClick={() => void handleReopenInvoice()}
                  className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Desfazer</span>
                </button>
              </div>
            )}

            {/* Destaque automatico da PROXIMA FATURA apos pagamento */}
            {showNextInvoiceHighlight && (
              <div className="rounded-lg p-gutter-lg bg-light-primary-container/50 dark:bg-dark-primary-container/40 border border-light-primary/25 dark:border-dark-primary/25 flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-label text-label-sm text-light-primary dark:text-dark-primary uppercase tracking-wider">
                      Próxima fatura atualizada
                    </span>
                    <span className="font-display text-headline-md leading-tight">
                      {formatMonthYearFull(nextPeriod.year, nextPeriod.month)}
                    </span>
                  </div>
                  <span className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                    <SensitiveValue>
                      {formatCurrency(nextInvoice.totalAmount)}
                    </SensitiveValue>
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 pt-gutter-sm border-t border-light-primary/15 dark:border-dark-primary/15">
                  <div className="flex items-center justify-between gap-gutter-sm font-body text-body-sm">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Compras após o fechamento ({nextInvoice.breakdown.singleCount})
                    </span>
                    <span className="font-medium tabular-nums shrink-0 whitespace-nowrap">
                      <SensitiveValue>
                        {formatCurrency(
                          nextInvoice.breakdown.singlePurchasesTotal
                        )}
                      </SensitiveValue>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-gutter-sm font-body text-body-sm">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Parcelas ativas do mês ({nextInvoice.breakdown.installmentsCount})
                    </span>
                    <span className="font-medium tabular-nums shrink-0 whitespace-nowrap">
                      <SensitiveValue>
                        {formatCurrency(
                          nextInvoice.breakdown.installmentsTotal
                        )}
                      </SensitiveValue>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-gutter-sm font-body text-body-sm">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Assinaturas e recorrentes ({nextInvoice.breakdown.recurringCount})
                    </span>
                    <span className="font-medium tabular-nums shrink-0 whitespace-nowrap">
                      <SensitiveValue>
                        {formatCurrency(nextInvoice.breakdown.recurringTotal)}
                      </SensitiveValue>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActionFeedback(null);
                    setJustPaidPeriod(null);
                    setSelectedPeriod(nextPeriod);
                  }}
                  className="inline-flex items-center justify-center gap-gutter-xs h-9 px-gutter-md rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-editorial hover:border-light-primary/50"
                >
                  <span>
                    Abrir fatura de{" "}
                    {formatMonthYearShort(nextPeriod.year, nextPeriod.month)}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}

            {/* Barra de limite real usado vs disponivel */}
            <div className="flex flex-col gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-0.5">
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Limite comprometido (faturas e parcelas em aberto)
                </span>
                <span className="font-body text-body-sm tabular-nums">
                  <SensitiveValue>
                    {formatCurrency(limitStats.usedLimit)}
                  </SensitiveValue>{" "}
                  de{" "}
                  <SensitiveValue>{formatCurrency(creditLimit)}</SensitiveValue>
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={limitStats.usedPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Percentual do limite utilizado"
                className="w-full h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden"
              >
                <div
                  style={{ width: `${limitStats.usedPercent}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    limitStats.usedPercent >= 85
                      ? "bg-burnt-terracotta dark:bg-dark-tertiary"
                      : "bg-light-primary dark:bg-dark-primary"
                  }`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-0.5">
                <span className="font-body text-body-sm text-light-primary dark:text-dark-primary tabular-nums">
                  {limitStats.usedPercent}% usado
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <SensitiveValue>
                    {formatCurrency(limitStats.availableLimit)}
                  </SensitiveValue>{" "}
                  disponíveis
                </span>
              </div>
            </div>

            {/* Indicador inteligente de Melhor Dia de Compra */}
            <div className="rounded-md p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm">
              <Sparkles
                className="w-4 h-4 text-golden-sand shrink-0 mt-0.5"
                strokeWidth={1.5}
              />
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {bestDayInfo.isBestWindow
                    ? bestDayInfo.badgeLabel
                    : `Comprando hoje: ${bestDayInfo.daysToPay} dias até o vencimento`}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {bestDayInfo.isBestWindow
                    ? `Compras hoje entram na fatura de ${formatMonthYearShort(
                        bestDayInfo.targetInvoicePeriod.year,
                        bestDayInfo.targetInvoicePeriod.month
                      )} com vencimento em ${formatYMDShortPT(
                        bestDayInfo.targetDueDate,
                        today.year
                      )}.`
                    : `Próximo melhor dia de compra: ${formatYMDShortPT(
                        bestDayInfo.nextBestDate,
                        today.year
                      )} (dia do fechamento).`}
                </span>
              </div>
            </div>
          </article>
        </div>

        {/* Coluna direita: Itens da Fatura Selecionada */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-md min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-0.5 min-w-0">
              <h3 className="font-display text-headline-md leading-tight">
                Lançamentos da Fatura
              </h3>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {formatMonthYearFull(selectedPeriod.year, selectedPeriod.month)}{" "}
                · {selectedInvoice.items.length}{" "}
                {selectedInvoice.items.length === 1 ? "item" : "itens"}
              </span>
            </div>

            {selectedInvoice.status !== "paid" && (
              <button
                type="button"
                onClick={() => handleStepMonth(1)}
                className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:opacity-80 transition-editorial shrink-0"
              >
                <span>
                  Ver próxima ({formatMonthYearShort(nextPeriod.year, nextPeriod.month)})
                </span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>

          {selectedInvoice.items.length === 0 ? (
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] text-center flex flex-col items-center gap-gutter-md py-10">
              <div className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
                <Receipt className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col gap-1 max-w-sm">
                <span className="font-title text-title-md">
                  Nenhum lançamento nesta fatura
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Compras feitas antes do dia{" "}
                  {String(card.closing_day).padStart(2, "0")} entram na fatura
                  do mesmo mês; a partir do dia{" "}
                  {String(card.closing_day).padStart(2, "0")} entram
                  automaticamente no mês seguinte.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  openQuickAdd({
                    defaultCardId: card.id,
                    defaultType: "expense",
                  })
                }
                className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Registrar compra</span>
              </button>
            </article>
          ) : (
            <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
              {selectedInvoice.items.map((item) => {
                const tx = item.transaction;
                const category = tx.category_id
                  ? categoryMap.get(tx.category_id)
                  : null;
                const Icon = getCategoryIcon(category?.icon);

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openEditTransaction(tx)}
                      className="w-full py-gutter-md flex items-center justify-between gap-gutter-sm min-[400px]:gap-gutter-md text-left transition-editorial hover:opacity-80"
                    >
                      <div className="flex items-center gap-gutter-sm min-[400px]:gap-gutter-md min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          style={
                            category?.color
                              ? {
                                  backgroundColor: `${category.color}1F`,
                                  color: category.color,
                                }
                              : undefined
                          }
                        >
                          <Icon className="w-4 h-4" strokeWidth={1.5} />
                        </div>

                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                              {tx.description}
                            </span>
                            {item.kind === "installment" &&
                              item.installmentLabel && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] leading-none tabular-nums">
                                  <Layers className="w-2.5 h-2.5" strokeWidth={1.5} />
                                  <span>{item.installmentLabel}</span>
                                </span>
                              )}
                            {item.kind === "recurring" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] leading-none">
                                <Repeat className="w-2.5 h-2.5" strokeWidth={1.5} />
                                <span>Recorrente</span>
                              </span>
                            )}
                            {item.isPaid && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-light-primary-container/70 dark:bg-dark-primary-container/70 text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] leading-none">
                                <Check className="w-2.5 h-2.5" strokeWidth={1.5} />
                                <span>Paga</span>
                              </span>
                            )}
                          </div>
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                            {category?.name || "Sem categoria"} ·{" "}
                            {item.kind === "recurring"
                              ? `Cobrança mensal (dia ${String(
                                  tx.recurrence_day ??
                                    Number(tx.purchase_date.split("-")[2])
                                ).padStart(2, "0")})`
                              : `Compra em ${formatTransactionDate(
                                  tx.purchase_date
                                )}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap">
                          <SensitiveValue>
                            {formatCurrency(item.amount)}
                          </SensitiveValue>
                        </span>
                        {item.kind === "installment" && (
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                            Total:{" "}
                            <SensitiveValue>
                              {formatCurrency(Number(tx.total_amount))}
                            </SensitiveValue>
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <CardStudioModal
        isOpen={isStudioOpen}
        onClose={() => setIsStudioOpen(false)}
        editingCard={card}
        onSaved={(updated) => setCard(updated)}
        onDeleted={() => router.push("/cartoes")}
      />
    </div>
  );
}
