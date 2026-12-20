"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
} from "lucide-react";
import { CardStudioModal } from "@/components/cards/card-studio-modal";
import { PhysicalCard } from "@/components/cards/physical-card";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import { getCategoryIcon } from "@/lib/category-icons";
import { formatCurrency, formatTransactionDate } from "@/lib/format";
import type { Card, Category, Transaction } from "@/types/database";

interface CardDetailViewProps {
  initialCard: Card;
  transactions: Transaction[];
  categories: Category[];
}

export function CardDetailView({
  initialCard,
  transactions,
  categories,
}: CardDetailViewProps) {
  const router = useRouter();
  const { openQuickAdd, openEditTransaction } = useAppPreferences();
  const [card, setCard] = useState<Card>(initialCard);
  const [isStudioOpen, setIsStudioOpen] = useState(false);

  const categoryMap = new Map(categories.map((cat) => [cat.id, cat]));

  const totalSpent = transactions.reduce(
    (sum, tx) => (tx.type === "expense" ? sum + Number(tx.total_amount || 0) : sum),
    0
  );
  const creditLimit = Number(card.credit_limit) || 0;
  const available = Math.max(0, creditLimit - totalSpent);
  const usedPercent =
    creditLimit > 0 ? Math.min(100, Math.round((totalSpent / creditLimit) * 100)) : 0;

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

        <div className="flex items-center gap-gutter-sm">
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

      {/* Grade 2 colunas: Cartao + Resumo | Lancamentos */}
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
          />

          {/* Resumo de Limite e Datas */}
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Total registrado no cartão
              </span>
              <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                <Calendar className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Ciclo mensal</span>
              </span>
            </div>

            <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              <SensitiveValue>{formatCurrency(totalSpent)}</SensitiveValue>
            </p>

            {/* Datas de fechamento e vencimento */}
            <div className="grid grid-cols-2 gap-gutter-md py-gutter-md border-y border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Fechamento
                </span>
                <span className="font-title text-title-md tabular-nums">
                  Todo dia {String(card.closing_day).padStart(2, "0")}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Vencimento
                </span>
                <span className="font-title text-title-md tabular-nums">
                  Todo dia {String(card.due_day).padStart(2, "0")}
                </span>
              </div>
            </div>

            {/* Barra de limite */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Limite utilizado
                </span>
                <span className="font-body text-body-sm tabular-nums">
                  <SensitiveValue>{formatCurrency(totalSpent)}</SensitiveValue>{" "}
                  de{" "}
                  <SensitiveValue>{formatCurrency(creditLimit)}</SensitiveValue>
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={usedPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Percentual do limite utilizado"
                className="w-full h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden"
              >
                <div
                  style={{ width: `${usedPercent}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    usedPercent >= 85
                      ? "bg-burnt-terracotta dark:bg-dark-tertiary"
                      : "bg-light-primary dark:bg-dark-primary"
                  }`}
                />
              </div>
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-primary dark:text-dark-primary tabular-nums">
                  {usedPercent}% comprometido
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <SensitiveValue>{formatCurrency(available)}</SensitiveValue>{" "}
                  livres
                </span>
              </div>
            </div>

            {/* Aviso suave sobre a Etapa 3 */}
            <div className="rounded-md p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm">
              <Sparkles
                className="w-4 h-4 text-golden-sand shrink-0 mt-0.5"
                strokeWidth={1.5}
              />
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Na Etapa 3, esta tela ganhará o motor completo de faturas por
                mês, indicador de melhor dia de compra e botão para marcar a
                fatura como paga.
              </p>
            </div>
          </article>
        </div>

        {/* Coluna direita: Lancamentos feitos neste cartao */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-md min-w-0">
          <div className="flex items-center justify-between gap-gutter-md">
            <h3 className="font-display text-headline-md">
              Lançamentos neste Cartão
            </h3>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {transactions.length}{" "}
              {transactions.length === 1 ? "lançamento" : "lançamentos"}
            </span>
          </div>

          {transactions.length === 0 ? (
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] text-center flex flex-col items-center gap-gutter-md py-10">
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                Ainda não há gastos registrados neste cartão. Use o botão abaixo
                ou o botão central + para lançar sua primeira compra.
              </p>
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
              {transactions.map((tx) => {
                const category = tx.category_id
                  ? categoryMap.get(tx.category_id)
                  : null;
                const Icon = getCategoryIcon(category?.icon);

                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => openEditTransaction(tx)}
                      className="w-full py-gutter-md flex items-center justify-between gap-gutter-md text-left transition-editorial hover:opacity-80"
                    >
                      <div className="flex items-center gap-gutter-md min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: category?.color
                              ? `${category.color}1F`
                              : undefined,
                            color: category?.color || undefined,
                          }}
                        >
                          <Icon className="w-4 h-4" strokeWidth={1.5} />
                        </div>

                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            <span className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                              {tx.description}
                            </span>
                            {tx.is_installment && tx.total_installments > 1 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums">
                                {tx.total_installments}x
                              </span>
                            )}
                            {tx.is_recurring && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm">
                                <Repeat className="w-3 h-3" strokeWidth={1.5} />
                                <span>Mensal</span>
                              </span>
                            )}
                          </div>
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                            {category?.name || "Sem categoria"} ·{" "}
                            {formatTransactionDate(tx.purchase_date)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          <SensitiveValue>
                            {formatCurrency(Number(tx.total_amount))}
                          </SensitiveValue>
                        </span>
                        {tx.is_installment && tx.total_installments > 1 && (
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            {tx.total_installments}x de{" "}
                            <SensitiveValue>
                              {formatCurrency(
                                Number(tx.total_amount) / tx.total_installments
                              )}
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
