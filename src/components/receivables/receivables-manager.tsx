"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  HandCoins,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  addMonths,
  fromCents,
  getDaysInMonth,
  getTodayYMD,
  parseISODate,
  toCents,
} from "@/lib/billing-engine";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  formatCurrency,
  formatTransactionDate,
  getInitials,
  getMonthLabel,
  getTodayISODate,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Receivable } from "@/types/database";

interface ReceivablesManagerProps {
  initialReceivables: Receivable[];
}

type StatusFilter = "pending" | "received" | "all";

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function advanceOneMonthISO(isoDate: string): string {
  const parsed = parseISODate(isoDate);
  const next = addMonths(parsed.year, parsed.month, 1);
  const maxDay = getDaysInMonth(next.year, next.month);
  const clampedDay = Math.min(parsed.day, maxDay);
  return `${next.year}-${String(next.month).padStart(2, "0")}-${String(
    clampedDay
  ).padStart(2, "0")}`;
}

function getDueBadge(
  isoDate: string,
  todayISO: string
): { label: string; tone: "overdue" | "today" | "normal" } {
  if (isoDate < todayISO) {
    return {
      label: `Atrasado · ${formatTransactionDate(isoDate)}`,
      tone: "overdue",
    };
  }
  if (isoDate === todayISO) {
    return { label: "Previsto hoje", tone: "today" };
  }
  return {
    label: `Previsto ${formatTransactionDate(isoDate)}`,
    tone: "normal",
  };
}

export function ReceivablesManager({
  initialReceivables,
}: ReceivablesManagerProps) {
  const router = useRouter();
  const { profile, setProfile, accounts, categories } = useAppPreferences();

  const [receivables, setReceivables] =
    useState<Receivable[]>(initialReceivables);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [creditAccountId, setCreditAccountId] = useState<string>("");

  const [isActivatingModule, setIsActivatingModule] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal de criar / editar
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Receivable | null>(null);
  const [personName, setPersonName] = useState("");
  const [description, setDescription] = useState("");
  const [amountCents, setAmountCents] = useState(0);
  const [expectedDate, setExpectedDate] = useState(getTodayISODate());
  const [isRecurring, setIsRecurring] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setReceivables(initialReceivables);
  }, [initialReceivables]);

  const today = useMemo(() => getTodayYMD(), []);
  const todayISO = useMemo(() => getTodayISODate(), []);
  const currentMonthName = getMonthLabel(today.month - 1);

  const canCreditAccount =
    Boolean(profile?.enable_income_balance) && accounts.length > 0;

  // KPIs
  const metrics = useMemo(() => {
    let monthPendingCents = 0;
    let monthPendingCount = 0;
    let totalPendingCents = 0;
    let totalPendingCount = 0;
    let overdueCount = 0;
    let monthReceivedCents = 0;
    let monthReceivedCount = 0;

    for (const item of receivables) {
      const cents = toCents(Number(item.amount));
      const expected = parseISODate(item.expected_date);

      if (item.status === "pending") {
        totalPendingCents += cents;
        totalPendingCount += 1;

        if (item.expected_date < todayISO) {
          overdueCount += 1;
        }
        if (expected.year === today.year && expected.month === today.month) {
          monthPendingCents += cents;
          monthPendingCount += 1;
        }
      } else {
        const refISO = item.received_at
          ? item.received_at.slice(0, 10)
          : item.expected_date;
        const ref = parseISODate(refISO);
        if (ref.year === today.year && ref.month === today.month) {
          monthReceivedCents += cents;
          monthReceivedCount += 1;
        }
      }
    }

    return {
      monthPending: fromCents(monthPendingCents),
      monthPendingCount,
      totalPending: fromCents(totalPendingCents),
      totalPendingCount,
      overdueCount,
      monthReceived: fromCents(monthReceivedCents),
      monthReceivedCount,
      receivedTotalCount: receivables.filter((r) => r.status === "received")
        .length,
    };
  }, [receivables, today, todayISO]);

  // Lista filtrada
  const filteredItems = useMemo(() => {
    const query = normalizeSearch(searchQuery);
    return receivables
      .filter((item) => {
        if (statusFilter !== "all" && item.status !== statusFilter) {
          return false;
        }
        if (!query) return true;
        return (
          normalizeSearch(item.person_name).includes(query) ||
          normalizeSearch(item.description).includes(query)
        );
      })
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === "pending" ? -1 : 1;
        }
        if (a.status === "pending") {
          return a.expected_date.localeCompare(b.expected_date);
        }
        const aTime = a.received_at ?? a.expected_date;
        const bTime = b.received_at ?? b.expected_date;
        return bTime.localeCompare(aTime);
      });
  }, [receivables, statusFilter, searchQuery]);

  function openCreateModal() {
    setEditingItem(null);
    setPersonName("");
    setDescription("");
    setAmountCents(0);
    setExpectedDate(getTodayISODate());
    setIsRecurring(false);
    setErrorMessage(null);
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function openEditModal(item: Receivable) {
    setEditingItem(item);
    setPersonName(item.person_name);
    setDescription(item.description);
    setAmountCents(numberToCents(Number(item.amount)));
    setExpectedDate(item.expected_date);
    setIsRecurring(item.is_recurring);
    setErrorMessage(null);
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingItem(null);
    setErrorMessage(null);
    setConfirmDelete(false);
  }

  async function handleEnableModule() {
    if (!profile?.id) return;
    setIsActivatingModule(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ enable_receivables: true })
        .eq("id", profile.id);
      if (error) throw error;
      setProfile((prev) =>
        prev ? { ...prev, enable_receivables: true } : prev
      );
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível ativar o módulo agora.",
      });
    } finally {
      setIsActivatingModule(false);
    }
  }

  async function handleMarkReceived(item: Receivable) {
    if (processingId) return;
    setProcessingId(item.id);
    setFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada.");

      const nowISO = new Date().toISOString();

      const { data: updatedData, error: updateError } = await supabase
        .from("receivables")
        .update({
          status: "received",
          received_at: nowISO,
        })
        .eq("id", item.id)
        .eq("user_id", user.id)
        .select("*")
        .single();

      if (updateError) throw updateError;
      const updated = updatedData as Receivable;

      let nextRecurringRow: Receivable | null = null;
      if (item.is_recurring) {
        const nextDate = advanceOneMonthISO(item.expected_date);
        const { data: insertedNext, error: nextError } = await supabase
          .from("receivables")
          .insert({
            user_id: user.id,
            person_name: item.person_name,
            description: item.description,
            amount: Number(item.amount),
            expected_date: nextDate,
            is_recurring: true,
            status: "pending",
          })
          .select("*")
          .single();

        if (!nextError && insertedNext) {
          nextRecurringRow = insertedNext as Receivable;
        }
      }

      // Integracao opcional com o Modulo 1: soma o valor recebido na conta escolhida
      let creditedAccountName: string | null = null;
      if (canCreditAccount && creditAccountId) {
        const chosenAccount = accounts.find((a) => a.id === creditAccountId);
        if (chosenAccount) {
          const incomeCategories = categories.filter(
            (c) => c.type === "income"
          );
          const extraCat =
            incomeCategories.find((c) =>
              normalizeSearch(c.name).includes("extra")
            ) ?? incomeCategories[0];

          const { error: txError } = await supabase.from("transactions").insert({
            user_id: user.id,
            description: `${item.description} (${item.person_name})`,
            total_amount: Number(item.amount),
            purchase_date: todayISO,
            type: "income",
            payment_method: "pix",
            card_id: null,
            account_id: chosenAccount.id,
            category_id: extraCat?.id ?? null,
            is_installment: false,
            total_installments: 1,
            is_recurring: false,
            recurrence_day: null,
            notes: `Recebido de ${item.person_name}`,
          });

          if (!txError) {
            creditedAccountName = chosenAccount.name;
          }
        }
      }

      setReceivables((prev) => {
        const mapped = prev.map((r) => (r.id === updated.id ? updated : r));
        return nextRecurringRow ? [nextRecurringRow, ...mapped] : mapped;
      });

      const parts: string[] = [
        `${formatCurrency(Number(item.amount))} de ${item.person_name} marcado como recebido.`,
      ];
      if (creditedAccountName) {
        parts.push(`Somado em "${creditedAccountName}".`);
      }
      if (nextRecurringRow) {
        parts.push(
          `Próxima cobrança recorrente agendada para ${formatTransactionDate(
            nextRecurringRow.expected_date
          )}.`
        );
      }

      setFeedback({ type: "success", text: parts.join(" ") });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível marcar este valor como recebido agora.",
      });
    } finally {
      setProcessingId(null);
    }
  }

  async function handleUndoReceived(item: Receivable) {
    if (processingId) return;
    setProcessingId(item.id);
    setFeedback(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("receivables")
        .update({ status: "pending", received_at: null })
        .eq("id", item.id)
        .select("*")
        .single();

      if (error) throw error;
      const reverted = data as Receivable;
      setReceivables((prev) =>
        prev.map((r) => (r.id === reverted.id ? reverted : r))
      );
      setFeedback({
        type: "success",
        text: `"${item.description}" voltou para pendentes.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível desfazer agora.",
      });
    } finally {
      setProcessingId(null);
    }
  }

  async function handleSaveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedPerson = personName.trim();
    const trimmedDesc = description.trim();

    if (!trimmedPerson) {
      setErrorMessage("Informe o nome de quem deve a você (ex: Lucas).");
      return;
    }
    if (!trimmedDesc) {
      setErrorMessage("Informe uma descrição (ex: Divisão da pizza).");
      return;
    }
    if (amountCents <= 0) {
      setErrorMessage("Informe um valor maior que R$ 0,00.");
      return;
    }

    setIsSaving(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada.");

      const payload = {
        user_id: user.id,
        person_name: trimmedPerson,
        description: trimmedDesc,
        amount: centsToNumber(amountCents),
        expected_date: expectedDate,
        is_recurring: isRecurring,
      };

      if (editingItem) {
        const { data, error } = await supabase
          .from("receivables")
          .update(payload)
          .eq("id", editingItem.id)
          .eq("user_id", user.id)
          .select("*")
          .single();

        if (error) throw error;
        const saved = data as Receivable;
        setReceivables((prev) =>
          prev.map((r) => (r.id === saved.id ? saved : r))
        );
        setFeedback({ type: "success", text: "Registro atualizado." });
      } else {
        const { data, error } = await supabase
          .from("receivables")
          .insert({ ...payload, status: "pending" })
          .select("*")
          .single();

        if (error) throw error;
        const saved = data as Receivable;
        setReceivables((prev) => [saved, ...prev]);
        setFeedback({
          type: "success",
          text: `Valor de ${saved.person_name} adicionado aos pendentes.`,
        });
      }

      closeModal();
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar este registro agora."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteItem() {
    if (!editingItem) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("receivables")
        .delete()
        .eq("id", editingItem.id);

      if (error) throw error;

      setReceivables((prev) => prev.filter((r) => r.id !== editingItem.id));
      setFeedback({ type: "success", text: "Registro removido." });
      closeModal();
      router.refresh();
    } catch {
      setErrorMessage("Não foi possível excluir agora.");
    } finally {
      setIsDeleting(false);
    }
  }

  // Caso o modulo esteja desligado nas preferencias
  if (profile && !profile.enable_receivables) {
    return (
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col items-center text-center gap-gutter-md py-12 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
          <HandCoins className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-headline-md">
            Dinheiro a Receber está desligado
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Ative este módulo opcional para registrar valores que amigos ou
            familiares devem a você, como divisões de contas e assinaturas
            compartilhadas.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-2">
          <button
            type="button"
            disabled={isActivatingModule}
            onClick={() => void handleEnableModule()}
            className="inline-flex items-center gap-gutter-xs px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
          >
            <Check className="w-4 h-4" strokeWidth={1.5} />
            <span>
              {isActivatingModule ? "Ativando..." : "Ativar módulo agora"}
            </span>
          </button>
          <Link
            href="/ajustes"
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-editorial hover:opacity-90"
          >
            <SlidersHorizontal className="w-4 h-4" strokeWidth={1.5} />
            <span>Ir para Ajustes</span>
          </Link>
        </div>
      </article>
    );
  }

  return (
    <div className="flex flex-col gap-section">
      {/* Cabecalho */}
      <section className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-headline-md md:text-[32px] leading-tight text-light-on-surface dark:text-dark-on-surface">
            Dinheiro a Receber
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Divisões de contas, empréstimos rápidos e assinaturas compartilhadas.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-gutter-xs px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          <span>Novo valor a receber</span>
        </button>
      </section>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg px-gutter-lg py-gutter-md font-body text-body-sm border ${
            feedback.type === "success"
              ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/20 dark:border-dark-primary/25 text-light-on-primary-container dark:text-dark-on-primary-container"
              : "bg-light-tertiary-container dark:bg-dark-tertiary-container border-light-tertiary/20 dark:border-dark-tertiary/25 text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* KPIs no Topo */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              A receber em {currentMonthName}
            </span>
            <Calendar
              className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
              strokeWidth={1.5}
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-[24px] leading-tight text-light-primary dark:text-dark-primary">
              <SensitiveValue>
                {formatCurrency(metrics.monthPending)}
              </SensitiveValue>
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {metrics.monthPendingCount}{" "}
              {metrics.monthPendingCount === 1
                ? "cobrança prevista no mês"
                : "cobranças previstas no mês"}
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total pendente geral
            </span>
            <Clock
              className="w-4 h-4 text-golden-sand shrink-0"
              strokeWidth={1.5}
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-[24px] leading-tight text-light-on-surface dark:text-dark-on-surface">
              <SensitiveValue>
                {formatCurrency(metrics.totalPending)}
              </SensitiveValue>
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {metrics.totalPendingCount}{" "}
              {metrics.totalPendingCount === 1 ? "pendente" : "pendentes"}
              {metrics.overdueCount > 0
                ? ` · ${metrics.overdueCount} em atraso`
                : ""}
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Já recebido em {currentMonthName}
            </span>
            <CheckCircle2
              className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
              strokeWidth={1.5}
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-[24px] leading-tight text-light-on-surface dark:text-dark-on-surface">
              <SensitiveValue>
                {formatCurrency(metrics.monthReceived)}
              </SensitiveValue>
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {metrics.monthReceivedCount}{" "}
              {metrics.monthReceivedCount === 1
                ? "recebimento confirmado"
                : "recebimentos confirmados"}
            </span>
          </div>
        </article>
      </section>

      {/* Integracao opcional com Modulo 1: Somar valor recebido em uma conta */}
      {canCreditAccount && statusFilter !== "received" && (
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg py-gutter-md shadow-[var(--shadow-editorial)] flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-8 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                Somar automaticamente em uma conta ao marcar como recebido
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Opcional · registra a entrada na conta escolhida com 1 clique
              </span>
            </div>
          </div>

          <select
            aria-label="Conta opcional para somar valor recebido"
            value={creditAccountId}
            onChange={(e) => setCreditAccountId(e.target.value)}
            className="h-9 px-3 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary shrink-0"
          >
            <option value="">Não somar em conta (apenas marcar)</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                Somar em: {acc.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Filtros + Busca */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div className="inline-flex self-start items-center p-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
          {(
            [
              {
                id: "pending",
                label: `Pendentes (${metrics.totalPendingCount})`,
              },
              {
                id: "received",
                label: `Recebidos (${metrics.receivedTotalCount})`,
              },
              { id: "all", label: `Todos (${receivables.length})` },
            ] as Array<{ id: StatusFilter; label: string }>
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-gutter-md h-8 rounded-full font-label text-label-sm tabular-nums transition-editorial ${
                  active
                    ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar pessoa ou descrição..."
            className="w-full h-10 pl-10 pr-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
          />
        </div>
      </section>

      {/* Lista de Valores a Receber */}
      {filteredItems.length === 0 ? (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col items-center text-center gap-gutter-md py-12">
          <div className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
            <HandCoins className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="flex flex-col gap-1 max-w-sm">
            <span className="font-title text-title-md">
              {statusFilter === "pending"
                ? "Nenhum valor pendente por aqui"
                : statusFilter === "received"
                  ? "Nenhum recebimento registrado ainda"
                  : "Nenhum registro encontrado"}
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {searchQuery
                ? "Tente buscar por outro nome ou limpe o filtro."
                : 'Anote rachas de jantar, viagens ou assinaturas como "Spotify Família - Ana - R$ 10,00/mês".'}
            </p>
          </div>
          {!searchQuery && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-gutter-xs px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Registrar valor a receber</span>
            </button>
          )}
        </article>
      ) : (
        <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
          {filteredItems.map((item) => {
            const isReceived = item.status === "received";
            const dueBadge = getDueBadge(item.expected_date, todayISO);
            const busy = processingId === item.id;

            return (
              <li
                key={item.id}
                className="py-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
              >
                <div className="flex items-start sm:items-center gap-gutter-md min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-label text-label-sm ${
                      isReceived
                        ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                    }`}
                  >
                    {getInitials(item.person_name)}
                  </div>

                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-body text-body-md font-semibold truncate ${
                          isReceived
                            ? "line-through text-light-on-surface-variant dark:text-dark-on-surface-variant"
                            : "text-light-on-surface dark:text-dark-on-surface"
                        }`}
                      >
                        {item.description}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        · {item.person_name}
                      </span>
                      {item.is_recurring && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] leading-none">
                          <Repeat className="w-2.5 h-2.5" strokeWidth={1.5} />
                          <span>Mensal</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isReceived ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] leading-none tabular-nums">
                          <Check className="w-3 h-3" strokeWidth={1.8} />
                          <span>
                            Recebido{" "}
                            {item.received_at
                              ? formatTransactionDate(
                                  item.received_at.slice(0, 10)
                                )
                              : ""}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] leading-none tabular-nums ${
                            dueBadge.tone === "overdue"
                              ? "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                              : dueBadge.tone === "today"
                                ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                                : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          }`}
                        >
                          {dueBadge.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Valor + Acao 1-clique + Editar */}
                <div className="flex items-center justify-between sm:justify-end gap-gutter-md shrink-0 pl-13 sm:pl-0">
                  <span
                    className={`font-title text-title-md ${
                      isReceived
                        ? "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        : "text-light-primary dark:text-dark-primary"
                    }`}
                  >
                    <SensitiveValue>
                      {formatCurrency(Number(item.amount))}
                    </SensitiveValue>
                  </span>

                  <div className="flex items-center gap-gutter-xs">
                    {!isReceived ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleMarkReceived(item)}
                        className="inline-flex items-center gap-1 px-3 h-9 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm transition-editorial hover:opacity-95 disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={1.8} />
                        <span>{busy ? "Salvando..." : "Recebido"}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUndoReceived(item)}
                        className="inline-flex items-center gap-1 px-3 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-sm transition-editorial disabled:opacity-60"
                      >
                        <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Desfazer</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      aria-label={`Editar ${item.description}`}
                      className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface flex items-center justify-center transition-editorial"
                    >
                      <Pencil className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal Criar / Editar Valor a Receber */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receivable-modal-title"
          className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
          onClick={closeModal}
        >
          <div
            className="w-full sm:max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] max-h-[92dvh] overflow-hidden flex flex-col sheet-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2
                id="receivable-modal-title"
                className="font-display text-headline-md leading-tight"
              >
                {editingItem ? "Editar Cobrança" : "Novo Valor a Receber"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Fechar janela"
                className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant transition-editorial"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form
              onSubmit={handleSaveItem}
              className="px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg"
            >
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-md px-gutter-md py-gutter-sm bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-body text-body-sm"
                >
                  {errorMessage}
                </div>
              )}

              <div className="rounded-md px-gutter-lg py-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center gap-1">
                <label
                  htmlFor="rec-amount"
                  className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Valor a receber
                </label>
                <input
                  id="rec-amount"
                  type="text"
                  inputMode="numeric"
                  autoFocus={!editingItem}
                  value={centsToFormattedBRL(amountCents)}
                  onChange={(e) => setAmountCents(digitsToCents(e.target.value))}
                  className="w-full text-center bg-transparent font-headline text-headline-lg-mobile text-light-primary dark:text-dark-primary tabular-nums focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="rec-person"
                  className="font-label text-label-lg"
                >
                  Quem deve a você? *
                </label>
                <input
                  id="rec-person"
                  type="text"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Ex: Lucas, Ana, Pedro"
                  className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="rec-desc" className="font-label text-label-lg">
                  Descrição *
                </label>
                <input
                  id="rec-desc"
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Divisão da pizza ou Spotify Família"
                  className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="rec-date" className="font-label text-label-lg">
                  Data prevista de recebimento *
                </label>
                <input
                  id="rec-date"
                  type="date"
                  required
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                />
              </div>

              {/* Recorrente mensal */}
              <div className="rounded-md p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <Repeat
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    strokeWidth={1.5}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md">
                      Recorrente todo mês?
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Cria automaticamente o mês seguinte ao marcar como recebido
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isRecurring}
                  onClick={() => setIsRecurring((prev) => !prev)}
                  className={`relative w-11 h-6 rounded-full transition-editorial shrink-0 ${
                    isRecurring
                      ? "bg-light-primary dark:bg-dark-primary"
                      : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                      isRecurring ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                {editingItem ? (
                  <button
                    type="button"
                    disabled={isDeleting || isSaving}
                    onClick={() => void handleDeleteItem()}
                    className={`inline-flex items-center justify-center gap-gutter-xs px-gutter-lg h-10 rounded-full font-label text-label-lg transition-editorial ${
                      confirmDelete
                        ? "bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary"
                        : "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container hover:opacity-90"
                    }`}
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    <span>
                      {isDeleting
                        ? "Excluindo..."
                        : confirmDelete
                          ? "Confirmar exclusão"
                          : "Excluir"}
                    </span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 sm:flex-none px-gutter-lg h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-editorial hover:opacity-90"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || isDeleting}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-gutter-xs px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                    <span>{isSaving ? "Salvando..." : "Salvar"}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
