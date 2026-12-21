"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Landmark,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  ACCOUNT_COLOR_SWATCHES,
  calculateAccountsBalanceSummary,
} from "@/lib/accounts-engine";
import { getTodayYMD } from "@/lib/billing-engine";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  formatCurrency,
  formatTransactionDate,
  getMonthLabel,
  getPaymentMethodLabel,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Account, Transaction } from "@/types/database";

interface AccountsManagerProps {
  initialAccounts: Account[];
  initialTransactions: Transaction[];
}

export function AccountsManager({
  initialAccounts,
  initialTransactions,
}: AccountsManagerProps) {
  const router = useRouter();
  const {
    profile,
    setProfile,
    setAccounts: setGlobalAccounts,
    openQuickAdd,
    openEditTransaction,
  } = useAppPreferences();

  const [accounts, setAccounts] = useState<Account[]>(initialAccounts);
  const [isActivatingModule, setIsActivatingModule] = useState(false);

  // Modal de criacao / edicao de conta
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [balanceCents, setBalanceCents] = useState(0);
  const [isNegativeInitial, setIsNegativeInitial] = useState(false);
  const [color, setColor] = useState(ACCOUNT_COLOR_SWATCHES[0].color);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  const today = useMemo(() => getTodayYMD(), []);
  const currentMonthName = getMonthLabel(today.month - 1);

  const summary = useMemo(
    () =>
      calculateAccountsBalanceSummary({
        accounts,
        transactions: initialTransactions,
        today,
      }),
    [accounts, initialTransactions, today]
  );

  const accountMap = useMemo(
    () => new Map(accounts.map((acc) => [acc.id, acc])),
    [accounts]
  );

  const accountMovements = useMemo(
    () =>
      initialTransactions
        .filter((tx) => tx.account_id || tx.type === "income")
        .slice(0, 12),
    [initialTransactions]
  );

  function openCreateModal() {
    setEditingAccount(null);
    setName("");
    setBalanceCents(0);
    setIsNegativeInitial(false);
    setColor(
      ACCOUNT_COLOR_SWATCHES[accounts.length % ACCOUNT_COLOR_SWATCHES.length]
        .color
    );
    setErrorMessage(null);
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function openEditModal(account: Account) {
    const raw = Number(account.initial_balance) || 0;
    setEditingAccount(account);
    setName(account.name);
    setBalanceCents(numberToCents(Math.abs(raw)));
    setIsNegativeInitial(raw < 0);
    setColor(account.color || ACCOUNT_COLOR_SWATCHES[0].color);
    setErrorMessage(null);
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingAccount(null);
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
        .update({ enable_income_balance: true })
        .eq("id", profile.id);
      if (error) throw error;
      setProfile((prev) =>
        prev ? { ...prev, enable_income_balance: true } : prev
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

  async function handleSaveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage("Informe o nome da conta ou carteira.");
      return;
    }

    setIsSaving(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) throw new Error("Sessão expirada. Entre novamente.");

      const numericBalance = centsToNumber(balanceCents);
      const signedInitialBalance =
        isNegativeInitial && numericBalance > 0
          ? -numericBalance
          : numericBalance;

      if (editingAccount) {
        const { data, error } = await supabase
          .from("accounts")
          .update({
            name: trimmedName,
            color,
            initial_balance: signedInitialBalance,
          })
          .eq("id", editingAccount.id)
          .eq("user_id", user.id)
          .select("*")
          .single();

        if (error) throw error;
        const saved = data as Account;
        setAccounts((prev) =>
          prev.map((item) => (item.id === saved.id ? saved : item))
        );
        setGlobalAccounts((prev) =>
          prev.map((item) => (item.id === saved.id ? saved : item))
        );
        setFeedback({
          type: "success",
          text: `Conta "${saved.name}" atualizada.`,
        });
      } else {
        const { data, error } = await supabase
          .from("accounts")
          .insert({
            user_id: user.id,
            name: trimmedName,
            color,
            initial_balance: signedInitialBalance,
            is_active: true,
          })
          .select("*")
          .single();

        if (error) throw error;
        const saved = data as Account;
        setAccounts((prev) => [...prev, saved]);
        setGlobalAccounts((prev) => [...prev, saved]);
        setFeedback({
          type: "success",
          text: `Conta "${saved.name}" cadastrada com sucesso.`,
        });
      }

      closeModal();
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a conta agora."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteAccount() {
    if (!editingAccount) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("accounts")
        .delete()
        .eq("id", editingAccount.id);

      if (error) throw error;

      setAccounts((prev) =>
        prev.filter((item) => item.id !== editingAccount.id)
      );
      setGlobalAccounts((prev) =>
        prev.filter((item) => item.id !== editingAccount.id)
      );
      setFeedback({
        type: "success",
        text: `Conta "${editingAccount.name}" removida.`,
      });
      closeModal();
      router.refresh();
    } catch {
      setErrorMessage("Não foi possível remover esta conta agora.");
    } finally {
      setIsDeleting(false);
    }
  }

  // Caso o modulo esteja desligado nas preferencias
  if (profile && !profile.enable_income_balance) {
    return (
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col items-center text-center gap-gutter-md py-12 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
          <Wallet className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-headline-md">
            Saldo, Contas e Receitas está desligado
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Ative este módulo opcional para acompanhar saldos de contas
            bancárias e carteira, registrar receitas e comparar Entradas vs
            Saídas nos Relatórios.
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
            Contas &amp; Saldos
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Acompanhe suas contas bancárias, carteira e receitas recebidas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => openQuickAdd({ defaultType: "income" })}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-lg transition-editorial hover:opacity-90"
          >
            <ArrowDownLeft className="w-4 h-4" strokeWidth={1.5} />
            <span>Nova receita</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Nova conta</span>
          </button>
        </div>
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

      {/* Hero: Saldo Total Consolidado */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <Wallet
              className="w-4 h-4 text-light-primary dark:text-dark-primary"
              strokeWidth={1.5}
            />
            <span className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Saldo Total nas Contas
            </span>
          </div>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {summary.items.length}{" "}
            {summary.items.length === 1 ? "conta ativa" : "contas ativas"}
          </span>
        </div>

        <p
          className={`font-headline text-headline-lg-mobile md:text-headline-lg ${
            summary.totalBalanceCents < 0
              ? "text-burnt-terracotta dark:text-dark-tertiary"
              : "text-light-on-surface dark:text-dark-on-surface"
          }`}
        >
          <SensitiveValue>{formatCurrency(summary.totalBalance)}</SensitiveValue>
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-gutter-md">
            <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col">
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Entradas em {currentMonthName} (nas contas)
              </span>
              <span className="font-title text-title-md text-light-primary dark:text-dark-primary">
                <SensitiveValue>
                  + {formatCurrency(summary.totalMonthInflow)}
                </SensitiveValue>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-md">
            <div className="w-9 h-9 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col">
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Saídas em {currentMonthName} (nas contas)
              </span>
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                <SensitiveValue>
                  - {formatCurrency(summary.totalMonthOutflow)}
                </SensitiveValue>
              </span>
            </div>
          </div>
        </div>
      </article>

      {/* Grid de Contas Cadastradas */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h3 className="font-display text-headline-md">
            Suas Contas e Carteiras
          </h3>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1 font-label text-label-lg text-light-primary dark:text-dark-primary hover:opacity-80 transition-editorial"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Adicionar</span>
          </button>
        </div>

        {summary.items.length === 0 ? (
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-dashed border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl flex flex-col items-center text-center gap-gutter-md py-12">
            <div className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
              <Landmark className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <span className="font-title text-title-md">
                Nenhuma conta cadastrada ainda
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Cadastre sua conta principal, poupança ou carteira física com o
                saldo inicial para acompanhar quanto você tem disponível.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-gutter-xs px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Criar primeira conta</span>
            </button>
          </article>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            {summary.items.map((item) => {
              const acc = item.account;
              return (
                <article
                  key={acc.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg"
                >
                  <div className="flex items-start justify-between gap-gutter-md">
                    <div className="flex items-center gap-gutter-md min-w-0">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${acc.color}22`,
                          color: acc.color,
                        }}
                      >
                        <Landmark className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-lg truncate">
                          {acc.name}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          Saldo inicial:{" "}
                          <SensitiveValue>
                            {formatCurrency(Number(acc.initial_balance) || 0)}
                          </SensitiveValue>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(acc)}
                      aria-label={`Editar conta ${acc.name}`}
                      className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface flex items-center justify-center transition-editorial shrink-0"
                    >
                      <Pencil className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Saldo atual
                    </span>
                    <span
                      className={`font-headline text-[26px] leading-tight ${
                        item.currentBalanceCents < 0
                          ? "text-burnt-terracotta dark:text-dark-tertiary"
                          : "text-light-on-surface dark:text-dark-on-surface"
                      }`}
                    >
                      <SensitiveValue>
                        {formatCurrency(item.currentBalance)}
                      </SensitiveValue>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <div className="flex flex-wrap items-center gap-gutter-md font-body text-body-sm tabular-nums">
                      <span className="text-light-primary dark:text-dark-primary">
                        +{" "}
                        <SensitiveValue>
                          {formatCurrency(item.monthInflow)}
                        </SensitiveValue>
                      </span>
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        -{" "}
                        <SensitiveValue>
                          {formatCurrency(item.monthOutflow)}
                        </SensitiveValue>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openQuickAdd({
                          defaultType: "income",
                          defaultAccountId: acc.id,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-editorial hover:opacity-85 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Receita</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Movimentacoes recentes em contas e receitas */}
      {accountMovements.length > 0 && (
        <section className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md">
            <h3 className="font-display text-headline-md">
              Últimas Entradas e Movimentações
            </h3>
            <Link
              href="/extrato"
              className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:opacity-80 transition-editorial"
            >
              Ver extrato completo
            </Link>
          </div>

          <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
            {accountMovements.map((tx) => {
              const isIncome = tx.type === "income";
              const linkedAccount = tx.account_id
                ? accountMap.get(tx.account_id)
                : null;

              return (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => openEditTransaction(tx)}
                    className="w-full py-gutter-md flex items-center justify-between gap-gutter-md text-left transition-editorial hover:opacity-80"
                  >
                    <div className="flex items-center gap-gutter-md min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          isIncome
                            ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                            : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        }`}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="w-4 h-4" strokeWidth={1.5} />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </div>

                      <div className="flex flex-col min-w-0">
                        <span className="font-body text-body-md font-medium truncate">
                          {tx.description}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                          {linkedAccount
                            ? linkedAccount.name
                            : getPaymentMethodLabel(tx.payment_method)}{" "}
                          · {formatTransactionDate(tx.purchase_date)}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`font-title text-title-md shrink-0 ${
                        isIncome
                          ? "text-light-primary dark:text-dark-primary"
                          : "text-light-on-surface dark:text-dark-on-surface"
                      }`}
                    >
                      <SensitiveValue>
                        {isIncome ? "+ " : "- "}
                        {formatCurrency(Number(tx.total_amount))}
                      </SensitiveValue>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Modal Criar / Editar Conta */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-modal-title"
          className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
          onClick={closeModal}
        >
          <div
            className="w-full sm:max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] max-h-[92dvh] overflow-hidden flex flex-col sheet-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant">
              <h2
                id="account-modal-title"
                className="font-display text-headline-md leading-tight"
              >
                {editingAccount ? "Editar Conta" : "Nova Conta ou Carteira"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Fechar janela de conta"
                className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant transition-editorial"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form
              onSubmit={handleSaveAccount}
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

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="account-name"
                  className="font-label text-label-lg"
                >
                  Nome da conta *
                </label>
                <input
                  id="account-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Nubank Conta, Itaú ou Carteira"
                  className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="account-initial-balance"
                    className="font-label text-label-lg"
                  >
                    Saldo inicial
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsNegativeInitial((prev) => !prev)}
                    className={`px-2.5 py-0.5 rounded-full font-label text-[11px] transition-editorial ${
                      isNegativeInitial
                        ? "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                        : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    }`}
                  >
                    {isNegativeInitial ? "Saldo negativo (-)" : "Saldo positivo (+)"}
                  </button>
                </div>
                <input
                  id="account-initial-balance"
                  type="text"
                  inputMode="numeric"
                  value={`${isNegativeInitial && balanceCents > 0 ? "- " : ""}${centsToFormattedBRL(balanceCents)}`}
                  onChange={(e) => setBalanceCents(digitsToCents(e.target.value))}
                  className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                />
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  O saldo atual será recalculado automaticamente conforme você
                  registrar entradas e saídas nesta conta.
                </span>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-lg">Cor de destaque</span>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  {ACCOUNT_COLOR_SWATCHES.map((swatch) => {
                    const active =
                      color.toLowerCase() === swatch.color.toLowerCase();
                    return (
                      <button
                        key={swatch.color}
                        type="button"
                        title={swatch.name}
                        aria-label={swatch.name}
                        onClick={() => setColor(swatch.color)}
                        className={`w-8 h-8 rounded-full border transition-editorial ${
                          active
                            ? "ring-2 ring-offset-2 ring-light-primary dark:ring-dark-primary dark:ring-offset-dark-surface-container scale-105"
                            : "border-deep-charcoal/15 hover:scale-105"
                        }`}
                        style={{ backgroundColor: swatch.color }}
                      />
                    );
                  })}
                  <label
                    title="Escolher outra cor"
                    className="w-8 h-8 rounded-full border border-dashed border-light-outline dark:border-dark-outline flex items-center justify-center cursor-pointer overflow-hidden"
                  >
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-10 h-10 border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                {editingAccount ? (
                  <button
                    type="button"
                    disabled={isDeleting || isSaving}
                    onClick={() => void handleDeleteAccount()}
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
