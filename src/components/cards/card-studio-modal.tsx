"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Palette, Trash2, X } from "lucide-react";
import { PhysicalCard } from "@/components/cards/physical-card";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import {
  CARD_BRANDS,
  CARD_CUSTOM_SWATCHES,
  CARD_PRESETS,
  encodeBankStyle,
  getPresetById,
  parseBankStyle,
  type CardBrandId,
  type CardPresetId,
} from "@/lib/card-presets";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Card } from "@/types/database";

interface CardStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCard?: Card | null;
  onSaved?: (card: Card) => void;
  onDeleted?: (cardId: string) => void;
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function CardStudioModal({
  isOpen,
  onClose,
  editingCard = null,
  onSaved,
  onDeleted,
}: CardStudioModalProps) {
  const router = useRouter();
  const { profile, setCards } = useAppPreferences();

  const [name, setName] = useState("");
  const [holderName, setHolderName] = useState("");
  const [lastFourDigits, setLastFourDigits] = useState("");
  const [limitCents, setLimitCents] = useState(0);
  const [closingDay, setClosingDay] = useState(10);
  const [dueDay, setDueDay] = useState(17);
  const [presetId, setPresetId] = useState<CardPresetId>("nubank");
  const [brandId, setBrandId] = useState<CardBrandId>("mastercard");
  const [customColor, setCustomColor] = useState("#4A314D");
  const [customGradient, setCustomGradient] = useState("#331F36");

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setConfirmDelete(false);

    if (editingCard) {
      const parsed = parseBankStyle(editingCard.bank_style);
      const preset = getPresetById(parsed.presetId);
      setName(editingCard.name);
      setHolderName(editingCard.holder_name || profile?.full_name || "");
      setLastFourDigits(editingCard.last_four_digits ?? "");
      setLimitCents(numberToCents(Number(editingCard.credit_limit) || 0));
      setClosingDay(editingCard.closing_day);
      setDueDay(editingCard.due_day);
      setPresetId(parsed.presetId);
      setBrandId(parsed.brandId);
      setCustomColor(editingCard.custom_color || preset.primaryColor);
      setCustomGradient(editingCard.custom_gradient || preset.secondaryColor);
    } else {
      const defaultPreset = CARD_PRESETS[0];
      setName("");
      setHolderName(profile?.full_name || "");
      setLastFourDigits("");
      setLimitCents(0);
      setClosingDay(10);
      setDueDay(17);
      setPresetId(defaultPreset.id);
      setBrandId(defaultPreset.defaultBrand);
      setCustomColor(defaultPreset.primaryColor);
      setCustomGradient(defaultPreset.secondaryColor);
    }
  }, [isOpen, editingCard, profile?.full_name]);

  if (!isOpen) return null;

  function handleSelectPreset(nextPresetId: CardPresetId) {
    const preset = getPresetById(nextPresetId);
    setPresetId(nextPresetId);
    setCustomColor(preset.primaryColor);
    setCustomGradient(preset.secondaryColor);
    if (nextPresetId !== "custom") {
      setBrandId(preset.defaultBrand);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedName = name.trim();
    const trimmedHolder = holderName.trim();
    const cleanedDigits = lastFourDigits.replace(/\D/g, "").slice(0, 4);

    if (!trimmedName) {
      setErrorMessage("Informe o nome do cartão (ex: Nubank Principal).");
      return;
    }

    if (!trimmedHolder) {
      setErrorMessage("Informe o nome impresso no cartão.");
      return;
    }

    if (limitCents <= 0) {
      setErrorMessage("Informe o limite total do cartão.");
      return;
    }

    if (cleanedDigits && cleanedDigits.length < 4) {
      setErrorMessage("Os últimos dígitos devem ter exatamente 4 números (ou fique vazio).");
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

      const payload = {
        user_id: user.id,
        name: trimmedName,
        holder_name: trimmedHolder,
        last_four_digits: cleanedDigits || null,
        credit_limit: centsToNumber(limitCents),
        closing_day: closingDay,
        due_day: dueDay,
        bank_style: encodeBankStyle(presetId, brandId),
        custom_color: customColor,
        custom_gradient: customGradient,
        is_active: true,
      };

      if (editingCard) {
        const { data, error } = await supabase
          .from("cards")
          .update(payload)
          .eq("id", editingCard.id)
          .eq("user_id", user.id)
          .select("*")
          .single();

        if (error) throw error;
        const savedCard = data as Card;
        setCards((prev) =>
          prev.map((item) => (item.id === savedCard.id ? savedCard : item))
        );
        onSaved?.(savedCard);
      } else {
        const { data, error } = await supabase
          .from("cards")
          .insert(payload)
          .select("*")
          .single();

        if (error) throw error;
        const savedCard = data as Card;
        setCards((prev) => [...prev, savedCard]);
        onSaved?.(savedCard);
      }

      router.refresh();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o cartão agora. Tente novamente."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingCard) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("cards")
        .delete()
        .eq("id", editingCard.id);

      if (error) throw error;

      setCards((prev) => prev.filter((item) => item.id !== editingCard.id));
      onDeleted?.(editingCard.id);
      router.refresh();
      onClose();
    } catch {
      setErrorMessage("Não foi possível excluir o cartão agora. Tente novamente.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-studio-title"
      className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] max-h-[92dvh] flex flex-col overflow-hidden sheet-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecalho fixo */}
        <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant shrink-0">
          <div className="flex flex-col gap-0.5">
            <h2
              id="card-studio-title"
              className="font-display text-headline-md leading-tight"
            >
              {editingCard ? "Editar Cartão" : "Estúdio de Cartões"}
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Personalize o visual, limite e datas da sua fatura
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar estúdio de cartões"
            className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Conteudo rolavel */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl"
        >
          {/* Pre-visualizacao ao vivo do cartao fisico */}
          <div className="max-w-[360px] w-full mx-auto">
            <PhysicalCard
              name={name || "Seu Cartão"}
              holderName={holderName || profile?.full_name || "SEU NOME"}
              lastFourDigits={lastFourDigits}
              presetId={presetId}
              brandId={brandId}
              customColor={customColor}
              customGradient={customGradient}
              closingDay={closingDay}
              dueDay={dueDay}
              creditLimit={centsToNumber(limitCents)}
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-md px-gutter-lg py-gutter-md bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-body text-body-sm"
            >
              {errorMessage}
            </div>
          )}

          {/* Presets Visuais */}
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-lg">
              Estilo e acabamento
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
              {CARD_PRESETS.map((preset) => {
                const selected = presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`flex items-center gap-gutter-sm p-gutter-sm rounded-DEFAULT border text-left transition-editorial ${
                      selected
                        ? "border-light-primary dark:border-dark-primary bg-light-primary-container/60 dark:bg-dark-primary-container/50"
                        : "border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-lowest hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-full shrink-0 border border-deep-charcoal/10 flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, ${preset.primaryColor} 0%, ${preset.secondaryColor} 100%)`,
                      }}
                    >
                      {preset.id === "custom" ? (
                        <Palette
                          className="w-3.5 h-3.5 text-pure-off-white"
                          strokeWidth={1.5}
                        />
                      ) : selected ? (
                        <Check
                          className="w-3.5 h-3.5 text-pure-off-white"
                          strokeWidth={1.5}
                        />
                      ) : null}
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-lg truncate">
                        {preset.label}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {preset.subtitle}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controles de cor personalizada (exibidos ao escolher Personalizado) */}
          {presetId === "custom" && (
            <div className="rounded-md p-gutter-lg bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-lg">
                  Paleta editorial rápida
                </span>
                <div className="flex flex-wrap gap-gutter-sm">
                  {CARD_CUSTOM_SWATCHES.map((swatch) => {
                    const active =
                      customColor.toLowerCase() === swatch.primary.toLowerCase() &&
                      customGradient.toLowerCase() === swatch.secondary.toLowerCase();
                    return (
                      <button
                        key={swatch.name}
                        type="button"
                        title={swatch.name}
                        aria-label={swatch.name}
                        onClick={() => {
                          setCustomColor(swatch.primary);
                          setCustomGradient(swatch.secondary);
                        }}
                        className={`w-8 h-8 rounded-full border transition-editorial ${
                          active
                            ? "ring-2 ring-offset-2 ring-light-primary dark:ring-dark-primary dark:ring-offset-dark-surface-container-lowest scale-105"
                            : "border-deep-charcoal/15 hover:scale-105"
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${swatch.primary} 0%, ${swatch.secondary} 100%)`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
                <label className="flex items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded-DEFAULT bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant cursor-pointer">
                  <span className="font-label text-label-sm">Cor principal</span>
                  <input
                    type="color"
                    value={customColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                    className="w-7 h-7 rounded-full border-0 bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded-DEFAULT bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant cursor-pointer">
                  <span className="font-label text-label-sm">Tom do gradiente</span>
                  <input
                    type="color"
                    value={customGradient}
                    onChange={(e) => setCustomGradient(e.target.value)}
                    className="w-7 h-7 rounded-full border-0 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Dados obrigatorios do cartao */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="card-name" className="font-label text-label-lg">
                Nome do cartão *
              </label>
              <input
                id="card-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Nubank Principal"
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="card-holder" className="font-label text-label-lg">
                Nome impresso *
              </label>
              <input
                id="card-holder"
                type="text"
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="Ex: Maria Clara S."
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="card-limit" className="font-label text-label-lg">
                Limite total *
              </label>
              <input
                id="card-limit"
                type="text"
                inputMode="numeric"
                required
                value={centsToFormattedBRL(limitCents)}
                onChange={(e) => setLimitCents(digitsToCents(e.target.value))}
                placeholder="R$ 0,00"
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="card-digits" className="font-label text-label-lg">
                Últimos 4 dígitos{" "}
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  (opcional)
                </span>
              </label>
              <input
                id="card-digits"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={lastFourDigits}
                onChange={(e) =>
                  setLastFourDigits(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="4821"
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="card-closing-day"
                className="font-label text-label-lg"
              >
                Dia de fechamento da fatura *
              </label>
              <select
                id="card-closing-day"
                value={closingDay}
                onChange={(e) => setClosingDay(Number(e.target.value))}
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    Dia {String(day).padStart(2, "0")}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="card-due-day" className="font-label text-label-lg">
                Dia de vencimento da fatura *
              </label>
              <select
                id="card-due-day"
                value={dueDay}
                onChange={(e) => setDueDay(Number(e.target.value))}
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    Dia {String(day).padStart(2, "0")}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Bandeira discreta */}
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-lg">Bandeira discreta</span>
            <div className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-gutter-sm">
              {CARD_BRANDS.map((brand) => {
                const selected = brandId === brand.id;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() => setBrandId(brand.id)}
                    className={`h-10 rounded-DEFAULT border font-label text-label-sm transition-editorial ${
                      selected
                        ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/40 dark:border-dark-primary/40 text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                    }`}
                  >
                    {brand.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rodape de acoes */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
            {editingCard ? (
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
                      : "Excluir cartão"}
                </span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={onClose}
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
                    : editingCard
                      ? "Salvar alterações"
                      : "Salvar cartão"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
