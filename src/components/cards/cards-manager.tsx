"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CreditCard, Pencil, Plus } from "lucide-react";
import { CardStudioModal } from "@/components/cards/card-studio-modal";
import { PhysicalCard } from "@/components/cards/physical-card";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  calculateCardInvoice,
  calculateCardUsedLimit,
  formatMonthShort,
  getBestPurchaseDayInfo,
  getDefaultCardInvoicePeriod,
  getTodayYMD,
} from "@/lib/billing-engine";
import { formatCurrency } from "@/lib/format";
import type { Card, Installment, Invoice, Transaction } from "@/types/database";

interface CardsManagerProps {
  transactions?: Transaction[];
  installments?: Installment[];
  invoices?: Invoice[];
}

export function CardsManager({
  transactions = [],
  installments = [],
  invoices = [],
}: CardsManagerProps) {
  const { cards } = useAppPreferences();
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);

  const today = useMemo(() => getTodayYMD(), []);

  function handleOpenNew() {
    setEditingCard(null);
    setIsStudioOpen(true);
  }

  function handleOpenEdit(card: Card) {
    setEditingCard(card);
    setIsStudioOpen(true);
  }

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
            <h2 className="font-display text-headline-md leading-tight">
              Estúdio de Cartões
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {cards.length}{" "}
              {cards.length === 1 ? "cartão cadastrado" : "cartões cadastrados"}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenNew}
          className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          <span>Novo cartão</span>
        </button>
      </div>

      {/* Lista de cartoes ou estado vazio */}
      {cards.length === 0 ? (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col items-center text-center gap-gutter-md py-12">
          <div className="w-12 h-12 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center">
            <CreditCard className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="flex flex-col gap-gutter-xs max-w-sm">
            <h3 className="font-display text-headline-md">
              Nenhum cartão cadastrado ainda
            </h3>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Crie seu primeiro cartão com o estilo visual do seu banco ou uma
              cor personalizada, informando limite e datas da fatura.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenNew}
            className="mt-gutter-xs inline-flex items-center gap-gutter-xs px-gutter-xl h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Criar primeiro cartão</span>
          </button>
        </article>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-xl">
          {cards.map((card) => {
            const limit = Number(card.credit_limit) || 0;
            const activePeriod = getDefaultCardInvoicePeriod({
              card,
              transactions,
              installments,
              invoices,
              today,
            });
            const activeInvoice = calculateCardInvoice({
              card,
              year: activePeriod.year,
              month: activePeriod.month,
              transactions,
              installments,
              invoices,
              today,
            });
            const limitStats = calculateCardUsedLimit({
              card,
              transactions,
              installments,
              invoices,
              today,
            });
            const bestDay = getBestPurchaseDayInfo(card, today);

            return (
              <article
                key={card.id}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md"
              >
                <Link
                  href={`/cartoes/${card.id}`}
                  className="block transition-editorial hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-xl"
                >
                  <PhysicalCard
                    name={card.name}
                    holderName={card.holder_name}
                    lastFourDigits={card.last_four_digits}
                    bankStyle={card.bank_style}
                    customColor={card.custom_color}
                    customGradient={card.custom_gradient}
                    closingDay={card.closing_day}
                    dueDay={card.due_day}
                    creditLimit={limit}
                    currentSpend={activeInvoice.totalAmount}
                    financialSummaryLabel={`Fatura ${formatMonthShort(
                      activePeriod.month
                    )}/${String(activePeriod.year).slice(-2)}`}
                    bestDayBadge={bestDay.badgeLabel}
                    showFinancialSummary
                  />
                </Link>

                <div className="flex flex-wrap items-center justify-between gap-gutter-sm px-1">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Limite disponível
                    </span>
                    <span className="font-title text-title-md">
                      <SensitiveValue>
                        {formatCurrency(limitStats.availableLimit)}
                      </SensitiveValue>{" "}
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        de{" "}
                        <SensitiveValue>{formatCurrency(limit)}</SensitiveValue>
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(card)}
                      className="inline-flex items-center gap-gutter-xs px-gutter-md h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-sm transition-editorial hover:opacity-90"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Editar</span>
                    </button>
                    <Link
                      href={`/cartoes/${card.id}`}
                      className="inline-flex items-center px-gutter-md h-9 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                    >
                      Abrir fatura
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <CardStudioModal
        isOpen={isStudioOpen}
        onClose={() => setIsStudioOpen(false)}
        editingCard={editingCard}
      />
    </div>
  );
}
