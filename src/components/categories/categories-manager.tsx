"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Palette,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import {
  CATEGORY_COZY_COLORS,
  CATEGORY_ICON_OPTIONS,
  getCategoryIcon,
  type CategoryIconOption,
} from "@/lib/category-icons";
import { createClient } from "@/lib/supabase/client";
import type { Category } from "@/types/database";

const ICON_GROUPS: Array<"Todos" | CategoryIconOption["group"]> = [
  "Todos",
  "Casa",
  "Alimentação",
  "Mobilidade",
  "Saúde & Cuidado",
  "Lazer & Cultura",
  "Compras & Estilo",
  "Trabalho & Finanças",
];

export function CategoriesManager() {
  const router = useRouter();
  const { categories, setCategories, profile } = useAppPreferences();

  const [activeTab, setActiveTab] = useState<"expense" | "income">("expense");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [iconId, setIconId] = useState("tag");
  const [color, setColor] = useState("#4E6E58");
  const [iconSearch, setIconSearch] = useState("");
  const [iconGroup, setIconGroup] = useState<
    "Todos" | CategoryIconOption["group"]
  >("Todos");

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const filteredCategories = useMemo(
    () =>
      categories
        .filter((item) => item.type === activeTab)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [categories, activeTab]
  );

  const filteredIcons = useMemo(() => {
    const query = iconSearch.trim().toLowerCase();
    return CATEGORY_ICON_OPTIONS.filter((option) => {
      const matchesGroup = iconGroup === "Todos" || option.group === iconGroup;
      if (!matchesGroup) return false;
      if (!query) return true;
      return (
        option.label.toLowerCase().includes(query) ||
        option.group.toLowerCase().includes(query) ||
        option.id.toLowerCase().includes(query)
      );
    });
  }, [iconSearch, iconGroup]);

  function openNewModal() {
    setEditingCategory(null);
    setName("");
    setType(activeTab);
    setIconId("tag");
    setColor(activeTab === "income" ? "#4E6E58" : "#C49A6C");
    setIconSearch("");
    setIconGroup("Todos");
    setConfirmDelete(false);
    setErrorMessage(null);
    setIsModalOpen(true);
  }

  function openEditModal(category: Category) {
    setEditingCategory(category);
    setName(category.name);
    setType(category.type);
    setIconId(category.icon || "tag");
    setColor(category.color || "#4E6E58");
    setIconSearch("");
    setIconGroup("Todos");
    setConfirmDelete(false);
    setErrorMessage(null);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingCategory(null);
    setConfirmDelete(false);
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMessage("Digite um nome para a categoria.");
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

      if (editingCategory) {
        const { data, error } = await supabase
          .from("categories")
          .update({
            name: trimmed,
            icon: iconId,
            color,
            type,
          })
          .eq("id", editingCategory.id)
          .eq("user_id", user.id)
          .select("*")
          .single();

        if (error) throw error;

        const updated = data as Category;
        setCategories((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      } else {
        const { data, error } = await supabase
          .from("categories")
          .insert({
            user_id: user.id,
            name: trimmed,
            icon: iconId,
            color,
            type,
          })
          .select("*")
          .single();

        if (error) throw error;

        const created = data as Category;
        setCategories((prev) => [...prev, created]);
      }

      setActiveTab(type);
      router.refresh();
      closeModal();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a categoria agora."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingCategory) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", editingCategory.id);

      if (error) throw error;

      setCategories((prev) =>
        prev.filter((item) => item.id !== editingCategory.id)
      );
      router.refresh();
      closeModal();
    } catch {
      setErrorMessage("Não foi possível excluir a categoria agora.");
    } finally {
      setIsDeleting(false);
    }
  }

  const PreviewIcon = getCategoryIcon(iconId);
  const expenseCount = categories.filter((c) => c.type === "expense").length;
  const incomeCount = categories.filter((c) => c.type === "income").length;

  return (
    <div className="flex flex-col gap-section">
      {/* Cabecalho contextual */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md min-w-0">
          <Link
            href="/ajustes"
            aria-label="Voltar para ajustes"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high shrink-0"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          </Link>
          <div className="flex flex-col min-w-0">
            <h2 className="font-display text-headline-md leading-tight">
              Suas Categorias
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Crie, renomeie, troque ícones e cores livremente
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          <span>Nova categoria</span>
        </button>
      </div>

      {/* Abas Despesas / Receitas */}
      <div
        role="tablist"
        aria-label="Tipo de categoria"
        className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant max-w-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "expense"}
          onClick={() => setActiveTab("expense")}
          className={`py-2 px-gutter-md rounded-full font-label text-label-lg transition-editorial tabular-nums ${
            activeTab === "expense"
              ? "bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-xs"
              : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          }`}
        >
          Despesas ({expenseCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "income"}
          onClick={() => setActiveTab("income")}
          className={`py-2 px-gutter-md rounded-full font-label text-label-lg transition-editorial tabular-nums ${
            activeTab === "income"
              ? "bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-xs"
              : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          }`}
        >
          Receitas ({incomeCount})
        </button>
      </div>

      {activeTab === "income" && !profile?.enable_income_balance && (
        <div className="rounded-md px-gutter-lg py-gutter-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-body text-body-sm">
          Você já pode organizar suas categorias de receita aqui. Para registrar
          entradas no botão +, ative o módulo &ldquo;Receitas e Saldo em
          Contas&rdquo; na tela de Ajustes.
        </div>
      )}

      {/* Grade de categorias */}
      {filteredCategories.length === 0 ? (
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] text-center flex flex-col items-center gap-gutter-md py-10">
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Nenhuma categoria cadastrada nesta aba ainda.
          </p>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Criar categoria</span>
          </button>
        </article>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          {filteredCategories.map((category) => {
            const Icon = getCategoryIcon(category.icon);

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => openEditModal(category)}
                className="group bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex items-center justify-between gap-gutter-md text-left transition-editorial hover:border-light-primary/40 dark:hover:border-dark-primary/40"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${category.color}1F`,
                      color: category.color,
                    }}
                  >
                    <Icon className="w-5 h-5" strokeWidth={1.5} />
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {category.name}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: category.color }}
                      />
                      <span>Toque para editar</span>
                    </span>
                  </div>
                </div>

                <span className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant group-hover:text-light-on-surface dark:group-hover:text-dark-on-surface shrink-0 transition-editorial">
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Modal Editor de Categoria */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-modal-title"
          className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
          onClick={closeModal}
        >
          <div
            className="w-full sm:max-w-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] max-h-[92dvh] flex flex-col overflow-hidden sheet-safe"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecalho */}
            <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant shrink-0">
              <div className="flex items-center gap-gutter-md min-w-0">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                  style={{
                    backgroundColor: `${color}22`,
                    color,
                  }}
                >
                  <PreviewIcon className="w-5 h-5" strokeWidth={1.5} />
                </div>
                <div className="flex flex-col min-w-0">
                  <h3
                    id="category-modal-title"
                    className="font-display text-headline-md leading-tight truncate"
                  >
                    {editingCategory ? "Editar Categoria" : "Nova Categoria"}
                  </h3>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {name.trim() || "Prévia em tempo real"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Fechar editor de categoria"
                className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl"
            >
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-md px-gutter-lg py-gutter-md bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-body text-body-sm"
                >
                  {errorMessage}
                </div>
              )}

              {/* Nome e Tipo */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
                <div className="sm:col-span-7 flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="category-name"
                    className="font-label text-label-lg"
                  >
                    Nome da categoria *
                  </label>
                  <input
                    id="category-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Café & Padaria"
                    className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                  />
                </div>

                <div className="sm:col-span-5 flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg">Tipo</span>
                  <div className="grid grid-cols-2 gap-gutter-xs p-1 h-11 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant">
                    <button
                      type="button"
                      onClick={() => setType("expense")}
                      className={`rounded-sm font-label text-label-sm transition-editorial ${
                        type === "expense"
                          ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                          : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      }`}
                    >
                      Despesa
                    </button>
                    <button
                      type="button"
                      onClick={() => setType("income")}
                      className={`rounded-sm font-label text-label-sm transition-editorial ${
                        type === "income"
                          ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                          : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      }`}
                    >
                      Receita
                    </button>
                  </div>
                </div>
              </div>

              {/* Seletor de Cores Cozy + Cor Livre */}
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-lg">Cor</span>
                  <label className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant cursor-pointer">
                    <Palette className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span className="font-label text-label-sm tabular-nums uppercase">
                      {color}
                    </span>
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      aria-label="Escolher cor livre"
                      className="w-5 h-5 rounded-full border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-gutter-sm">
                  {CATEGORY_COZY_COLORS.map((swatch) => {
                    const selected =
                      color.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.name}
                        aria-label={swatch.name}
                        onClick={() => setColor(swatch.hex)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-editorial ${
                          selected
                            ? "ring-2 ring-offset-2 ring-light-primary dark:ring-dark-primary dark:ring-offset-dark-surface-container scale-105"
                            : "hover:scale-105"
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && (
                          <Check
                            className="w-3.5 h-3.5 text-pure-off-white"
                            strokeWidth={2}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Seletor Visual de Icones Lucide (65 icones) */}
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-lg">
                    Ícone ({CATEGORY_ICON_OPTIONS.length} opções)
                  </span>
                  <div className="relative w-full sm:w-52">
                    <Search
                      className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.5}
                    />
                    <input
                      type="text"
                      value={iconSearch}
                      onChange={(e) => setIconSearch(e.target.value)}
                      placeholder="Buscar ícone..."
                      className="w-full h-9 pl-8 pr-3 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                    />
                  </div>
                </div>

                {/* Filtros de grupo */}
                <div className="flex gap-gutter-xs overflow-x-auto no-scrollbar pb-1">
                  {ICON_GROUPS.map((group) => {
                    const active = iconGroup === group;
                    return (
                      <button
                        key={group}
                        type="button"
                        onClick={() => setIconGroup(group)}
                        className={`shrink-0 px-gutter-md py-1 rounded-full font-label text-label-sm transition-editorial ${
                          active
                            ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                            : "bg-light-surface dark:bg-dark-surface-container-lowest text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                        }`}
                      >
                        {group}
                      </button>
                    );
                  })}
                </div>

                {/* Grade de icones */}
                <div className="grid grid-cols-5 sm:grid-cols-8 gap-gutter-xs max-h-52 overflow-y-auto p-gutter-sm rounded-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant">
                  {filteredIcons.map((option) => {
                    const Icon = option.icon;
                    const selected = iconId === option.id;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        title={option.label}
                        aria-label={option.label}
                        onClick={() => setIconId(option.id)}
                        className={`aspect-square rounded-DEFAULT flex items-center justify-center transition-editorial ${
                          selected
                            ? "ring-2 ring-light-primary dark:ring-dark-primary"
                            : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface"
                        }`}
                        style={
                          selected
                            ? { backgroundColor: `${color}22`, color }
                            : undefined
                        }
                      >
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    );
                  })}
                  {filteredIcons.length === 0 && (
                    <div className="col-span-full py-6 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Nenhum ícone encontrado para &ldquo;{iconSearch}&rdquo;.
                    </div>
                  )}
                </div>
              </div>

              {/* Acoes */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
                {editingCategory ? (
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
                          : "Excluir categoria"}
                    </span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={closeModal}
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
                        : editingCategory
                          ? "Salvar alterações"
                          : "Criar categoria"}
                    </span>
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
