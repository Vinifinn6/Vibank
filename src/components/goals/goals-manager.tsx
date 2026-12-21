"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from "lucide-react";
import {
  GoalProgressBar,
  getGoalBadgeClass,
  getGoalMetrics,
} from "@/components/goals/goal-progress-bar";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import { getCategoryIcon } from "@/lib/category-icons";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  formatCurrency,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Budget, Category } from "@/types/database";

interface GoalsManagerProps {
  monthLabel: string;
  totalMonthSpent: number;
  spentByCategoryId: Map<string, number>;
  categories: Category[];
  initialBudgets: Budget[];
}

export function GoalsManager({
  monthLabel,
  totalMonthSpent,
  spentByCategoryId,
  categories,
  initialBudgets,
}: GoalsManagerProps) {
  const router = useRouter();
  const [budgets, setBudgets] = useState<Budget[]>(initialBudgets);

  useEffect(() => {
    setBudgets(initialBudgets);
  }, [initialBudgets]);

  const globalBudget = useMemo(
    () => budgets.find((b) => b.is_global) ?? null,
    [budgets]
  );

  const categoryBudgetMap = useMemo(() => {
    const map = new Map<string, Budget>();
    for (const b of budgets) {
      if (!b.is_global && b.category_id) {
        map.set(b.category_id, b);
      }
    }
    return map;
  }, [budgets]);

  // Estado de edicao da Meta Global
  const [isEditingGlobal, setIsEditingGlobal] = useState(false);
  const [globalInputCents, setGlobalInputCents] = useState<number>(() =>
    numberToCents(Number(globalBudget?.amount) || 0)
  );
  const [isSavingGlobal, setIsSavingGlobal] = useState(false);

  // Estado de edicao de Meta por Categoria
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null
  );
  const [categoryInputCents, setCategoryInputCents] = useState<number>(0);
  const [savingCategoryId, setSavingCategoryId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === "expense"),
    [categories]
  );

  const { categoriesWithGoal, categoriesWithoutGoal, sumCategoryGoals } =
    useMemo(() => {
      const withGoal: Array<{
        category: Category;
        budget: Budget | null;
        limit: number;
        spent: number;
        percent: number;
      }> = [];
      const withoutGoal: Array<{ category: Category; spent: number }> = [];
      let sum = 0;

      for (const cat of expenseCategories) {
        const budget = categoryBudgetMap.get(cat.id) ?? null;
        const limit = budget
          ? Number(budget.amount) || 0
          : Number(cat.monthly_budget) || 0;
        const spent = spentByCategoryId.get(cat.id) ?? 0;

        if (limit > 0) {
          sum += limit;
          withGoal.push({
            category: cat,
            budget,
            limit,
            spent,
            percent: (spent / limit) * 100,
          });
        } else {
          withoutGoal.push({ category: cat, spent });
        }
      }

      // Ordena categorias com meta pelo maior percentual consumido primeiro
      withGoal.sort((a, b) => b.percent - a.percent);
      // Ordena categorias sem meta pelo maior gasto no mes primeiro (sugere as mais relevantes)
      withoutGoal.sort((a, b) => b.spent - a.spent);

      return {
        categoriesWithGoal: withGoal,
        categoriesWithoutGoal: withoutGoal,
        sumCategoryGoals: sum,
      };
    }, [expenseCategories, categoryBudgetMap, spentByCategoryId]);

  const globalLimit = Number(globalBudget?.amount) || 0;
  const globalMetrics = getGoalMetrics(totalMonthSpent, globalLimit);

  function startEditGlobal() {
    setFeedback(null);
    setGlobalInputCents(numberToCents(globalLimit));
    setIsEditingGlobal(true);
  }

  async function handleSaveGlobal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSavingGlobal(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada.");

      const amount = centsToNumber(globalInputCents);

      if (amount <= 0) {
        if (globalBudget) {
          const { error } = await supabase
            .from("budgets")
            .delete()
            .eq("id", globalBudget.id)
            .eq("user_id", user.id);
          if (error) throw error;
          setBudgets((prev) => prev.filter((b) => b.id !== globalBudget.id));
        }
        setIsEditingGlobal(false);
        setFeedback({ type: "success", text: "Meta global removida." });
        router.refresh();
        return;
      }

      if (globalBudget) {
        const { data, error } = await supabase
          .from("budgets")
          .update({ amount })
          .eq("id", globalBudget.id)
          .eq("user_id", user.id)
          .select("*")
          .single();
        if (error) throw error;
        const updated = data as Budget;
        setBudgets((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b))
        );
      } else {
        const { data, error } = await supabase
          .from("budgets")
          .insert({
            user_id: user.id,
            category_id: null,
            is_global: true,
            amount,
            month: null,
            year: null,
          })
          .select("*")
          .single();
        if (error) throw error;
        const created = data as Budget;
        setBudgets((prev) => [...prev, created]);
      }

      setIsEditingGlobal(false);
      setFeedback({
        type: "success",
        text: "Meta global mensal atualizada. Ela já aparece na tela inicial.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível salvar a meta global agora.",
      });
    } finally {
      setIsSavingGlobal(false);
    }
  }

  function startEditCategory(categoryId: string, currentLimit: number) {
    setFeedback(null);
    setEditingCategoryId(categoryId);
    setCategoryInputCents(numberToCents(currentLimit));
  }

  async function handleSaveCategoryGoal(categoryId: string) {
    setSavingCategoryId(categoryId);
    setFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada.");

      const amount = centsToNumber(categoryInputCents);
      const existing = categoryBudgetMap.get(categoryId) ?? null;

      if (amount <= 0) {
        await handleRemoveCategoryGoal(categoryId);
        return;
      }

      if (existing) {
        const { data, error } = await supabase
          .from("budgets")
          .update({ amount })
          .eq("id", existing.id)
          .eq("user_id", user.id)
          .select("*")
          .single();
        if (error) throw error;
        const updated = data as Budget;
        setBudgets((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b))
        );
      } else {
        const { data, error } = await supabase
          .from("budgets")
          .insert({
            user_id: user.id,
            category_id: categoryId,
            is_global: false,
            amount,
            month: null,
            year: null,
          })
          .select("*")
          .single();
        if (error) throw error;
        const created = data as Budget;
        setBudgets((prev) => [...prev, created]);
      }

      // Mantem categories.monthly_budget sincronizado para compatibilidade
      await supabase
        .from("categories")
        .update({ monthly_budget: amount })
        .eq("id", categoryId)
        .eq("user_id", user.id);

      setEditingCategoryId(null);
      setFeedback({
        type: "success",
        text: "Meta da categoria salva com sucesso.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível salvar a meta desta categoria.",
      });
    } finally {
      setSavingCategoryId(null);
    }
  }

  async function handleRemoveCategoryGoal(categoryId: string) {
    setSavingCategoryId(categoryId);
    setFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada.");

      const existing = categoryBudgetMap.get(categoryId) ?? null;
      if (existing) {
        const { error } = await supabase
          .from("budgets")
          .delete()
          .eq("id", existing.id)
          .eq("user_id", user.id);
        if (error) throw error;
        setBudgets((prev) => prev.filter((b) => b.id !== existing.id));
      }

      await supabase
        .from("categories")
        .update({ monthly_budget: null })
        .eq("id", categoryId)
        .eq("user_id", user.id);

      setEditingCategoryId(null);
      setFeedback({
        type: "success",
        text: "Meta da categoria removida.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível remover a meta agora.",
      });
    } finally {
      setSavingCategoryId(null);
    }
  }

  return (
    <div className="flex flex-col gap-section">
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
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Card 1: Meta Global Mensal */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex items-start gap-gutter-md min-w-0">
            <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Target className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <h2 className="font-display text-headline-md leading-tight">
                Meta Global Mensal
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Teto mensal de gastos para {monthLabel} · exibido na tela inicial
              </span>
            </div>
          </div>

          {!isEditingGlobal && (
            <button
              type="button"
              onClick={startEditGlobal}
              className="inline-flex items-center gap-gutter-xs px-gutter-md h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm transition-editorial hover:border-light-primary/40"
            >
              {globalLimit > 0 ? (
                <>
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Ajustar meta</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Definir meta</span>
                </>
              )}
            </button>
          )}
        </div>

        {isEditingGlobal ? (
          <form
            onSubmit={handleSaveGlobal}
            className="rounded-lg p-gutter-lg bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-md"
          >
            <div className="flex flex-col gap-1">
              <label
                htmlFor="global-goal-input"
                className="font-label text-label-lg"
              >
                Quanto deseja gastar no máximo por mês?
              </label>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Deixe R$ 0,00 para desativar a meta global.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <input
                id="global-goal-input"
                type="text"
                inputMode="numeric"
                value={centsToFormattedBRL(globalInputCents)}
                onChange={(e) =>
                  setGlobalInputCents(digitsToCents(e.target.value))
                }
                autoFocus
                className="flex-1 min-w-[180px] h-11 px-4 rounded-DEFAULT bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-title text-title-lg tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
              />

              <button
                type="submit"
                disabled={isSavingGlobal}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>{isSavingGlobal ? "Salvando..." : "Salvar meta"}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsEditingGlobal(false)}
                className="inline-flex items-center justify-center px-gutter-md h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant transition-editorial hover:opacity-85"
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : globalLimit > 0 ? (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-end justify-between gap-gutter-md">
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Consumido em {monthLabel}
                </span>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                    <SensitiveValue>
                      {formatCurrency(totalMonthSpent)}
                    </SensitiveValue>
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    de{" "}
                    <SensitiveValue>
                      {formatCurrency(globalLimit)}
                    </SensitiveValue>
                  </span>
                </div>
              </div>

              <span
                className={`inline-flex items-center px-gutter-md py-1 rounded-full font-label text-label-sm ${getGoalBadgeClass(
                  globalMetrics.tone
                )}`}
              >
                {globalMetrics.statusLabel}
              </span>
            </div>

            <GoalProgressBar
              spent={totalMonthSpent}
              limit={globalLimit}
              ariaLabel="Progresso da meta global mensal"
            />

            {/* Legenda sutil das faixas de cor */}
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
                Até 75%: no ritmo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#C68B3C] dark:bg-[#E5B567]" />
                75% a 95%: atenção
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-burnt-terracotta dark:bg-dark-tertiary" />
                Acima de 95%: limite
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-lg p-gutter-lg bg-light-surface dark:bg-dark-surface-container-lowest border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-title-md">
                Nenhuma meta global definida ainda
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Defina um teto mensal (ex.: R$ 800,00) para acompanhar seu
                progresso na Home e nos alertas do simulador.
              </span>
            </div>
            <button
              type="button"
              onClick={startEditGlobal}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shrink-0 transition-editorial hover:opacity-95"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Criar meta global</span>
            </button>
          </div>
        )}
      </article>

      {/* Card 2: Metas Individuais por Categoria */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-display text-headline-md leading-tight">
              Metas por Categoria
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Limites individuais mensais para as categorias que você quer
              acompanhar de perto
            </span>
          </div>

          {sumCategoryGoals > 0 && (
            <div className="rounded-full px-gutter-md py-1 bg-light-surface-container dark:bg-dark-surface-container-high font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Soma das metas:{" "}
              <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                <SensitiveValue>
                  {formatCurrency(sumCategoryGoals)}
                </SensitiveValue>
              </strong>
            </div>
          )}
        </div>

        {/* Lista de categorias com meta ativa */}
        {categoriesWithGoal.length > 0 ? (
          <ul className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {categoriesWithGoal.map(({ category, limit, spent }) => {
              const Icon = getCategoryIcon(category.icon);
              const metrics = getGoalMetrics(spent, limit);
              const isEditing = editingCategoryId === category.id;
              const isSaving = savingCategoryId === category.id;

              return (
                <li
                  key={category.id}
                  className="py-gutter-md first:pt-0 last:pb-0 flex flex-col gap-gutter-sm"
                >
                  <div className="flex items-center justify-between gap-gutter-md">
                    <div className="flex items-center gap-gutter-md min-w-0">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${category.color}1F`,
                          color: category.color,
                        }}
                      >
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      </div>

                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-title text-title-md truncate">
                            {category.name}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] leading-none ${getGoalBadgeClass(
                              metrics.tone
                            )}`}
                          >
                            {metrics.statusLabel}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          <SensitiveValue>{formatCurrency(spent)}</SensitiveValue>{" "}
                          de{" "}
                          <SensitiveValue>{formatCurrency(limit)}</SensitiveValue>
                        </span>
                      </div>
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditCategory(category.id, limit)}
                          aria-label={`Editar meta de ${category.name}`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            void handleRemoveCategoryGoal(category.id)
                          }
                          aria-label={`Remover meta de ${category.name}`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-tertiary-container dark:hover:bg-dark-tertiary-container hover:text-burnt-terracotta dark:hover:text-dark-tertiary transition-editorial disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Valor da meta mensal para ${category.name}`}
                        value={centsToFormattedBRL(categoryInputCents)}
                        onChange={(e) =>
                          setCategoryInputCents(digitsToCents(e.target.value))
                        }
                        autoFocus
                        className="flex-1 min-w-[150px] h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-title text-title-md tabular-nums focus:outline-none focus:border-light-primary"
                      />
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveCategoryGoal(category.id)}
                        className="inline-flex items-center gap-1 px-gutter-md h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm transition-editorial hover:opacity-95 disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>{isSaving ? "Salvando..." : "Salvar"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCategoryId(null)}
                        className="px-gutter-md h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <GoalProgressBar
                      spent={spent}
                      limit={limit}
                      compact
                      ariaLabel={`Progresso da meta de ${category.name}`}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Nenhuma meta por categoria configurada ainda. Toque em uma das
            categorias abaixo para definir um teto mensal.
          </p>
        )}

        {/* Categorias disponiveis para adicionar meta */}
        {categoriesWithoutGoal.length > 0 && (
          <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-md">
            <span className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Adicionar meta para outra categoria
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              {categoriesWithoutGoal.map(({ category, spent }) => {
                const Icon = getCategoryIcon(category.icon);
                const isEditing = editingCategoryId === category.id;
                const isSaving = savingCategoryId === category.id;

                if (isEditing) {
                  return (
                    <div
                      key={category.id}
                      className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-primary/40 dark:border-dark-primary/40 flex flex-col gap-gutter-sm"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${category.color}1F`,
                              color: category.color,
                            }}
                          >
                            <Icon className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                          <span className="font-title text-title-md truncate">
                            {category.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingCategoryId(null)}
                          aria-label="Cancelar"
                          className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </div>

                      <div className="flex items-center gap-gutter-xs">
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={`Meta mensal para ${category.name}`}
                          value={centsToFormattedBRL(categoryInputCents)}
                          onChange={(e) =>
                            setCategoryInputCents(digitsToCents(e.target.value))
                          }
                          autoFocus
                          className="flex-1 min-w-0 h-9 px-3 rounded-DEFAULT bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-title text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                        />
                        <button
                          type="button"
                          disabled={isSaving || categoryInputCents <= 0}
                          onClick={() =>
                            void handleSaveCategoryGoal(category.id)
                          }
                          className="inline-flex items-center gap-1 px-3 h-9 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm disabled:opacity-50 shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{isSaving ? "..." : "Salvar"}</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => startEditCategory(category.id, 0)}
                    className="rounded-lg px-gutter-md py-gutter-sm bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/40 dark:hover:border-dark-primary/40 flex items-center justify-between gap-gutter-sm text-left transition-editorial"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${category.color}1F`,
                          color: category.color,
                        }}
                      >
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-body text-body-md font-medium truncate">
                          {category.name}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {spent > 0 ? (
                            <>
                              Gasto no mês:{" "}
                              <SensitiveValue>
                                {formatCurrency(spent)}
                              </SensitiveValue>
                            </>
                          ) : (
                            "Sem gastos neste mês"
                          )}
                        </span>
                      </div>
                    </div>
                    <Plus
                      className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                      strokeWidth={1.5}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
