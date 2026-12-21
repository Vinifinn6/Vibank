"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  formatMonthYearFull,
  formatMonthYearShort,
  formatYMDShortPT,
  formatYMDToISO,
  getBestPurchaseDayInfo,
  getTodayYMD,
  simulatePurchaseImpact,
} from "@/lib/billing-engine";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  formatCurrency,
  getTodayISODate,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Card, Installment, Invoice, Transaction } from "@/types/database";

const QUICK_INSTALLMENT_OPTIONS = [1, 2, 3, 4, 6, 10, 12];
const ALL_SIM_INSTALLMENTS = Array.from({ length: 24 }, (_, i) => i + 1); // 1..24

interface PurchaseSimulatorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cards: Card[];
  transactions: Transaction[];
  installments: Installment[];
  invoices: Invoice[];
  initialMonthlyGoal: number;
  globalBudgetId: string | null;
  onMonthlyGoalSaved: (nextGoal: number, budgetId: string | null) => void;
}

export function PurchaseSimulatorDrawer({
  isOpen,
  onClose,
  cards,
  transactions,
  installments,
  invoices,
  initialMonthlyGoal,
  globalBudgetId,
  onMonthlyGoalSaved,
}: PurchaseSimulatorDrawerProps) {
  const [amountCents, setAmountCents] = useState(0);
  const [totalInstallments, setTotalInstallments] = useState(6);
  const [selectedCardId, setSelectedCardId] = useState<string>(
    cards[0]?.id ?? ""
  );
  const [purchaseDateISO, setPurchaseDateISO] = useState(getTodayISODate());
  const [goalCents, setGoalCents] = useState(numberToCents(initialMonthlyGoal));
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [goalSavedNotice, setGoalSavedNotice] = useState(false);

  const today = useMemo(() => getTodayYMD(), []);
  const todayISO = useMemo(() => formatYMDToISO(today), [today]);

  useEffect(() => {
    if (!isOpen) return;
    setGoalSavedNotice(false);
    setGoalCents(numberToCents(initialMonthlyGoal));
    if (!selectedCardId && cards.length > 0) {
      setSelectedCardId(cards[0].id);
    }
  }, [isOpen, initialMonthlyGoal, cards, selectedCardId]);

  const selectedCard = useMemo(
    () => cards.find((c) => c.id === selectedCardId) ?? cards[0] ?? null,
    [cards, selectedCardId]
  );

  const bestDayInfo = useMemo(
    () => (selectedCard ? getBestPurchaseDayInfo(selectedCard, today) : null),
    [selectedCard, today]
  );

  const monthlyGoal = centsToNumber(goalCents);

  const simulation = useMemo(() => {
    if (!selectedCard || amountCents <= 0) return null;

    return simulatePurchaseImpact({
      amountCents,
      totalInstallments,
      selectedCard,
      purchaseDateISO,
      allCards: cards,
      transactions,
      installments,
      invoices,
      monthlyGoal,
      today,
    });
  }, [
    selectedCard,
    amountCents,
    totalInstallments,
    purchaseDateISO,
    cards,
    transactions,
    installments,
    invoices,
    monthlyGoal,
    today,
  ]);

  async function handlePersistMonthlyGoal() {
    setIsSavingGoal(true);
    setGoalSavedNotice(false);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const nextAmount = centsToNumber(goalCents);

      if (globalBudgetId) {
        const { error } = await supabase
          .from("budgets")
          .update({ amount: nextAmount })
          .eq("id", globalBudgetId)
          .eq("user_id", user.id);
        if (error) throw error;
        onMonthlyGoalSaved(nextAmount, globalBudgetId);
      } else {
        const { data, error } = await supabase
          .from("budgets")
          .insert({
            user_id: user.id,
            category_id: null,
            is_global: true,
            amount: nextAmount,
            month: null,
            year: null,
          })
          .select("id")
          .single();
        if (error) throw error;
        onMonthlyGoalSaved(nextAmount, (data as { id: string }).id);
      }

      setGoalSavedNotice(true);
    } catch {
      // Nao bloqueia a simulacao se falhar ao salvar a meta
    } finally {
      setIsSavingGoal(false);
    }
  }

  if (!isOpen) return null;

  const goalChanged =
    Math.round(monthlyGoal * 100) !== Math.round(initialMonthlyGoal * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-simulator-title"
      className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full bg-light-surface-container-lowest dark:bg-dark-surface-container border-l border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--shadow-floating)] flex flex-col overflow-hidden drawer-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecalho */}
        <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant shrink-0">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col min-w-0">
              <h2
                id="purchase-simulator-title"
                className="font-display text-headline-md leading-tight truncate"
              >
                Posso Comprar Isso?
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Simulação livre — nada será salvo na sua conta
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar simulador"
            className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Corpo rolavel */}
        <div className="flex-1 overflow-y-auto px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
          {cards.length === 0 ? (
            <div className="rounded-xl p-gutter-xl bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-gutter-md">
              <span className="font-title text-title-md">
                Cadastre um cartão para simular
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                O simulador usa a data de fechamento e o limite do seu cartão
                para projetar exatamente cada fatura futura.
              </p>
              <Link
                href="/cartoes"
                onClick={onClose}
                className="inline-flex items-center px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
              >
                Ir para Meus Cartões
              </Link>
            </div>
          ) : (
            <>
              {/* Entradas da Simulacao */}
              <div className="flex flex-col gap-gutter-lg">
                {/* Valor da compra */}
                <div className="rounded-md px-gutter-lg py-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center gap-1">
                  <label
                    htmlFor="sim-amount"
                    className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Valor da compra que deseja simular
                  </label>
                  <input
                    id="sim-amount"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={centsToFormattedBRL(amountCents)}
                    onChange={(e) => setAmountCents(digitsToCents(e.target.value))}
                    aria-label="Valor simulado em reais"
                    className="w-full text-center bg-transparent font-headline text-headline-lg-mobile md:text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                  />
                </div>

                {/* Parcelas */}
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg">
                    Número de parcelas
                  </span>
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    {QUICK_INSTALLMENT_OPTIONS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setTotalInstallments(count)}
                        className={`px-3 py-1.5 rounded-full font-label text-label-sm tabular-nums transition-editorial ${
                          totalInstallments === count
                            ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                            : "bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
                        }`}
                      >
                        {count === 1 ? "À vista" : `${count}x`}
                      </button>
                    ))}
                    <select
                      aria-label="Escolher número de parcelas"
                      value={totalInstallments}
                      onChange={(e) =>
                        setTotalInstallments(Number(e.target.value))
                      }
                      className="h-8 px-2.5 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm tabular-nums focus:outline-none focus:border-light-primary"
                    >
                      {ALL_SIM_INSTALLMENTS.map((count) => (
                        <option key={count} value={count}>
                          {count === 1 ? "1x (à vista)" : `${count}x`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Cartao desejado */}
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg">
                    Cartão desejado
                  </span>
                  <div className="flex gap-gutter-xs overflow-x-auto no-scrollbar pb-1">
                    {cards.map((c) => {
                      const selected = selectedCard?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCardId(c.id)}
                          className={`shrink-0 inline-flex items-center gap-gutter-sm px-3 py-2 rounded-DEFAULT border transition-editorial ${
                            selected
                              ? "border-light-primary dark:border-dark-primary bg-light-primary-container/60 dark:bg-dark-primary-container/60"
                              : "border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest"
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
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                            Fecha {String(c.closing_day).padStart(2, "0")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Data prevista + Meta Mensal de referencia */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <label
                        htmlFor="sim-date"
                        className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        Data prevista
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPurchaseDateISO(todayISO)}
                          className={`px-2 py-0.5 rounded-full font-label text-[11px] transition-editorial ${
                            purchaseDateISO === todayISO
                              ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                              : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          }`}
                        >
                          Hoje
                        </button>
                        {bestDayInfo && !bestDayInfo.isBestDay && (
                          <button
                            type="button"
                            onClick={() =>
                              setPurchaseDateISO(
                                formatYMDToISO(bestDayInfo.nextBestDate)
                              )
                            }
                            className={`px-2 py-0.5 rounded-full font-label text-[11px] transition-editorial ${
                              purchaseDateISO ===
                              formatYMDToISO(bestDayInfo.nextBestDate)
                                ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                                : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                            }`}
                          >
                            Melhor dia ({formatYMDShortPT(bestDayInfo.nextBestDate)})
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      id="sim-date"
                      type="date"
                      value={purchaseDateISO}
                      onChange={(e) => setPurchaseDateISO(e.target.value)}
                      className="w-full h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                    />
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <label
                        htmlFor="sim-goal"
                        className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        <Target className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Meta mensal</span>
                      </label>
                      {goalChanged && goalCents > 0 && (
                        <button
                          type="button"
                          disabled={isSavingGoal}
                          onClick={() => void handlePersistMonthlyGoal()}
                          className="font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
                        >
                          {isSavingGoal ? "Salvando..." : "Salvar meta"}
                        </button>
                      )}
                      {goalSavedNotice && (
                        <span className="inline-flex items-center gap-0.5 font-label text-[11px] text-light-primary dark:text-dark-primary">
                          <Check className="w-3 h-3" strokeWidth={1.5} />
                          Salva
                        </span>
                      )}
                    </div>
                    <input
                      id="sim-goal"
                      type="text"
                      inputMode="numeric"
                      value={centsToFormattedBRL(goalCents)}
                      onChange={(e) => {
                        setGoalSavedNotice(false);
                        setGoalCents(digitsToCents(e.target.value));
                      }}
                      placeholder="R$ 0,00"
                      className="w-full h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                    />
                  </div>
                </div>
              </div>

              {/* Resultado da Simulacao */}
              {!simulation ? (
                <div className="rounded-xl p-gutter-xl bg-light-surface dark:bg-dark-surface-container-lowest border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-center flex flex-col items-center gap-2">
                  <Sparkles
                    className="w-5 h-5 text-golden-sand"
                    strokeWidth={1.5}
                  />
                  <span className="font-title text-title-md">
                    Digite um valor acima para ver o impacto
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                    Mostraremos lado a lado quanto cada fatura dos próximos
                    meses vai subir e se ela respeita sua meta mensal.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-lg">
                  {/* Veredito Editorial */}
                  <div
                    className={`rounded-xl p-gutter-lg border flex flex-col gap-gutter-sm ${
                      simulation.exceededGoalMonthsCount > 0 ||
                      simulation.exceedsCardLimit
                        ? "bg-light-tertiary-container/65 dark:bg-dark-tertiary-container/50 border-burnt-terracotta/30 dark:border-dark-tertiary/30 text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                        : "bg-light-primary-container/65 dark:bg-dark-primary-container/45 border-light-primary/30 dark:border-dark-primary/30 text-light-on-primary-container dark:text-dark-on-primary-container"
                    }`}
                  >
                    <div className="flex items-start gap-gutter-sm">
                      {simulation.exceededGoalMonthsCount > 0 ||
                      simulation.exceedsCardLimit ? (
                        <AlertTriangle
                          className="w-5 h-5 shrink-0 mt-0.5"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <CheckCircle2
                          className="w-5 h-5 shrink-0 mt-0.5"
                          strokeWidth={1.5}
                        />
                      )}
                      <div className="flex flex-col gap-1 min-w-0">
                        <span className="font-title text-title-md">
                          {simulation.exceedsCardLimit
                            ? "Ultrapassa o limite disponível do cartão"
                            : simulation.exceededGoalMonthsCount > 0
                              ? `Ultrapassa sua meta mensal em ${
                                  simulation.exceededGoalMonthsCount
                                } ${
                                  simulation.exceededGoalMonthsCount === 1
                                    ? "mês"
                                    : "meses"
                                }`
                              : monthlyGoal > 0
                                ? "Cabe com tranquilidade na sua meta mensal"
                                : "Impacto calculado nas próximas faturas"}
                        </span>
                        <p className="font-body text-body-sm opacity-90 tabular-nums">
                          {totalInstallments === 1 ? (
                            <>
                              Valor único de{" "}
                              <SensitiveValue>
                                {formatCurrency(simulation.installmentAmount)}
                              </SensitiveValue>{" "}
                              na fatura de{" "}
                              {formatMonthYearFull(
                                simulation.firstPeriod.year,
                                simulation.firstPeriod.month
                              )}
                              .
                            </>
                          ) : (
                            <>
                              {totalInstallments}x de{" "}
                              <SensitiveValue>
                                {formatCurrency(simulation.installmentAmount)}
                              </SensitiveValue>{" "}
                              · Começa em{" "}
                              {formatMonthYearShort(
                                simulation.firstPeriod.year,
                                simulation.firstPeriod.month
                              )}{" "}
                              e quita em{" "}
                              {formatMonthYearShort(
                                simulation.lastPeriod.year,
                                simulation.lastPeriod.month
                              )}
                              .
                            </>
                          )}
                        </p>
                        {simulation.exceedsCardLimit && (
                          <p className="font-body text-body-sm opacity-90 tabular-nums">
                            Limite disponível em {selectedCard.name}:{" "}
                            <SensitiveValue>
                              {formatCurrency(simulation.cardAvailableLimit)}
                            </SensitiveValue>{" "}
                            (faltam{" "}
                            <SensitiveValue>
                              {formatCurrency(simulation.cardLimitOverflow)}
                            </SensitiveValue>
                            ).
                          </p>
                        )}
                        {monthlyGoal <= 0 && (
                          <p className="font-body text-body-sm opacity-85">
                            Informe uma meta mensal no campo acima para verificar
                            automaticamente se algum mês estoura seu orçamento.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Comparacao Lado a Lado Mes a Mes */}
                  <div className="flex flex-col gap-gutter-sm">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-lg">
                        Projeção das próximas faturas ({selectedCard.name})
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Antes vs Depois
                      </span>
                    </div>

                    <ul className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-hidden">
                      {simulation.months.map((row) => {
                        const hasImpact = row.addedAmount > 0;
                        const barDenominator =
                          monthlyGoal > 0
                            ? Math.max(monthlyGoal, row.totalMonthlyAfter)
                            : Math.max(1, simulation.peakMonthlyTotal);
                        const beforePct = Math.min(
                          100,
                          Math.round(
                            (row.totalMonthlyBefore / barDenominator) * 100
                          )
                        );
                        const addedPct = Math.min(
                          100 - beforePct,
                          Math.round((row.addedAmount / barDenominator) * 100)
                        );

                        return (
                          <li
                            key={row.key}
                            className={`px-gutter-lg py-gutter-md flex flex-col gap-gutter-xs ${
                              hasImpact
                                ? "bg-light-surface-container-lowest dark:bg-dark-surface-container"
                                : "opacity-75"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-gutter-sm">
                              <div className="flex items-center gap-gutter-xs min-w-0">
                                <span className="font-title text-title-md tabular-nums">
                                  {row.label}
                                </span>
                                {hasImpact && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] leading-none tabular-nums">
                                    +{" "}
                                    <SensitiveValue>
                                      {formatCurrency(row.addedAmount)}
                                    </SensitiveValue>
                                  </span>
                                )}
                              </div>

                              {monthlyGoal > 0 && (
                                <span
                                  className={`font-label text-[11px] px-2 py-0.5 rounded-full tabular-nums ${
                                    row.exceedsGoal
                                      ? "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                                      : "bg-light-primary-container/70 dark:bg-dark-primary-container/70 text-light-on-primary-container dark:text-dark-on-primary-container"
                                  }`}
                                >
                                  {row.exceedsGoal ? (
                                    <>
                                      Acima em{" "}
                                      <SensitiveValue>
                                        {formatCurrency(row.goalOverflow)}
                                      </SensitiveValue>
                                    </>
                                  ) : (
                                    "Dentro da meta"
                                  )}
                                </span>
                              )}
                            </div>

                            {/* Lado a lado: Fatura antes -> Fatura depois */}
                            <div className="flex flex-wrap items-center justify-between gap-gutter-sm font-body text-body-sm tabular-nums">
                              <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                <span>Fatura:</span>
                                <SensitiveValue>
                                  {formatCurrency(row.cardInvoiceBefore)}
                                </SensitiveValue>
                                <ArrowRight
                                  className="w-3 h-3 shrink-0"
                                  strokeWidth={1.5}
                                />
                                <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                                  <SensitiveValue>
                                    {formatCurrency(row.cardInvoiceAfter)}
                                  </SensitiveValue>
                                </span>
                              </div>

                              {cards.length > 1 && (
                                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  Total mês:{" "}
                                  <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                                    <SensitiveValue>
                                      {formatCurrency(row.totalMonthlyAfter)}
                                    </SensitiveValue>
                                  </strong>
                                </span>
                              )}
                            </div>

                            {/* Barra comparativa visual (Antes + Acrescimo da Simulacao) */}
                            <div className="w-full h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden flex">
                              <div
                                style={{ width: `${beforePct}%` }}
                                className="h-full bg-light-primary/70 dark:bg-dark-primary/70 transition-all duration-200"
                              />
                              {addedPct > 0 && (
                                <div
                                  style={{ width: `${addedPct}%` }}
                                  className={`h-full transition-all duration-200 ${
                                    row.exceedsGoal
                                      ? "bg-burnt-terracotta dark:bg-dark-tertiary"
                                      : "bg-golden-sand dark:bg-dark-secondary"
                                  }`}
                                />
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Rodape discreto */}
        <div className="px-gutter-xl py-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md shrink-0 bg-light-surface-container-lowest dark:bg-dark-surface-container">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Nenhum dado é gravado ao simular
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-editorial hover:opacity-90"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
