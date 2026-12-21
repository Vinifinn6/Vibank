"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeft,
  Check,
  Download,
  FileText,
  Filter,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  StickyNote,
  X,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  formatMonthYearFull,
  fromCents,
  parseISODate,
  toCents,
} from "@/lib/billing-engine";
import { getCategoryIcon } from "@/lib/category-icons";
import { buildTransactionsCsv, downloadCsvFile } from "@/lib/csv-export";
import {
  formatCurrency,
  formatTransactionDate,
  getPaymentMethodLabel,
  getTodayISODate,
} from "@/lib/format";
import type {
  Card,
  Category,
  PaymentMethod,
  Transaction,
} from "@/types/database";

interface FullStatementViewProps {
  initialTransactions: Transaction[];
  initialCards: Card[];
  initialCategories: Category[];
}

type KindFilter = "all" | "single" | "installment" | "recurring";

const KIND_FILTER_OPTIONS: Array<{ id: KindFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "single", label: "À vista" },
  { id: "installment", label: "Parcelado" },
  { id: "recurring", label: "Recorrente" },
];

const DIRECT_METHODS: Array<{ value: `method:${PaymentMethod}`; label: string }> = [
  { value: "method:pix", label: "Pix" },
  { value: "method:debit", label: "Débito" },
  { value: "method:cash", label: "Dinheiro" },
  { value: "method:boleto", label: "Boleto" },
  { value: "method:transfer", label: "Transferência" },
];

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function FullStatementView({
  initialTransactions,
  initialCards,
  initialCategories,
}: FullStatementViewProps) {
  const { openQuickAdd, openEditTransaction } = useAppPreferences();

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const categoryMap = useMemo(
    () => new Map(initialCategories.map((c) => [c.id, c])),
    [initialCategories]
  );

  const cardMap = useMemo(
    () => new Map(initialCards.map((c) => [c.id, c])),
    [initialCards]
  );

  // Meses disponiveis a partir dos lancamentos cadastrados (mais recente primeiro)
  const availableMonths = useMemo(() => {
    const map = new Map<string, { year: number; month: number; label: string }>();
    for (const tx of initialTransactions) {
      const parsed = parseISODate(tx.purchase_date);
      const key = `${parsed.year}-${String(parsed.month).padStart(2, "0")}`;
      if (!map.has(key)) {
        map.set(key, {
          year: parsed.year,
          month: parsed.month,
          label: formatMonthYearFull(parsed.year, parsed.month),
        });
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, info]) => ({ key, ...info }));
  }, [initialTransactions]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    categoryFilter !== "all" ||
    methodFilter !== "all" ||
    monthFilter !== "all" ||
    kindFilter !== "all";

  function clearFilters() {
    setSearchQuery("");
    setCategoryFilter("all");
    setMethodFilter("all");
    setMonthFilter("all");
    setKindFilter("all");
  }

  const filteredTransactions = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);

    return initialTransactions.filter((tx) => {
      // 1) Busca por texto (descricao ou nota)
      if (normalizedQuery) {
        const descMatch = normalizeSearchText(tx.description).includes(
          normalizedQuery
        );
        const noteMatch = tx.notes
          ? normalizeSearchText(tx.notes).includes(normalizedQuery)
          : false;
        if (!descMatch && !noteMatch) return false;
      }

      // 2) Filtro por categoria
      if (categoryFilter === "__none__") {
        if (tx.category_id !== null) return false;
      } else if (categoryFilter !== "all") {
        if (tx.category_id !== categoryFilter) return false;
      }

      // 3) Filtro por cartao / metodo
      if (methodFilter.startsWith("card:")) {
        const targetCardId = methodFilter.slice(5);
        if (tx.payment_method !== "credit_card" || tx.card_id !== targetCardId) {
          return false;
        }
      } else if (methodFilter.startsWith("method:")) {
        const targetMethod = methodFilter.slice(7);
        if (tx.payment_method !== targetMethod) return false;
      }

      // 4) Filtro por mes (YYYY-MM)
      if (monthFilter !== "all") {
        if (!tx.purchase_date.startsWith(monthFilter)) return false;
      }

      // 5) Filtro por tipo (a vista / parcelado / recorrente)
      if (kindFilter === "installment") {
        if (!(tx.is_installment && tx.total_installments > 1)) return false;
      } else if (kindFilter === "recurring") {
        if (!tx.is_recurring) return false;
      } else if (kindFilter === "single") {
        if (tx.is_recurring || (tx.is_installment && tx.total_installments > 1)) {
          return false;
        }
      }

      return true;
    });
  }, [
    initialTransactions,
    searchQuery,
    categoryFilter,
    methodFilter,
    monthFilter,
    kindFilter,
  ]);

  const totals = useMemo(() => {
    let expenseCents = 0;
    let incomeCents = 0;

    for (const tx of filteredTransactions) {
      const cents = toCents(Number(tx.total_amount));
      if (tx.type === "income") {
        incomeCents += cents;
      } else {
        expenseCents += cents;
      }
    }

    return {
      expenseTotal: fromCents(expenseCents),
      incomeTotal: fromCents(incomeCents),
    };
  }, [filteredTransactions]);

  // Agrupa resultados filtrados por mes/ano para leitura editorial calma
  const groupedByMonth = useMemo(() => {
    const groups: Array<{
      key: string;
      label: string;
      items: Transaction[];
    }> = [];
    const byKey = new Map<string, Transaction[]>();

    for (const tx of filteredTransactions) {
      const parsed = parseISODate(tx.purchase_date);
      const key = `${parsed.year}-${String(parsed.month).padStart(2, "0")}`;
      const list = byKey.get(key) ?? [];
      list.push(tx);
      byKey.set(key, list);
    }

    for (const [key, items] of byKey.entries()) {
      const [yStr, mStr] = key.split("-");
      groups.push({
        key,
        label: formatMonthYearFull(Number(yStr), Number(mStr)),
        items,
      });
    }

    groups.sort((a, b) => b.key.localeCompare(a.key));
    return groups;
  }, [filteredTransactions]);

  function handleExportCsv() {
    if (filteredTransactions.length === 0) return;

    const csv = buildTransactionsCsv({
      transactions: filteredTransactions,
      categories: initialCategories,
      cards: initialCards,
    });

    const suffix =
      monthFilter !== "all" ? monthFilter : getTodayISODate();
    const filename = `aureo-extrato-${suffix}.csv`;

    downloadCsvFile(csv, filename);

    setExportNotice(
      `Arquivo ${filename} baixado com ${filteredTransactions.length} ${
        filteredTransactions.length === 1 ? "lançamento" : "lançamentos"
      }.`
    );
    window.setTimeout(() => {
      setExportNotice(null);
    }, 5000);
  }

  return (
    <div className="flex flex-col gap-section">
      {/* Cabecalho Editorial + Botao Exportar CSV */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <Link
              href="/relatorios"
              className="inline-flex items-center gap-1 self-start font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Voltar para Relatórios</span>
            </Link>
            <h2 className="font-display text-headline-md md:text-[32px] leading-tight text-light-on-surface dark:text-dark-on-surface">
              Extrato Completo
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Busque por nome ou nota, combine filtros e exporte seus dados em
              planilha CSV.
            </p>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredTransactions.length === 0}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" strokeWidth={1.5} />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        {exportNotice && (
          <div
            role="status"
            className="rounded-md px-gutter-lg py-gutter-sm bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-body text-body-sm flex items-center justify-between gap-gutter-md"
          >
            <span className="inline-flex items-center gap-gutter-xs">
              <Check className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              <span>{exportNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              aria-label="Fechar aviso"
              className="opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        )}
      </section>

      {/* Card de Busca Inteligente e Filtros */}
      <section
        aria-label="Busca e filtros do extrato"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md"
      >
        {/* Barra de busca por texto */}
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-4 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome do gasto ou nota..."
            aria-label="Buscar lançamentos por nome ou nota"
            className="w-full h-11 pl-11 pr-10 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Limpar busca"
              className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface absolute right-2"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {/* Filtros por Categoria, Cartao/Metodo e Mes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          {/* Categoria */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="statement-filter-category"
              className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-1"
            >
              Categoria
            </label>
            <select
              id="statement-filter-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
            >
              <option value="all">Todas as categorias</option>
              {initialCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
              <option value="__none__">Sem categoria</option>
            </select>
          </div>

          {/* Cartao / Metodo */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="statement-filter-method"
              className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-1"
            >
              Cartão ou método
            </label>
            <select
              id="statement-filter-method"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
            >
              <option value="all">Todos os cartões e métodos</option>
              {initialCards.length > 0 && (
                <optgroup label="Cartões de Crédito">
                  {initialCards.map((card) => (
                    <option key={card.id} value={`card:${card.id}`}>
                      {card.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Outros Métodos">
                {DIRECT_METHODS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Mes */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="statement-filter-month"
              className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant px-1"
            >
              Mês
            </label>
            <select
              id="statement-filter-month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
            >
              <option value="all">Todos os meses</option>
              {availableMonths.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pills de Tipo (Todos / A vista / Parcelado / Recorrente) + Limpar */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-gutter-xs overflow-x-auto no-scrollbar">
            <Filter
              className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 mr-1"
              strokeWidth={1.5}
            />
            {KIND_FILTER_OPTIONS.map((opt) => {
              const selected = kindFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKindFilter(opt.id)}
                  className={`px-3 h-8 rounded-full font-label text-label-sm whitespace-nowrap transition-editorial border ${
                    selected
                      ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/35 dark:border-dark-primary/35 text-light-on-primary-container dark:text-dark-on-primary-container"
                      : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-label text-label-sm text-burnt-terracotta dark:text-dark-tertiary hover:opacity-80 transition-editorial shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </section>

      {/* Barra de Resumo do Resultado Filtrado */}
      <section className="flex flex-wrap items-center justify-between gap-gutter-md px-1">
        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          Exibindo{" "}
          <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
            {filteredTransactions.length}
          </strong>{" "}
          de {initialTransactions.length}{" "}
          {initialTransactions.length === 1 ? "lançamento" : "lançamentos"}
        </span>

        <div className="flex flex-wrap items-center gap-gutter-md font-body text-body-sm tabular-nums">
          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Despesas:{" "}
            <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
              <SensitiveValue>
                {formatCurrency(totals.expenseTotal)}
              </SensitiveValue>
            </strong>
          </span>

          {totals.incomeTotal > 0 && (
            <span className="text-light-primary dark:text-dark-primary">
              Receitas:{" "}
              <strong className="font-semibold">
                <SensitiveValue>
                  {formatCurrency(totals.incomeTotal)}
                </SensitiveValue>
              </strong>
            </span>
          )}
        </div>
      </section>

      {/* Lista de Lancamentos Agrupada por Mes */}
      {filteredTransactions.length === 0 ? (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col items-center text-center gap-gutter-md py-12">
          <div className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
            <FileText className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="flex flex-col gap-1 max-w-sm">
            <span className="font-title text-title-md">
              {initialTransactions.length === 0
                ? "Nenhum lançamento registrado ainda"
                : "Nenhum lançamento combina com os filtros"}
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {initialTransactions.length === 0
                ? "Registre seus gastos pelo botão + para consultá-los e exportá-los aqui."
                : "Tente buscar outro termo ou limpar os filtros ativos."}
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-lg transition-editorial hover:opacity-90"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
              <span>Limpar filtros</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openQuickAdd()}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Novo lançamento</span>
            </button>
          )}
        </article>
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {groupedByMonth.map((group) => (
            <section key={group.key} className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {group.label}
                </h3>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {group.items.length}{" "}
                  {group.items.length === 1 ? "item" : "itens"}
                </span>
              </div>

              <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
                {group.items.map((tx) => {
                  const category = tx.category_id
                    ? categoryMap.get(tx.category_id)
                    : null;
                  const card = tx.card_id ? cardMap.get(tx.card_id) : null;
                  const Icon = getCategoryIcon(category?.icon);
                  const isIncome = tx.type === "income";

                  const originLabel =
                    tx.payment_method === "credit_card" && card
                      ? card.name
                      : getPaymentMethodLabel(tx.payment_method);

                  return (
                    <li key={tx.id}>
                      <button
                        type="button"
                        onClick={() => openEditTransaction(tx)}
                        className="w-full py-gutter-md flex items-center justify-between gap-gutter-md text-left transition-editorial hover:opacity-80"
                      >
                        <div className="flex items-start gap-gutter-md min-w-0">
                          {isIncome && !category ? (
                            <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0 mt-0.5">
                              <ArrowDownLeft
                                className="w-4 h-4"
                                strokeWidth={1.5}
                              />
                            </div>
                          ) : (
                            <div
                              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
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
                          )}

                          <div className="flex flex-col gap-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                                {tx.description}
                              </span>
                              {tx.is_installment &&
                                tx.total_installments > 1 && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] leading-none tabular-nums">
                                    {tx.total_installments}x
                                  </span>
                                )}
                              {tx.is_recurring && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] leading-none">
                                  <Repeat
                                    className="w-2.5 h-2.5"
                                    strokeWidth={1.5}
                                  />
                                  <span>Fixo</span>
                                </span>
                              )}
                            </div>

                            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                              {category?.name ?? "Sem categoria"} ·{" "}
                              {originLabel} ·{" "}
                              {formatTransactionDate(tx.purchase_date)}
                            </span>

                            {tx.notes && (
                              <span className="inline-flex items-center gap-1 font-body text-body-sm text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85 truncate mt-0.5">
                                <StickyNote
                                  className="w-3 h-3 shrink-0"
                                  strokeWidth={1.5}
                                />
                                <span className="truncate">{tx.notes}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end shrink-0">
                          <span
                            className={`font-title text-title-md ${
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
                          {tx.is_installment && tx.total_installments > 1 && (
                            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              <SensitiveValue>
                                {formatCurrency(
                                  Number(tx.total_amount) /
                                    tx.total_installments
                                )}
                              </SensitiveValue>
                              /mês
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
