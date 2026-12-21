"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Banknote,
  Calendar,
  Check,
  CreditCard,
  Landmark,
  Layers,
  QrCode,
  Repeat,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import {
  buildBillingInstallmentSchedule,
  formatMonthYearFull,
  formatMonthYearShort,
  getInvoicePeriodForPurchase,
} from "@/lib/billing-engine";
import { getCategoryIcon } from "@/lib/category-icons";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  formatCurrency,
  getOffsetISODate,
  getTodayISODate,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { PaymentMethod } from "@/types/database";

const INSTALLMENT_QUICK_OPTIONS = [2, 3, 4, 6, 10, 12];
const ALL_INSTALLMENT_COUNTS = Array.from({ length: 23 }, (_, i) => i + 2); // 2..24
const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

const EXPENSE_PAYMENT_METHODS: {
  id: PaymentMethod;
  label: string;
  icon: typeof CreditCard;
}[] = [
  { id: "credit_card", label: "Cartão", icon: CreditCard },
  { id: "pix", label: "Pix", icon: QrCode },
  { id: "debit", label: "Débito", icon: Landmark },
  { id: "cash", label: "Dinheiro", icon: Banknote },
];

const INCOME_PAYMENT_METHODS: {
  id: PaymentMethod;
  label: string;
  icon: typeof CreditCard;
}[] = [
  { id: "pix", label: "Pix", icon: QrCode },
  { id: "transfer", label: "Transferência", icon: ArrowLeftRight },
  { id: "debit", label: "Conta", icon: Landmark },
  { id: "cash", label: "Dinheiro", icon: Banknote },
];

function extractDayFromISO(isoDate: string): number {
  const parts = isoDate.split("-");
  const day = Number(parts[2]);
  if (day >= 1 && day <= 31) return day;
  return new Date().getDate();
}

export function QuickAddModal() {
  const router = useRouter();
  const {
    profile,
    cards,
    categories,
    accounts,
    isQuickAddOpen,
    editingTransaction,
    quickAddDefaults,
    closeQuickAdd,
  } = useAppPreferences();

  const [type, setType] = useState<"expense" | "income">("expense");
  const [amountCents, setAmountCents] = useState(0);
  const [description, setDescription] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(getTodayISODate());
  const [categoryId, setCategoryId] = useState<string>("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("credit_card");
  const [cardId, setCardId] = useState<string>("");
  const [accountId, setAccountId] = useState<string>("");
  const [isInstallment, setIsInstallment] = useState(false);
  const [totalInstallments, setTotalInstallments] = useState(2);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceDay, setRecurrenceDay] = useState(new Date().getDate());

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const showIncomeToggle =
    Boolean(profile?.enable_income_balance) ||
    editingTransaction?.type === "income";

  const availableCategories = useMemo(
    () =>
      categories
        .filter((cat) => cat.type === type)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [categories, type]
  );

  // Inicializa o formulario ao abrir o modal
  useEffect(() => {
    if (!isQuickAddOpen) return;

    setErrorMessage(null);
    setConfirmDelete(false);

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountCents(numberToCents(Number(editingTransaction.total_amount)));
      setDescription(editingTransaction.description);
      setPurchaseDate(editingTransaction.purchase_date);
      setCategoryId(editingTransaction.category_id ?? "");
      setPaymentMethod(editingTransaction.payment_method);
      setCardId(editingTransaction.card_id ?? cards[0]?.id ?? "");
      setAccountId(editingTransaction.account_id ?? "");
      setIsInstallment(
        editingTransaction.is_installment &&
          editingTransaction.total_installments > 1
      );
      setTotalInstallments(
        Math.max(2, editingTransaction.total_installments || 2)
      );
      setIsRecurring(editingTransaction.is_recurring);
      setRecurrenceDay(
        editingTransaction.recurrence_day ??
          extractDayFromISO(editingTransaction.purchase_date)
      );
      return;
    }

    const nextType =
      quickAddDefaults?.defaultType === "income" &&
      profile?.enable_income_balance
        ? "income"
        : "expense";
    const today = getTodayISODate();
    const defaultCategories = categories.filter((c) => c.type === nextType);

    setType(nextType);
    setAmountCents(0);
    setDescription("");
    setPurchaseDate(today);
    setCategoryId(defaultCategories[0]?.id ?? "");

    if (nextType === "income") {
      setPaymentMethod("pix");
      setCardId("");
      setAccountId(
        quickAddDefaults?.defaultAccountId ?? accounts[0]?.id ?? ""
      );
    } else if (quickAddDefaults?.defaultCardId) {
      setPaymentMethod("credit_card");
      setCardId(quickAddDefaults.defaultCardId);
      setAccountId("");
    } else if (cards.length > 0) {
      setPaymentMethod("credit_card");
      setCardId(cards[0].id);
      setAccountId("");
    } else {
      setPaymentMethod("pix");
      setCardId("");
      setAccountId(quickAddDefaults?.defaultAccountId ?? "");
    }

    setIsInstallment(false);
    setTotalInstallments(2);
    setIsRecurring(false);
    setRecurrenceDay(extractDayFromISO(today));
  }, [
    isQuickAddOpen,
    editingTransaction,
    quickAddDefaults,
    cards,
    categories,
    accounts,
    profile?.enable_income_balance,
  ]);

  // Ajusta categoria/metodo ao trocar entre Despesa e Receita
  function handleTypeSwitch(nextType: "expense" | "income") {
    if (nextType === type) return;
    setType(nextType);

    const matchingCategories = categories.filter((c) => c.type === nextType);
    setCategoryId(matchingCategories[0]?.id ?? "");

    if (nextType === "income") {
      if (paymentMethod === "credit_card") {
        setPaymentMethod("pix");
      }
      if (!accountId && accounts.length > 0) {
        setAccountId(accounts[0].id);
      }
      setIsInstallment(false);
    } else if (cards.length > 0 && !cardId) {
      setCardId(cards[0].id);
    }
  }

  function handleDateChange(nextDate: string) {
    setPurchaseDate(nextDate);
    if (!isRecurring) {
      setRecurrenceDay(extractDayFromISO(nextDate));
    }
  }

  function handleToggleInstallment() {
    setIsInstallment((prev) => {
      const next = !prev;
      if (next) {
        setIsRecurring(false);
      }
      return next;
    });
  }

  function handleToggleRecurring() {
    setIsRecurring((prev) => {
      const next = !prev;
      if (next) {
        setIsInstallment(false);
        setRecurrenceDay(extractDayFromISO(purchaseDate));
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedDesc = description.trim();
    if (amountCents <= 0) {
      setErrorMessage("Informe um valor maior que R$ 0,00.");
      return;
    }

    if (!trimmedDesc) {
      setErrorMessage("Informe uma descrição para o lançamento.");
      return;
    }

    if (type === "expense" && paymentMethod === "credit_card" && !cardId) {
      setErrorMessage(
        "Selecione um cartão de crédito ou escolha outra forma de pagamento."
      );
      return;
    }

    setIsSaving(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error("Sessão expirada. Entre novamente.");
      }

      const effectiveInstallment = type === "expense" && isInstallment;
      const effectiveInstallmentCount = effectiveInstallment
        ? Math.max(2, Math.min(24, totalInstallments))
        : 1;
      const effectiveRecurring = !effectiveInstallment && isRecurring;
      const effectiveCardId =
        type === "expense" && paymentMethod === "credit_card" ? cardId : null;
      const effectiveAccountId =
        profile?.enable_income_balance &&
        (type === "income" || paymentMethod !== "credit_card") &&
        accountId
          ? accountId
          : null;

      const payload = {
        user_id: user.id,
        description: trimmedDesc,
        total_amount: centsToNumber(amountCents),
        purchase_date: purchaseDate,
        type,
        payment_method: paymentMethod,
        card_id: effectiveCardId,
        account_id: effectiveAccountId,
        category_id: categoryId || null,
        is_installment: effectiveInstallment,
        total_installments: effectiveInstallmentCount,
        is_recurring: effectiveRecurring,
        recurrence_day: effectiveRecurring ? recurrenceDay : null,
      };

      const selectedCard = effectiveCardId
        ? cards.find((c) => c.id === effectiveCardId) ?? null
        : null;

      let savedTransactionId: string;
      let existingPaidNumbers = new Map<
        number,
        { payment_status: "pending" | "paid" | "overdue"; invoice_id: string | null }
      >();

      if (editingTransaction) {
        // Preserva o status de parcelas ja pagas ao editar descricao, categoria ou detalhes
        if (editingTransaction.is_installment && effectiveInstallment) {
          const { data: existingInsts } = await supabase
            .from("installments")
            .select("installment_number, payment_status, invoice_id")
            .eq("transaction_id", editingTransaction.id)
            .eq("user_id", user.id);

          if (existingInsts) {
            existingPaidNumbers = new Map(
              (
                existingInsts as Array<{
                  installment_number: number;
                  payment_status: "pending" | "paid" | "overdue";
                  invoice_id: string | null;
                }>
              ).map((item) => [
                item.installment_number,
                {
                  payment_status: item.payment_status,
                  invoice_id: item.invoice_id,
                },
              ])
            );
          }
        }

        const { data, error } = await supabase
          .from("transactions")
          .update(payload)
          .eq("id", editingTransaction.id)
          .eq("user_id", user.id)
          .select("id")
          .single();

        if (error) throw error;
        savedTransactionId = (data as { id: string }).id;

        // Recria parcelas respeitando a regra de fechamento atual
        await supabase
          .from("installments")
          .delete()
          .eq("transaction_id", savedTransactionId)
          .eq("user_id", user.id);
      } else {
        const { data, error } = await supabase
          .from("transactions")
          .insert(payload)
          .select("id")
          .single();

        if (error) throw error;
        savedTransactionId = (data as { id: string }).id;
      }

      if (effectiveInstallment) {
        const schedule = buildBillingInstallmentSchedule({
          totalCents: amountCents,
          totalInstallments: effectiveInstallmentCount,
          purchaseDateISO: purchaseDate,
          closingDay: selectedCard?.closing_day ?? null,
        });

        const sameScheduleContext =
          Boolean(editingTransaction) &&
          editingTransaction?.card_id === effectiveCardId &&
          editingTransaction?.purchase_date === purchaseDate &&
          editingTransaction?.total_installments === effectiveInstallmentCount;

        const installmentRows = schedule.map((row) => {
          const preserved = sameScheduleContext
            ? existingPaidNumbers.get(row.installment_number)
            : undefined;
          return {
            user_id: user.id,
            transaction_id: savedTransactionId,
            installment_number: row.installment_number,
            total_installments: row.total_installments,
            amount: row.amount,
            reference_month: row.reference_month,
            reference_year: row.reference_year,
            payment_status: preserved?.payment_status ?? ("pending" as const),
            invoice_id: preserved?.invoice_id ?? null,
          };
        });

        const { error: instError } = await supabase
          .from("installments")
          .insert(installmentRows);

        if (instError) throw instError;
      }

      router.refresh();
      closeQuickAdd();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o lançamento agora. Tente novamente."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingTransaction) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", editingTransaction.id);

      if (error) throw error;

      router.refresh();
      closeQuickAdd();
    } catch {
      setErrorMessage(
        "Não foi possível excluir o lançamento agora. Tente novamente."
      );
    } finally {
      setIsDeleting(false);
    }
  }

  if (!isQuickAddOpen) return null;

  const paymentOptions =
    type === "income" ? INCOME_PAYMENT_METHODS : EXPENSE_PAYMENT_METHODS;
  const perInstallmentAmount =
    amountCents > 0 && totalInstallments > 1
      ? centsToNumber(amountCents) / totalInstallments
      : 0;
  const todayISO = getTodayISODate();
  const yesterdayISO = getOffsetISODate(-1);

  const selectedCardObj =
    type === "expense" && paymentMethod === "credit_card" && cardId
      ? cards.find((c) => c.id === cardId) ?? null
      : null;

  const targetInvoicePreview = selectedCardObj
    ? getInvoicePeriodForPurchase(purchaseDate, selectedCardObj.closing_day)
    : null;

  const installmentPreviewRange =
    type === "expense" && isInstallment && totalInstallments > 1
      ? buildBillingInstallmentSchedule({
          totalCents: Math.max(amountCents, totalInstallments * 100),
          totalInstallments,
          purchaseDateISO: purchaseDate,
          closingDay: selectedCardObj?.closing_day ?? null,
        })
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-modal-title"
      className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
      onClick={closeQuickAdd}
    >
      <div
        className="w-full sm:max-w-lg bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] max-h-[92dvh] flex flex-col overflow-hidden sheet-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecalho */}
        <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant shrink-0">
          <div className="flex flex-col gap-0.5">
            <h2
              id="quick-add-modal-title"
              className="font-display text-headline-md leading-tight"
            >
              {editingTransaction
                ? "Editar Lançamento"
                : type === "income"
                  ? "Nova Receita"
                  : "Novo Lançamento"}
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Registro rápido sincronizado com sua conta
            </span>
          </div>

          <button
            type="button"
            onClick={closeQuickAdd}
            aria-label="Fechar janela de lançamento"
            className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg"
        >
          {/* Seletor Despesa / Receita (apenas quando modulo de receitas esta ativo) */}
          {showIncomeToggle && (
            <div className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => handleTypeSwitch("expense")}
                className={`py-2 rounded-full font-label text-label-lg transition-editorial ${
                  type === "expense"
                    ? "bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-xs"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                Despesa
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch("income")}
                className={`py-2 rounded-full font-label text-label-lg transition-editorial ${
                  type === "income"
                    ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container shadow-xs"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                Receita
              </button>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-md px-gutter-lg py-gutter-md bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-body text-body-sm"
            >
              {errorMessage}
            </div>
          )}

          {/* Valor com mascara automatica estilo app bancario */}
          <div className="rounded-md px-gutter-lg py-gutter-lg bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center gap-gutter-xs">
            <label
              htmlFor="tx-amount"
              className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              {type === "income" ? "Valor recebido" : "Valor do gasto"}
            </label>
            <input
              id="tx-amount"
              type="text"
              inputMode="numeric"
              autoFocus={!editingTransaction}
              value={centsToFormattedBRL(amountCents)}
              onChange={(e) => setAmountCents(digitsToCents(e.target.value))}
              aria-label="Valor em reais"
              className={`w-full text-center bg-transparent font-headline text-headline-lg-mobile md:text-headline-lg tabular-nums focus:outline-none ${
                type === "income"
                  ? "text-light-primary dark:text-dark-primary"
                  : "text-light-on-surface dark:text-dark-on-surface"
              }`}
            />
          </div>

          {/* Descricao + Data */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
            <div className="sm:col-span-7 flex flex-col gap-gutter-xs">
              <label
                htmlFor="tx-description"
                className="font-label text-label-lg"
              >
                Descrição *
              </label>
              <input
                id="tx-description"
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  type === "income"
                    ? "Ex: Salário ou freela"
                    : "Ex: Padaria Artesanal"
                }
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              />
            </div>

            <div className="sm:col-span-5 flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <label htmlFor="tx-date" className="font-label text-label-lg">
                  Data *
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDateChange(todayISO)}
                    className={`px-2 py-0.5 rounded-full font-label text-[11px] transition-editorial ${
                      purchaseDate === todayISO
                        ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                    }`}
                  >
                    Hoje
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDateChange(yesterdayISO)}
                    className={`px-2 py-0.5 rounded-full font-label text-[11px] transition-editorial ${
                      purchaseDate === yesterdayISO
                        ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                    }`}
                  >
                    Ontem
                  </button>
                </div>
              </div>
              <input
                id="tx-date"
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full h-11 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              />
            </div>
          </div>

          {/* Seletor visual de Categoria */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-lg">Categoria</span>
              <Link
                href="/ajustes/categorias"
                onClick={closeQuickAdd}
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                Gerenciar
              </Link>
            </div>

            {availableCategories.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nenhuma categoria disponível. Crie uma em Ajustes &gt;
                Categorias.
              </p>
            ) : (
              <div className="flex flex-wrap gap-gutter-xs max-h-36 overflow-y-auto pr-1">
                {availableCategories.map((cat) => {
                  const Icon = getCategoryIcon(cat.icon);
                  const selected = categoryId === cat.id;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`inline-flex items-center gap-gutter-xs px-3 py-1.5 rounded-full border transition-editorial ${
                        selected
                          ? "border-light-primary dark:border-dark-primary bg-light-primary-container/70 dark:bg-dark-primary-container/70 text-light-on-primary-container dark:text-dark-on-primary-container"
                          : "border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${cat.color}22`,
                          color: cat.color,
                        }}
                      >
                        <Icon className="w-3 h-3" strokeWidth={1.5} />
                      </span>
                      <span className="font-label text-label-sm">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Forma de Pagamento */}
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-lg">Forma de pagamento</span>
            <div
              className={`grid gap-gutter-xs ${
                paymentOptions.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
              }`}
            >
              {paymentOptions.map((option) => {
                const Icon = option.icon;
                const selected = paymentMethod === option.id;

                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(option.id);
                      if (
                        option.id === "credit_card" &&
                        !cardId &&
                        cards.length > 0
                      ) {
                        setCardId(cards[0].id);
                      }
                    }}
                    className={`flex items-center justify-center gap-gutter-xs h-10 px-3 rounded-DEFAULT border font-label text-label-sm transition-editorial ${
                      selected
                        ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/40 dark:border-dark-primary/40 text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Seletor de Cartoes quando "Cartao de Credito" estiver ativo */}
            {type === "expense" && paymentMethod === "credit_card" && (
              <div className="mt-gutter-xs">
                {cards.length === 0 ? (
                  <div className="rounded-DEFAULT p-gutter-md bg-light-secondary-container/70 dark:bg-dark-secondary-container/70 text-light-on-secondary-container dark:text-dark-on-secondary-container flex flex-wrap items-center justify-between gap-gutter-sm">
                    <span className="font-body text-body-sm">
                      Você ainda não cadastrou um cartão de crédito.
                    </span>
                    <Link
                      href="/cartoes"
                      onClick={closeQuickAdd}
                      className="font-label text-label-sm underline"
                    >
                      Criar cartão agora
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex gap-gutter-xs overflow-x-auto no-scrollbar pb-1">
                      {cards.map((c) => {
                        const selected = cardId === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setCardId(c.id)}
                            className={`shrink-0 inline-flex items-center gap-gutter-sm px-3 py-2 rounded-DEFAULT border transition-editorial ${
                              selected
                                ? "border-light-primary dark:border-dark-primary bg-light-primary-container/60 dark:bg-dark-primary-container/60"
                                : "border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                            }`}
                          >
                            <span
                              className="w-5 h-3.5 rounded-[4px] shrink-0 border border-deep-charcoal/15"
                              style={{
                                background: c.custom_gradient
                                  ? `linear-gradient(135deg, ${c.custom_color}, ${c.custom_gradient})`
                                  : c.custom_color,
                              }}
                            />
                            <span className="font-label text-label-sm">
                              {c.name}
                            </span>
                            {c.last_four_digits && (
                              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                {c.last_four_digits}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {selectedCardObj && targetInvoicePreview && (
                      <p className="font-body text-body-sm text-light-primary dark:text-dark-primary tabular-nums px-0.5">
                        {isInstallment && installmentPreviewRange
                          ? `1ª parcela na fatura de ${formatMonthYearShort(
                              installmentPreviewRange[0].reference_year,
                              installmentPreviewRange[0].reference_month
                            )} · Quita em ${formatMonthYearShort(
                              installmentPreviewRange[
                                installmentPreviewRange.length - 1
                              ].reference_year,
                              installmentPreviewRange[
                                installmentPreviewRange.length - 1
                              ].reference_month
                            )} (fecha dia ${String(
                              selectedCardObj.closing_day
                            ).padStart(2, "0")})`
                          : `Entra na fatura de ${formatMonthYearFull(
                              targetInvoicePreview.year,
                              targetInvoicePreview.month
                            )} (fecha dia ${String(
                              selectedCardObj.closing_day
                            ).padStart(2, "0")})`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            {/* Seletor de Conta Bancaria / Carteira (apenas quando Modulo 1 esta ativo e nao e cartao) */}
            {profile?.enable_income_balance &&
              (type === "income" || paymentMethod !== "credit_card") && (
                <div className="mt-gutter-xs flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <Wallet className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>
                        {type === "income"
                          ? "Somar na conta / carteira"
                          : "Debitar da conta (opcional)"}
                      </span>
                    </span>
                    <Link
                      href="/contas"
                      onClick={closeQuickAdd}
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Gerenciar
                    </Link>
                  </div>

                  {accounts.length === 0 ? (
                    <div className="rounded-DEFAULT px-gutter-md py-2 bg-light-surface dark:bg-dark-surface-container-lowest border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Nenhuma conta cadastrada ainda.
                      </span>
                      <Link
                        href="/contas"
                        onClick={closeQuickAdd}
                        className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline shrink-0"
                      >
                        Criar conta
                      </Link>
                    </div>
                  ) : (
                    <div className="flex gap-gutter-xs overflow-x-auto no-scrollbar pb-1">
                      <button
                        type="button"
                        onClick={() => setAccountId("")}
                        className={`shrink-0 px-3 py-1.5 rounded-full border font-label text-label-sm transition-editorial ${
                          accountId === ""
                            ? "border-light-primary dark:border-dark-primary bg-light-primary-container/60 dark:bg-dark-primary-container/60 text-light-on-primary-container dark:text-dark-on-primary-container"
                            : "border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        }`}
                      >
                        Sem conta
                      </button>
                      {accounts.map((acc) => {
                        const selected = accountId === acc.id;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => setAccountId(acc.id)}
                            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-label text-label-sm transition-editorial ${
                              selected
                                ? "border-light-primary dark:border-dark-primary bg-light-primary-container/60 dark:bg-dark-primary-container/60 text-light-on-primary-container dark:text-dark-on-primary-container"
                                : "border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: acc.color }}
                            />
                            <span>{acc.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* Opcoes integradas: Parcelamento (despesa) e Recorrencia (despesa ou receita) */}
          <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {/* Toggle: Compra parcelada? (apenas para despesas) */}
            {type === "expense" && (
              <div className="p-gutter-md flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-md">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <Layers
                      className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                      strokeWidth={1.5}
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-title-md">
                        Compra parcelada?
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Divide o valor total entre os próximos meses
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isInstallment}
                    onClick={handleToggleInstallment}
                    className={`relative w-11 h-6 rounded-full transition-editorial shrink-0 ${
                      isInstallment
                        ? "bg-light-primary dark:bg-dark-primary"
                        : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                        isInstallment ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {isInstallment && (
                  <div className="flex flex-col gap-gutter-sm pt-1">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      {INSTALLMENT_QUICK_OPTIONS.map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setTotalInstallments(count)}
                          className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-editorial ${
                            totalInstallments === count
                              ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                              : "bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
                          }`}
                        >
                          {count}x
                        </button>
                      ))}

                      <select
                        aria-label="Número de parcelas"
                        value={totalInstallments}
                        onChange={(e) =>
                          setTotalInstallments(Number(e.target.value))
                        }
                        className="h-8 px-2.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm tabular-nums focus:outline-none focus:border-light-primary"
                      >
                        {ALL_INSTALLMENT_COUNTS.map((count) => (
                          <option key={count} value={count}>
                            {count}x
                          </option>
                        ))}
                      </select>
                    </div>

                    {amountCents > 0 && (
                      <div className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums">
                        <span>
                          {totalInstallments}x de{" "}
                          {formatCurrency(perInstallmentAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Toggle: Recorrente mensal */}
            <div className="p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <Repeat
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    strokeWidth={1.5}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md">
                      {type === "income"
                        ? "Receita recorrente (mensal)?"
                        : "Gasto recorrente (mensal)?"}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {type === "income"
                        ? "Ideal para salário ou ganhos mensais fixos"
                        : "Ideal para assinaturas e contas fixas"}
                    </span>
                  </div>
                </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isRecurring}
                    onClick={handleToggleRecurring}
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

                {isRecurring && (
                  <div className="flex items-center justify-between gap-gutter-md pt-1">
                    <label
                      htmlFor="tx-recurrence-day"
                      className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      <Calendar className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>
                        {type === "income"
                          ? "Dia de recebimento mensal"
                          : "Dia de cobrança mensal"}
                      </span>
                    </label>
                    <select
                      id="tx-recurrence-day"
                      value={recurrenceDay}
                      onChange={(e) => setRecurrenceDay(Number(e.target.value))}
                      className="h-9 px-3 rounded-DEFAULT bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm tabular-nums focus:outline-none focus:border-light-primary"
                    >
                      {MONTH_DAYS.map((day) => (
                        <option key={day} value={day}>
                          Todo dia {String(day).padStart(2, "0")}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
          </div>

          {/* Rodape de acoes */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            {editingTransaction ? (
              <button
                type="button"
                disabled={isDeleting || isSaving}
                onClick={() => void handleDelete()}
                className={`inline-flex items-center justify-center gap-gutter-xs px-gutter-lg h-11 rounded-full font-label text-label-lg transition-editorial ${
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
                onClick={closeQuickAdd}
                className="flex-1 sm:flex-none px-gutter-lg h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-editorial hover:opacity-90"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-gutter-xs px-gutter-xl h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  {isSaving
                    ? "Salvando..."
                    : editingTransaction
                      ? "Salvar alterações"
                      : "Salvar lançamento"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
