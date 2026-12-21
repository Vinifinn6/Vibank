"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  ChevronRight,
  CreditCard,
  Eye,
  HandCoins,
  LogOut,
  Monitor,
  Moon,
  Palette,
  SlidersHorizontal,
  Sun,
  Tags,
  Target,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { AvatarCropModal } from "@/components/settings/avatar-crop-modal";
import { InstallPwaCard } from "@/components/settings/install-pwa-card";
import { NotificationsSettingsCard } from "@/components/settings/notifications-settings-card";
import {
  extractStoragePathFromPublicUrl,
  type CompressedAvatarResult,
} from "@/lib/avatar-crop";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  getInitials,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { ThemePreference } from "@/types/database";

interface SettingsPanelProps {
  userEmail: string;
  initialMonthlyGoal?: number;
  initialGlobalBudgetId?: string | null;
}

const THEME_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    id: "light",
    label: "Claro Aconchegante",
    description: "Linho quente",
    icon: Sun,
  },
  {
    id: "dark",
    label: "Escuro Expresso",
    description: "Café expresso",
    icon: Moon,
  },
  {
    id: "system",
    label: "Automático",
    description: "Do sistema",
    icon: Monitor,
  },
];

export function SettingsPanel({
  userEmail,
  initialMonthlyGoal = 0,
  initialGlobalBudgetId = null,
}: SettingsPanelProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    profile,
    setProfile,
    cards,
    categories,
    accounts,
    theme,
    themePreference,
    setThemePreference,
    privacyMode,
    togglePrivacyMode,
  } = useAppPreferences();

  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [enableIncomeBalance, setEnableIncomeBalance] = useState(
    profile?.enable_income_balance ?? false
  );
  const [enableReceivables, setEnableReceivables] = useState(
    profile?.enable_receivables ?? false
  );
  const [monthlyGoalCents, setMonthlyGoalCents] = useState(
    numberToCents(initialMonthlyGoal)
  );
  const [globalBudgetId, setGlobalBudgetId] = useState<string | null>(
    initialGlobalBudgetId
  );

  // Estado do editor de foto (crop + zoom + compressao)
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);

  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  const [savingModuleField, setSavingModuleField] = useState<
    "enable_income_balance" | "enable_receivables" | null
  >(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setEnableIncomeBalance(Boolean(profile.enable_income_balance));
      setEnableReceivables(Boolean(profile.enable_receivables));
    }
  }, [profile]);

  useEffect(() => {
    return () => {
      if (cropImageSrc) {
        URL.revokeObjectURL(cropImageSrc);
      }
    };
  }, [cropImageSrc]);

  const initials = getInitials(fullName || profile?.full_name, userEmail);

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile?.id) return;

    const trimmed = fullName.trim();
    if (!trimmed) {
      setFeedback({ type: "error", text: "Informe seu nome antes de salvar." });
      return;
    }

    setIsSavingProfile(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: trimmed })
        .eq("id", profile.id);

      if (error) throw error;

      setProfile((prev) => (prev ? { ...prev, full_name: trimmed } : prev));
      setFeedback({
        type: "success",
        text: "Nome de exibição atualizado na saudação e para novos cartões.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível salvar seu nome agora. Tente novamente.",
      });
    } finally {
      setIsSavingProfile(false);
    }
  }

  function handleSelectAvatarFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !profile?.id) return;

    setFeedback(null);

    if (!file.type.startsWith("image/")) {
      setFeedback({
        type: "error",
        text: "Selecione um arquivo de imagem (JPG, PNG ou WEBP).",
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "A imagem original excede 15 MB. Escolha uma foto menor.",
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (cropImageSrc) {
      URL.revokeObjectURL(cropImageSrc);
    }

    const objectUrl = URL.createObjectURL(file);
    setCropImageSrc(objectUrl);
    setIsCropModalOpen(true);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleCloseCropModal() {
    setIsCropModalOpen(false);
    if (cropImageSrc) {
      URL.revokeObjectURL(cropImageSrc);
      setCropImageSrc(null);
    }
  }

  async function cleanupPreviousAvatars(
    userId: string,
    previousAvatarUrl: string | null | undefined,
    keepFilePath?: string
  ) {
    try {
      const supabase = createClient();
      const pathsToRemove = new Set<string>();

      const extracted = extractStoragePathFromPublicUrl(
        previousAvatarUrl,
        "avatars"
      );
      if (extracted && extracted !== keepFilePath) {
        pathsToRemove.add(extracted);
      }

      const { data: listed } = await supabase.storage
        .from("avatars")
        .list(userId, { limit: 20 });

      if (listed && listed.length > 0) {
        for (const item of listed) {
          if (!item.name) continue;
          const candidatePath = `${userId}/${item.name}`;
          if (candidatePath !== keepFilePath) {
            pathsToRemove.add(candidatePath);
          }
        }
      }

      if (pathsToRemove.size > 0) {
        await supabase.storage
          .from("avatars")
          .remove(Array.from(pathsToRemove));
      }
    } catch {
      // Nao interrompe o fluxo caso a limpeza encontre politica pendente
    }
  }

  async function handleConfirmCroppedAvatar(result: CompressedAvatarResult) {
    if (!profile?.id) return;

    setIsUploadingAvatar(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const previousUrl = profile.avatar_url;
      const newFilePath = `${profile.id}/avatar-${Date.now()}.${result.extension}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(newFilePath, result.blob, {
          upsert: true,
          contentType: result.mimeType,
          cacheControl: "3600",
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from("avatars")
        .getPublicUrl(newFilePath);

      const avatarUrl = `${publicData.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", profile.id);

      if (updateError) {
        await supabase.storage.from("avatars").remove([newFilePath]);
        throw updateError;
      }

      // Garante no maximo 1 arquivo armazenado por usuario no bucket avatars
      await cleanupPreviousAvatars(profile.id, previousUrl, newFilePath);

      const sizeKb = Math.max(1, Math.round(result.blob.size / 1024));
      setProfile((prev) => (prev ? { ...prev, avatar_url: avatarUrl } : prev));
      handleCloseCropModal();
      setFeedback({
        type: "success",
        text: `Foto de perfil atualizada (${result.width}x${result.height} px · ${sizeKb} KB).`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível enviar a foto. Confira as políticas do bucket 'avatars' no Supabase Storage.",
      });
      handleCloseCropModal();
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!profile?.id || !profile.avatar_url) return;

    setIsRemovingAvatar(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const previousUrl = profile.avatar_url;

      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", profile.id);

      if (error) throw error;

      await cleanupPreviousAvatars(profile.id, previousUrl);

      setProfile((prev) => (prev ? { ...prev, avatar_url: null } : prev));
      setFeedback({
        type: "success",
        text: "Foto de perfil removida da conta e do armazenamento.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível remover a foto agora. Tente novamente.",
      });
    } finally {
      setIsRemovingAvatar(false);
    }
  }

  async function handleToggleModule(
    field: "enable_income_balance" | "enable_receivables",
    nextValue: boolean
  ) {
    if (!profile?.id || savingModuleField) return;

    setSavingModuleField(field);
    setFeedback(null);

    if (field === "enable_income_balance") {
      setEnableIncomeBalance(nextValue);
    } else {
      setEnableReceivables(nextValue);
    }

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ [field]: nextValue })
        .eq("id", profile.id);

      if (error) throw error;

      setProfile((prev) => (prev ? { ...prev, [field]: nextValue } : prev));
      setFeedback({
        type: "success",
        text:
          field === "enable_income_balance"
            ? nextValue
              ? "Módulo 'Saldo, Contas e Receitas' ativado."
              : "Módulo 'Saldo, Contas e Receitas' ocultado da interface."
            : nextValue
              ? "Módulo 'Dinheiro a Receber' ativado."
              : "Módulo 'Dinheiro a Receber' ocultado da interface.",
      });
      router.refresh();
    } catch {
      if (field === "enable_income_balance") {
        setEnableIncomeBalance(!nextValue);
      } else {
        setEnableReceivables(!nextValue);
      }
      setFeedback({
        type: "error",
        text: "Não foi possível salvar a preferência do recurso.",
      });
    } finally {
      setSavingModuleField(null);
    }
  }

  async function handleSaveMonthlyGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile?.id) return;

    setIsSavingGoal(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const amount = centsToNumber(monthlyGoalCents);

      if (globalBudgetId) {
        const { error } = await supabase
          .from("budgets")
          .update({ amount })
          .eq("id", globalBudgetId)
          .eq("user_id", profile.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("budgets")
          .insert({
            user_id: profile.id,
            category_id: null,
            is_global: true,
            amount,
            month: null,
            year: null,
          })
          .select("id")
          .single();
        if (error) throw error;
        setGlobalBudgetId((data as { id: string }).id);
      }

      setFeedback({
        type: "success",
        text: "Meta mensal atualizada. Ela já é usada na Home, Relatórios e Simulador.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível salvar a meta mensal agora.",
      });
    } finally {
      setIsSavingGoal(false);
    }
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="flex flex-col gap-section">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
        {/* Coluna Esquerda: Perfil + Organizacao Pessoal */}
        <div className="lg:col-span-6 flex flex-col gap-gutter-xl">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-xl">
            <div className="flex items-center gap-gutter-sm">
              <User
                className="w-4 h-4 text-light-primary dark:text-dark-primary"
                strokeWidth={1.5}
              />
              <h2 className="font-display text-headline-md">Seu Perfil</h2>
            </div>

            {/* Foto de Perfil com editor de recorte circular e compressao */}
            <div className="flex items-center gap-gutter-lg">
              <button
                type="button"
                disabled={isUploadingAvatar || isRemovingAvatar}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Escolher e ajustar nova foto de perfil"
                className="relative group shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
              >
                {profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar_url}
                    alt="Sua foto de perfil"
                    className="w-20 h-20 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center">
                    <span className="font-label text-title-lg text-light-on-secondary-container dark:text-dark-on-secondary-container">
                      {initials}
                    </span>
                  </div>
                )}

                <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-2 border-light-surface-container-lowest dark:border-dark-surface-container flex items-center justify-center shadow-xs transition-editorial group-hover:scale-105">
                  <Camera className="w-3.5 h-3.5" strokeWidth={1.5} />
                </span>
              </button>

              <div className="flex flex-col gap-gutter-xs min-w-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleSelectAvatarFile}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <button
                    type="button"
                    disabled={isUploadingAvatar || isRemovingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg transition-editorial hover:opacity-90 disabled:opacity-60"
                  >
                    <Camera className="w-4 h-4" strokeWidth={1.5} />
                    <span>
                      {isUploadingAvatar
                        ? "Enviando..."
                        : profile?.avatar_url
                          ? "Trocar foto"
                          : "Adicionar foto"}
                    </span>
                  </button>

                  {profile?.avatar_url && (
                    <button
                      type="button"
                      disabled={isRemovingAvatar || isUploadingAvatar}
                      onClick={() => void handleRemoveAvatar()}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-burnt-terracotta dark:hover:text-dark-tertiary font-label text-label-sm transition-editorial disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>
                        {isRemovingAvatar ? "Removendo..." : "Remover"}
                      </span>
                    </button>
                  )}
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Recorte circular e zoom integrados · otimizada em até 400x400 px
                </span>
              </div>
            </div>

            <form
              onSubmit={handleSaveName}
              className="flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="settings-name"
                  className="font-label text-label-lg"
                >
                  Nome de exibição
                </label>
                <input
                  id="settings-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Como você gostaria de ser chamado"
                  className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                />
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Aparece na saudação da Home e como titular padrão ao criar
                  novos cartões.
                </span>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg">
                  E-mail da conta
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {userEmail}
                </span>
              </div>

              <button
                type="submit"
                disabled={isSavingProfile}
                className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-xs self-start px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  {isSavingProfile ? "Salvando..." : "Salvar perfil"}
                </span>
              </button>
            </form>
          </article>

          {/* Organizacao Pessoal: Categorias, Cartoes e Meta Global */}
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md">
            <h2 className="font-display text-headline-md">
              Organização Pessoal
            </h2>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <Link
                href="/ajustes/categorias"
                className="py-gutter-md flex items-center justify-between gap-gutter-md group transition-editorial hover:opacity-85"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                    <Tags className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md">
                      Gerenciar Categorias
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {categories.length} categorias personalizáveis (ícones e
                      cores)
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                  strokeWidth={1.5}
                />
              </Link>

              <Link
                href="/cartoes"
                className="py-gutter-md flex items-center justify-between gap-gutter-md group transition-editorial hover:opacity-85"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <div className="w-10 h-10 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md">
                      Estúdio de Cartões
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {cards.length}{" "}
                      {cards.length === 1
                        ? "cartão cadastrado"
                        : "cartões cadastrados"}
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                  strokeWidth={1.5}
                />
              </Link>

              <form
                onSubmit={handleSaveMonthlyGoal}
                className="pt-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center gap-gutter-xs">
                  <Target
                    className="w-4 h-4 text-light-primary dark:text-dark-primary"
                    strokeWidth={1.5}
                  />
                  <label
                    htmlFor="settings-monthly-goal"
                    className="font-title text-title-md"
                  >
                    Meta mensal de gastos
                  </label>
                </div>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Referência usada na barra da Home, nos Relatórios e no
                  simulador &ldquo;Posso Comprar Isso?&rdquo;.
                </span>
                <div className="flex items-center gap-gutter-sm pt-1">
                  <input
                    id="settings-monthly-goal"
                    type="text"
                    inputMode="numeric"
                    value={centsToFormattedBRL(monthlyGoalCents)}
                    onChange={(e) =>
                      setMonthlyGoalCents(digitsToCents(e.target.value))
                    }
                    className="flex-1 min-w-0 h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary"
                  />
                  <button
                    type="submit"
                    disabled={isSavingGoal}
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60 shrink-0"
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                    <span>{isSavingGoal ? "Salvando..." : "Salvar"}</span>
                  </button>
                </div>
              </form>
            </div>
          </article>

          {/* Guia discreto: Instalar no celular (PWA Android & iOS) */}
          <InstallPwaCard />
        </div>

        {/* Coluna Direita: Central de Modulos Opcionais + Aparencia e Privacidade */}
        <div className="lg:col-span-6 flex flex-col gap-gutter-xl">
          {/* Central de Modulos Opcionais: Personalizar Recursos */}
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-gutter-sm">
                <SlidersHorizontal
                  className="w-4 h-4 text-light-primary dark:text-dark-primary"
                  strokeWidth={1.5}
                />
                <h2 className="font-display text-headline-md">
                  Personalizar Recursos
                </h2>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ligue apenas os módulos que você usa. Quando desligados, ficam
                completamente ocultos para manter sua interface leve e calma.
              </p>
            </div>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {/* Modulo 1: Saldo, Contas e Receitas */}
              <div className="py-gutter-md first:pt-0 flex flex-col gap-gutter-md">
                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex items-start gap-gutter-md min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-editorial ${
                        enableIncomeBalance
                          ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                          : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      }`}
                    >
                      <Wallet className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-title text-title-md">
                        Saldo, Contas e Receitas
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Cadastre contas bancárias ou carteira com saldo inicial,
                        registre receitas no botão + e veja o comparativo
                        Entradas vs Saídas nos Relatórios.
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enableIncomeBalance}
                    aria-label="Ativar módulo Saldo, Contas e Receitas"
                    disabled={savingModuleField === "enable_income_balance"}
                    onClick={() =>
                      void handleToggleModule(
                        "enable_income_balance",
                        !enableIncomeBalance
                      )
                    }
                    className={`relative w-12 h-7 rounded-full transition-editorial shrink-0 mt-0.5 disabled:opacity-60 ${
                      enableIncomeBalance
                        ? "bg-light-primary dark:bg-dark-primary"
                        : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                        enableIncomeBalance ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {enableIncomeBalance && (
                  <Link
                    href="/contas"
                    className="sm:ml-13 inline-flex items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/40 dark:hover:border-dark-primary/40 transition-editorial"
                  >
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      Gerenciar contas bancárias e carteira (
                      {accounts.length}{" "}
                      {accounts.length === 1 ? "conta" : "contas"})
                    </span>
                    <ChevronRight
                      className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                      strokeWidth={1.5}
                    />
                  </Link>
                )}
              </div>

              {/* Modulo 2: Dinheiro a Receber / Divisao de Contas */}
              <div className="py-gutter-md last:pb-0 flex flex-col gap-gutter-md">
                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex items-start gap-gutter-md min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-editorial ${
                        enableReceivables
                          ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                          : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      }`}
                    >
                      <HandCoins className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="font-title text-title-md">
                        Dinheiro a Receber / Divisão de Contas
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Anote valores que amigos ou familiares devem a você
                        (como rachas ou assinaturas recorrentes) e marque como
                        recebido com 1 clique.
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enableReceivables}
                    aria-label="Ativar módulo Dinheiro a Receber"
                    disabled={savingModuleField === "enable_receivables"}
                    onClick={() =>
                      void handleToggleModule(
                        "enable_receivables",
                        !enableReceivables
                      )
                    }
                    className={`relative w-12 h-7 rounded-full transition-editorial shrink-0 mt-0.5 disabled:opacity-60 ${
                      enableReceivables
                        ? "bg-light-primary dark:bg-dark-primary"
                        : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                        enableReceivables ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {enableReceivables && (
                  <Link
                    href="/receber"
                    className="sm:ml-13 inline-flex items-center justify-between gap-gutter-sm px-gutter-md py-2 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/40 dark:hover:border-dark-primary/40 transition-editorial"
                  >
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      Abrir painel de Dinheiro a Receber
                    </span>
                    <ChevronRight
                      className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
                      strokeWidth={1.5}
                    />
                  </Link>
                )}
              </div>
            </div>
          </article>

          {/* Notificacoes e Lembretes (Central In-App + Web Push PWA) */}
          <NotificationsSettingsCard />

          {/* Aparencia e Privacidade */}
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-xl">
            <div className="flex items-center gap-gutter-sm">
              <Palette
                className="w-4 h-4 text-light-primary dark:text-dark-primary"
                strokeWidth={1.5}
              />
              <h2 className="font-display text-headline-md">
                Aparência e Privacidade
              </h2>
            </div>

            {/* Seletor de Tema: Claro Aconchegante / Escuro Expresso / Automatico do Sistema */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-lg">Tema visual</span>
                {themePreference === "system" && (
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Sistema agora:{" "}
                    {theme === "dark" ? "Escuro" : "Claro"}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                {THEME_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const active = themePreference === option.id;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setThemePreference(option.id)}
                      aria-pressed={active}
                      className={`flex flex-col items-start gap-1.5 p-gutter-md rounded-DEFAULT border text-left transition-editorial ${
                        active
                          ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/45 dark:border-dark-primary/45 text-light-on-primary-container dark:text-dark-on-primary-container"
                          : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                      }`}
                    >
                      <div className="w-full flex items-center justify-between">
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                        {active && (
                          <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                        )}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-label text-label-sm leading-snug">
                          {option.label}
                        </span>
                        <span
                          className={`font-body text-[11px] leading-snug ${
                            active
                              ? "opacity-80"
                              : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          }`}
                        >
                          {option.description}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modo Privacidade */}
            <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md flex items-center gap-gutter-xs">
                  <Eye
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    strokeWidth={1.5}
                  />
                  Modo Privacidade
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Aplica um desfoque suave sobre todos os valores monetários
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={privacyMode}
                aria-label="Ativar Modo Privacidade"
                onClick={togglePrivacyMode}
                className={`relative w-12 h-7 rounded-full transition-editorial shrink-0 ${
                  privacyMode
                    ? "bg-light-primary dark:bg-dark-primary"
                    : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                    privacyMode ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {/* Botao Sair */}
            <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg h-10 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container font-label text-label-lg transition-editorial hover:opacity-90 disabled:opacity-60"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.5} />
                <span>{isSigningOut ? "Saindo..." : "Sair da conta"}</span>
              </button>
            </div>
          </article>
        </div>
      </div>

      {/* Modal de Recorte Circular e Zoom da Foto de Perfil */}
      <AvatarCropModal
        imageSrc={cropImageSrc}
        isOpen={isCropModalOpen}
        isUploading={isUploadingAvatar}
        onCancel={handleCloseCropModal}
        onConfirm={handleConfirmCroppedAvatar}
      />
    </div>
  );
}
