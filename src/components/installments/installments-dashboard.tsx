"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  FastForward,
  Layers,
  Pencil,
  Plus,
  Trash2,
  TrendingDown,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PurchaseSimulatorDrawer } from "@/components/installments/purchase-simulator-drawer";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  buildInstallmentPlans,
  buildReliefTimeline,
  formatMonthYearFull,
  formatMonthYearShort,
  fromCents,
  getTodayYMD,
  toCents,
  type InstallmentPlanSummary,
  type ReliefTimelinePoint,
} from "@/lib/billing-engine";
import { getCategoryIcon } from "@/lib/category-icons";
import { formatCurrency, getPaymentMethodLabel } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type {
  Card,
  Category,
  Installment,
  Invoice,
  Transaction,
} from "@/types/database";

interface InstallmentsDashboardProps {
  initialTransactions: Transaction[];
  initialInstallments: Installment[];
  initialInvoices: Invoice[];
  initialCards: Card[];
  initialCategories: Category[];
  initialMonthlyGoal: number;
  initialGlobalBudgetId: string | null;
}

interface ReliefTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ReliefTimelinePoint }>;
  privacyMode: boolean;
}

function ReliefChartTooltip({
  active,
  payload,
  privacyMode,
}: ReliefTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg px-gutter-md py-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--shadow-floating)] flex flex-col gap-1">
      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {point.fullLabel}
      </span>
      <span
        className={`font-title text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface ${
          privacyMode ? "privacy-blurred" : ""
        }`}
      >
        {formatCurrency(point.committedAmount)}
      </span>
      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
        {point.activeInstallmentsCount}{" "}
        {point.activeInstallmentsCount === 1
          ? "parcela ativa"
          : "parcelas ativas"}
      </span>
      {point.reliefDelta > 0 && (
        <span
          className={`font-label text-[11px] text-light-primary dark:text-dark-primary tabular-nums ${
            privacyMode ? "privacy-blurred" : ""
          }`}
        >
          Alívio de {formatCurrency(point.reliefDelta)} vs mês anterior
        </span>
      )}
    </div>
  );
}

export function InstallmentsDashboard({
  initialTransactions,
  initialInstallments,
  initialInvoices,
  initialCards,
  initialCategories,
  initialMonthlyGoal,
  initialGlobalBudgetId,
}: InstallmentsDashboardProps) {
  const router = useRouter();
  const {
    theme,
    privacyMode,
    openQuickAdd,
    openEditTransaction,
  } = useAppPreferences();

  const [transactions, setTransactions] =
    useState<Transaction[]>(initialTransactions);
  const [installments, setInstallments] =
    useState<Installment[]>(initialInstallments);
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices);
  const [monthlyGoal, setMonthlyGoal] = useState<number>(initialMonthlyGoal);
  const [globalBudgetId, setGlobalBudgetId] = useState<string | null>(
    initialGlobalBudgetId
  );

  const [horizonMonths, setHorizonMonths] = useState<6 | 12>(12);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);

  // Modal de Adiantar / Quitar parcelamento
  const [advancingPlan, setAdvancingPlan] =
    useState<InstallmentPlanSummary | null>(null);
  const [advanceCount, setAdvanceCount] = useState<number>(1);
  const [isAdvancing, setIsAdvancing] = useState(false);

  // Confirmacao de exclusao segura por plano
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(
    null
  );
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Sincroniza quando o Server Component recarrega via router.refresh()
  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  useEffect(() => {
    setInstallments(initialInstallments);
  }, [initialInstallments]);

  useEffect(() => {
    setInvoices(initialInvoices);
  }, [initialInvoices]);

  const today = useMemo(() => getTodayYMD(), []);

  const categoryMap = useMemo(
    () => new Map(initialCategories.map((c) => [c.id, c])),
    [initialCategories]
  );

  const allPlans = useMemo(
    () =>
      buildInstallmentPlans({
        transactions,
        installments,
        cards: initialCards,
      }),
    [transactions, installments, initialCards]
  );

  const activePlans = useMemo(
    () => allPlans.filter((p) => !p.isCompleted),
    [allPlans]
  );

  const completedPlans = useMemo(
    () => allPlans.filter((p) => p.isCompleted),
    [allPlans]
  );

  // Resumo do topo: comprometido neste mes + saldo total restante somado
  const summaryStats = useMemo(() => {
    const validTxIds = new Set(
      transactions
        .filter((tx) => tx.is_installment && tx.total_installments > 1)
        .map((tx) => tx.id)
    );

    let thisMonthTotalCents = 0;
    let thisMonthPendingCents = 0;
    let totalRemainingCents = 0;

    for (const inst of installments) {
      if (!validTxIds.has(inst.transaction_id)) continue;
      const cents = toCents(Number(inst.amount));

      if (
        inst.reference_year === today.year &&
        inst.reference_month === today.month
      ) {
        thisMonthTotalCents += cents;
        if (inst.payment_status !== "paid") {
          thisMonthPendingCents += cents;
        }
      }

      if (inst.payment_status !== "paid") {
        totalRemainingCents += cents;
      }
    }

    return {
      thisMonthTotal: fromCents(thisMonthTotalCents),
      thisMonthPending: fromCents(thisMonthPendingCents),
      thisMonthPaid: fromCents(thisMonthTotalCents - thisMonthPendingCents),
      totalRemaining: fromCents(totalRemainingCents),
    };
  }, [transactions, installments, today]);

  // Dados do grafico "Linha do Tempo do Alivio" (6 ou 12 meses)
  const reliefTimeline = useMemo(
    () =>
      buildReliefTimeline({
        transactions,
        installments,
        today,
        monthsCount: horizonMonths,
      }),
    [transactions, installments, today, horizonMonths]
  );

  // Insight editorial automatico sobre quando os gastos vao diminuir
  const reliefInsight = useMemo<
    | { kind: "zero"; fullLabel: string }
    | { kind: "drop"; fullLabel: string; delta: number }
    | null
  >(() => {
    const firstDrop = reliefTimeline.find((pt) => pt.reliefDelta > 0);
    const firstZeroAfterActive = reliefTimeline.find(
      (pt, idx) =>
        idx > 0 &&
        pt.committedCents === 0 &&
        reliefTimeline[idx - 1].committedCents > 0
    );

    if (firstZeroAfterActive) {
      return { kind: "zero", fullLabel: firstZeroAfterActive.fullLabel };
    }
    if (firstDrop) {
      return {
        kind: "drop",
        fullLabel: firstDrop.fullLabel,
        delta: firstDrop.reliefDelta,
      };
    }
    return null;
  }, [reliefTimeline]);

  function openAdvanceModal(plan: InstallmentPlanSummary) {
    setFeedback(null);
    setAdvancingPlan(plan);
    setAdvanceCount(1);
  }

  async function handleConfirmAdvance(payAll: boolean) {
    if (!advancingPlan) return;

    const pendingInsts = advancingPlan.installments.filter(
      (i) => i.payment_status !== "paid"
    );
    if (pendingInsts.length === 0) return;

    const countToPay = payAll
      ? pendingInsts.length
      : Math.max(1, Math.min(pendingInsts.length, advanceCount));
    const targetIds = pendingInsts.slice(0, countToPay).map((i) => i.id);

    setIsAdvancing(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada. Entre novamente.");

      const { error } = await supabase
        .from("installments")
        .update({ payment_status: "paid" })
        .in("id", targetIds)
        .eq("user_id", user.id);

      if (error) throw error;

      const paidSet = new Set(targetIds);
      setInstallments((prev) =>
        prev.map((inst) =>
          paidSet.has(inst.id) ? { ...inst, payment_status: "paid" } : inst
        )
      );

      setFeedback({
        type: "success",
        text: payAll
          ? `Parcelamento "${advancingPlan.transaction.description}" quitado por completo.`
          : `${countToPay} ${
              countToPay === 1 ? "parcela adiantada" : "parcelas adiantadas"
            } em "${advancingPlan.transaction.description}".`,
      });
      setAdvancingPlan(null);
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Não foi possível atualizar as parcelas agora.",
      });
    } finally {
      setIsAdvancing(false);
    }
  }

  async function handleDeletePlan(txId: string, description: string) {
    if (confirmDeleteTxId !== txId) {
      setConfirmDeleteTxId(txId);
      return;
    }

    setDeletingTxId(txId);
    setFeedback(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", txId);

      if (error) throw error;

      setTransactions((prev) => prev.filter((t) => t.id !== txId));
      setInstallments((prev) => prev.filter((i) => i.transaction_id !== txId));
      setConfirmDeleteTxId(null);
      setFeedback({
        type: "success",
        text: `Parcelamento "${description}" excluído com sucesso.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível excluir o parcelamento agora.",
      });
    } finally {
      setDeletingTxId(null);
    }
  }

  const isDark = theme === "dark";
  const barPrimaryColor = isDark ? "#91B39A" : "#4E6E58";
  const barCurrentMonthColor = isDark ? "#ECBE8E" : "#C49A6C";
  const gridStroke = isDark ? "#343029" : "#E8E3DA";
  const axisTickColor = isDark ? "#B1AAA1" : "#635E56";

  const hasChartData = reliefTimeline.some((pt) => pt.committedCents > 0);

  return (
    <div className="flex flex-col gap-section">
      {/* Cabecalho e acoes principais (incluindo Simular Compra) */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h2 className="font-display text-headline-md leading-tight">
            Parcelamentos
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {activePlans.length}{" "}
            {activePlans.length === 1
              ? "compra parcelada ativa"
              : "compras parceladas ativas"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() => setIsSimulatorOpen(true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-golden-sand/30 text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-lg transition-editorial hover:opacity-90"
          >
            <Calculator className="w-4 h-4" strokeWidth={1.5} />
            <span>Simular Compra</span>
          </button>

          <button
            type="button"
            onClick={() => openQuickAdd({ defaultType: "expense" })}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Novo gasto</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-md px-gutter-lg py-gutter-md font-body text-body-sm flex items-center justify-between gap-gutter-md ${
            feedback.type === "success"
              ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
              : "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="opacity-75 hover:opacity-100"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Resumo no topo + Grafico Linha do Tempo do Alivio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-stretch">
        {/* Coluna esquerda: KPIs de Resumo */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md flex-1 justify-between">
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Comprometido neste mês
                </span>
                <span className="inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm tabular-nums">
                  {activePlans.length}{" "}
                  {activePlans.length === 1 ? "ativo" : "ativos"}
                </span>
              </div>

              <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                <SensitiveValue>
                  {formatCurrency(summaryStats.thisMonthTotal)}
                </SensitiveValue>
              </p>

              {summaryStats.thisMonthPaid > 0 && (
                <div className="flex items-center justify-between gap-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>Já pago em {formatMonthYearShort(today.year, today.month)}</span>
                  <span className="text-light-primary dark:text-dark-primary font-medium">
                    <SensitiveValue>
                      {formatCurrency(summaryStats.thisMonthPaid)}
                    </SensitiveValue>
                  </span>
                </div>
              )}
            </div>

            <div className="pt-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Saldo total restante de todas as parcelas
              </span>
              <div className="flex items-baseline justify-between gap-gutter-sm">
                <span className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  <SensitiveValue>
                    {formatCurrency(summaryStats.totalRemaining)}
                  </SensitiveValue>
                </span>
                {activePlans.length > 0 && (
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    Última em{" "}
                    {formatMonthYearShort(
                      activePlans[activePlans.length - 1].lastPeriod.year,
                      activePlans[activePlans.length - 1].lastPeriod.month
                    )}
                  </span>
                )}
              </div>
            </div>
          </article>

          {/* Card convite para o Simulador "Posso Comprar Isso?" */}
          <button
            type="button"
            onClick={() => setIsSimulatorOpen(true)}
            className="text-left bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50 rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex items-center justify-between gap-gutter-md transition-editorial"
          >
            <div className="flex items-center gap-gutter-md min-w-0">
              <div className="w-10 h-10 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-title text-title-md">
                  Posso Comprar Isso?
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Simule o impacto nas próximas faturas sem salvar nada
                </span>
              </div>
            </div>
            <span className="shrink-0 font-label text-label-sm text-light-primary dark:text-dark-primary">
              Simular
            </span>
          </button>
        </div>

        {/* Coluna direita: Grafico Linha do Tempo do Alivio (Recharts) */}
        <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-gutter-md">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-gutter-xs">
                <TrendingDown
                  className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                  strokeWidth={1.5}
                />
                <h3 className="font-display text-headline-md leading-tight">
                  Linha do Tempo do Alívio
                </h3>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Projeção mensal de parcelas em aberto para visualizar quando seu
                orçamento ganha fôlego
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant shrink-0">
              <button
                type="button"
                onClick={() => setHorizonMonths(6)}
                className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-editorial ${
                  horizonMonths === 6
                    ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                6 meses
              </button>
              <button
                type="button"
                onClick={() => setHorizonMonths(12)}
                className={`px-3 py-1 rounded-full font-label text-label-sm tabular-nums transition-editorial ${
                  horizonMonths === 12
                    ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                12 meses
              </button>
            </div>
          </div>

          {!hasChartData ? (
            <div className="flex-1 min-h-[210px] rounded-lg bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm">
              <div className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Layers className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <span className="font-title text-title-md">
                Nenhuma parcela futura pendente
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                Assim que você registrar uma compra parcelada pelo botão +, o
                gráfico exibirá automaticamente o alívio mês a mês.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              <div className="w-full h-[220px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reliefTimeline}
                    margin={{ top: 8, right: 6, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke={gridStroke}
                      strokeDasharray="3 4"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      minTickGap={14}
                      tick={{
                        fill: axisTickColor,
                        fontSize: 11,
                        fontFamily: "var(--font-label)",
                      }}
                      dy={6}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={58}
                      tickFormatter={(val: number) =>
                        privacyMode
                          ? "•••"
                          : val >= 1000
                            ? `R$${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`
                            : `R$${val}`
                      }
                      tick={{
                        fill: axisTickColor,
                        fontSize: 11,
                        fontFamily: "var(--font-label)",
                      }}
                    />
                    <Tooltip
                      cursor={{
                        fill: isDark
                          ? "rgba(255,255,255,0.04)"
                          : "rgba(30,28,26,0.04)",
                        radius: 8,
                      }}
                      content={<ReliefChartTooltip privacyMode={privacyMode} />}
                    />
                    <Bar
                      dataKey="committedAmount"
                      radius={[8, 8, 3, 3]}
                      maxBarSize={38}
                    >
                      {reliefTimeline.map((entry, idx) => (
                        <Cell
                          key={entry.key}
                          fill={
                            idx === 0
                              ? barCurrentMonthColor
                              : barPrimaryColor
                          }
                          fillOpacity={
                            entry.committedCents === 0 ? 0.2 : idx === 0 ? 0.95 : 0.85
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {reliefInsight && (
                <div className="rounded-md px-gutter-md py-gutter-sm bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-sm">
                  <TrendingDown
                    className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                    strokeWidth={1.5}
                  />
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {reliefInsight.kind === "zero" ? (
                      <>
                        Sem novas compras parceladas, você zera todas as parcelas
                        em {reliefInsight.fullLabel}.
                      </>
                    ) : (
                      <>
                        Primeiro alívio previsto em {reliefInsight.fullLabel}, com
                        redução de{" "}
                        <SensitiveValue>
                          {formatCurrency(reliefInsight.delta)}
                        </SensitiveValue>{" "}
                        no mês.
                      </>
                    )}
                  </span>
                </div>
              )}
            </div>
          )}
        </article>
      </div>

      {/* Lista detalhada de parcelamentos ativos */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h3 className="font-display text-headline-md">
            Parcelamentos Ativos
          </h3>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Ordenados pela quitação mais próxima
          </span>
        </div>

        {activePlans.length === 0 ? (
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col items-center text-center gap-gutter-md py-12">
            <div className="w-12 h-12 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center">
              <Layers className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-1 max-w-sm">
              <span className="font-title text-title-md">
                Nenhum parcelamento ativo no momento
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Você pode registrar uma compra parcelada pelo botão + ou usar o
                simulador acima antes de decidir uma nova compra.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => setIsSimulatorOpen(true)}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-lg"
              >
                <Calculator className="w-4 h-4" strokeWidth={1.5} />
                <span>Simular Compra</span>
              </button>
              <button
                type="button"
                onClick={() => openQuickAdd({ defaultType: "expense" })}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Lançar parcelado</span>
              </button>
            </div>
          </article>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            {activePlans.map((plan) => {
              const tx = plan.transaction;
              const category = tx.category_id
                ? categoryMap.get(tx.category_id)
                : null;
              const Icon = getCategoryIcon(category?.icon);
              const isConfirmingDelete = confirmDeleteTxId === tx.id;
              const isDeletingThis = deletingTxId === tx.id;

              return (
                <article
                  key={tx.id}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md justify-between"
                >
                  <div className="flex flex-col gap-gutter-md">
                    {/* Topo: Icone + Nome + Cartao + Valor da Parcela */}
                    <div className="flex items-start justify-between gap-gutter-md">
                      <div className="flex items-center gap-gutter-md min-w-0">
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
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                            {tx.description}
                          </span>
                          <div className="flex items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {plan.card ? (
                              <>
                                <span
                                  className="w-3.5 h-2.5 rounded-[3px] shrink-0 border border-deep-charcoal/15"
                                  style={{
                                    background: plan.card.custom_gradient
                                      ? `linear-gradient(135deg, ${plan.card.custom_color}, ${plan.card.custom_gradient})`
                                      : plan.card.custom_color,
                                  }}
                                />
                                <span className="truncate">{plan.card.name}</span>
                              </>
                            ) : (
                              <span>
                                {getPaymentMethodLabel(tx.payment_method)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                          <SensitiveValue>
                            {formatCurrency(plan.installmentAmount)}
                          </SensitiveValue>
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          por mês
                        </span>
                      </div>
                    </div>

                    {/* Barra de progresso fina + Contador X de Y pagas */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-gutter-sm font-label text-label-sm tabular-nums">
                        <span className="text-light-primary dark:text-dark-primary">
                          {plan.paidCount} de {plan.totalCount} pagas
                        </span>
                        <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {plan.progressPercent}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-valuenow={plan.progressPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Progresso de ${tx.description}`}
                        className="w-full h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden"
                      >
                        <div
                          style={{ width: `${plan.progressPercent}%` }}
                          className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                        />
                      </div>
                    </div>

                    {/* Detalhes financeiros: Falta pagar + Mes exato de quitacao */}
                    <div className="grid grid-cols-2 gap-gutter-sm rounded-md p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Falta pagar
                        </span>
                        <span className="font-title text-body-md tabular-nums">
                          <SensitiveValue>
                            {formatCurrency(plan.remainingAmount)}
                          </SensitiveValue>
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5 border-l border-light-outline-variant dark:border-dark-outline-variant pl-gutter-sm">
                        <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Quitação prevista
                        </span>
                        <span className="font-title text-body-md tabular-nums inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" strokeWidth={1.5} />
                          <span>
                            {formatMonthYearShort(
                              plan.lastPeriod.year,
                              plan.lastPeriod.month
                            )}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Acoes: Editar, Adiantar/Quitar, Excluir */}
                  <div className="flex flex-wrap items-center justify-between gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => openEditTransaction(tx)}
                        className="inline-flex items-center gap-1 px-3 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-sm transition-editorial hover:opacity-85"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openAdvanceModal(plan)}
                        className="inline-flex items-center gap-1 px-3 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm transition-editorial hover:opacity-85"
                      >
                        <FastForward className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Adiantar / Quitar</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isDeletingThis}
                      onClick={() => void handleDeletePlan(tx.id, tx.description)}
                      onBlur={() => {
                        if (isConfirmingDelete) setConfirmDeleteTxId(null);
                      }}
                      className={`inline-flex items-center gap-1 px-3 h-8 rounded-full font-label text-label-sm transition-editorial ${
                        isConfirmingDelete
                          ? "bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary"
                          : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-tertiary dark:hover:text-dark-tertiary"
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>
                        {isDeletingThis
                          ? "Excluindo..."
                          : isConfirmingDelete
                            ? "Confirmar"
                            : "Excluir"}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Secao colapsavel de parcelamentos ja quitados */}
      {completedPlans.length > 0 && (
        <section className="flex flex-col gap-gutter-sm">
          <button
            type="button"
            onClick={() => setShowCompleted((prev) => !prev)}
            className="self-start inline-flex items-center gap-gutter-xs font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
          >
            <CheckCircle2
              className="w-4 h-4 text-light-primary dark:text-dark-primary"
              strokeWidth={1.5}
            />
            <span className="tabular-nums">
              Parcelamentos quitados ({completedPlans.length})
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                showCompleted ? "rotate-180" : ""
              }`}
              strokeWidth={1.5}
            />
          </button>

          {showCompleted && (
            <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
              {completedPlans.map((plan) => (
                <li
                  key={plan.transaction.id}
                  className="py-gutter-md flex items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-body text-body-md font-medium truncate">
                      {plan.transaction.description}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {plan.totalCount} de {plan.totalCount} pagas ·{" "}
                      {plan.card?.name ??
                        getPaymentMethodLabel(plan.transaction.payment_method)}
                    </span>
                  </div>
                  <div className="flex items-center gap-gutter-md shrink-0">
                    <span className="font-title text-title-md text-light-primary dark:text-dark-primary">
                      <SensitiveValue>
                        {formatCurrency(Number(plan.transaction.total_amount))}
                      </SensitiveValue>
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditTransaction(plan.transaction)}
                      aria-label={`Editar ${plan.transaction.description}`}
                      className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Modal de Adiantar / Quitar Parcelamento */}
      {advancingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="advance-installment-title"
          className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
          onClick={() => !isAdvancing && setAdvancingPlan(null)}
        >
          <div
            className="w-full sm:max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] p-gutter-xl sheet-safe-padded flex flex-col gap-gutter-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-0.5 min-w-0">
                <h3
                  id="advance-installment-title"
                  className="font-display text-headline-md leading-tight"
                >
                  Adiantar ou Quitar
                </h3>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {advancingPlan.transaction.description}
                </span>
              </div>
              <button
                type="button"
                disabled={isAdvancing}
                onClick={() => setAdvancingPlan(null)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="rounded-md p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Parcelas restantes
                </span>
                <span className="font-title text-title-md tabular-nums">
                  {advancingPlan.pendingCount} de {advancingPlan.totalCount}
                </span>
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Saldo restante
                </span>
                <span className="font-title text-title-md">
                  <SensitiveValue>
                    {formatCurrency(advancingPlan.remainingAmount)}
                  </SensitiveValue>
                </span>
              </div>
            </div>

            {/* Escolha de quantas parcelas adiantar */}
            {advancingPlan.pendingCount > 1 && (
              <div className="flex flex-col gap-gutter-sm">
                <label
                  htmlFor="advance-count"
                  className="font-label text-label-lg"
                >
                  Adiantar próximas parcelas
                </label>
                <div className="flex items-center gap-gutter-sm">
                  <select
                    id="advance-count"
                    value={advanceCount}
                    onChange={(e) => setAdvanceCount(Number(e.target.value))}
                    className="flex-1 h-11 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg tabular-nums focus:outline-none focus:border-light-primary"
                  >
                    {Array.from(
                      { length: advancingPlan.pendingCount },
                      (_, i) => i + 1
                    ).map((n) => (
                      <option key={n} value={n}>
                        {n === 1
                          ? "Adiantar 1 parcela"
                          : `Adiantar ${n} parcelas`}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={isAdvancing}
                    onClick={() => void handleConfirmAdvance(false)}
                    className="px-gutter-lg h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg transition-editorial hover:opacity-90 disabled:opacity-60 shrink-0"
                  >
                    Confirmar
                  </button>
                </div>
                {advancingPlan.nextPendingInstallment && (
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    Próxima parcela: {advancingPlan.nextPendingInstallment.installment_number}/
                    {advancingPlan.totalCount} (
                    {formatMonthYearFull(
                      advancingPlan.nextPendingInstallment.reference_year,
                      advancingPlan.nextPendingInstallment.reference_month
                    )}
                    )
                  </span>
                )}
              </div>
            )}

            {/* Botao principal: Quitar parcelamento inteiro */}
            <button
              type="button"
              disabled={isAdvancing}
              onClick={() => void handleConfirmAdvance(true)}
              className="w-full inline-flex items-center justify-center gap-gutter-xs h-11 px-gutter-lg rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
            >
              <Check className="w-4 h-4" strokeWidth={1.5} />
              <span>
                {isAdvancing
                  ? "Atualizando..."
                  : advancingPlan.pendingCount === 1
                    ? "Marcar última parcela como paga"
                    : `Quitar todas as ${advancingPlan.pendingCount} restantes`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Drawer do Simulador "Posso Comprar Isso?" */}
      <PurchaseSimulatorDrawer
        isOpen={isSimulatorOpen}
        onClose={() => setIsSimulatorOpen(false)}
        cards={initialCards}
        transactions={transactions}
        installments={installments}
        invoices={invoices}
        initialMonthlyGoal={monthlyGoal}
        globalBudgetId={globalBudgetId}
        onMonthlyGoalSaved={(nextGoal, budgetId) => {
          setMonthlyGoal(nextGoal);
          setGlobalBudgetId(budgetId);
        }}
      />
    </div>
  );
}
