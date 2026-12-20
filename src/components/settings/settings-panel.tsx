"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  ChevronRight,
  CreditCard,
  Eye,
  LogOut,
  Moon,
  SlidersHorizontal,
  Sun,
  Tags,
  Target,
  User,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import {
  centsToFormattedBRL,
  centsToNumber,
  digitsToCents,
  getInitials,
  numberToCents,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

interface SettingsPanelProps {
  userEmail: string;
  initialMonthlyGoal?: number;
  initialGlobalBudgetId?: string | null;
}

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
    theme,
    setTheme,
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
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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

      setProfile({ ...profile, full_name: trimmed });
      setFeedback({ type: "success", text: "Nome atualizado com sucesso." });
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

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !profile?.id) return;

    setFeedback(null);

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFeedback({
        type: "error",
        text: "Envie uma imagem JPG, PNG ou WEBP.",
      });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "A foto precisa ter no máximo 2 MB.",
      });
      return;
    }

    setIsUploadingAvatar(true);

    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const filePath = `${profile.id}/avatar.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true, contentType: file.type });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from("avatars")
        .getPublicUrl(filePath);

      const avatarUrl = `${publicData.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", profile.id);

      if (updateError) throw updateError;

      setProfile({ ...profile, avatar_url: avatarUrl });
      setFeedback({
        type: "success",
        text: "Foto de perfil atualizada com sucesso.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Não foi possível enviar a foto. Confira se o script SQL foi executado no Supabase.",
      });
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleToggleModule(
    field: "enable_income_balance" | "enable_receivables",
    nextValue: boolean
  ) {
    if (!profile?.id) return;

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
      setProfile({ ...profile, [field]: nextValue });
    } catch {
      if (field === "enable_income_balance") {
        setEnableIncomeBalance(!nextValue);
      } else {
        setEnableReceivables(!nextValue);
      }
      setFeedback({
        type: "error",
        text: "Não foi possível atualizar a preferência do módulo.",
      });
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
        text: "Meta mensal atualizada. Ela já é usada no simulador de compras.",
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
      {/* Coluna Esquerda: Perfil e Foto */}
      <div className="lg:col-span-6 flex flex-col gap-gutter-xl">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-xl">
          <div className="flex items-center gap-gutter-sm">
            <User className="w-4 h-4 text-light-primary dark:text-dark-primary" strokeWidth={1.5} />
            <h2 className="font-display text-headline-md">Seu Perfil</h2>
          </div>

          {feedback && (
            <div
              role="status"
              className={`rounded-md px-gutter-lg py-gutter-md font-body text-body-sm ${
                feedback.type === "success"
                  ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                  : "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Foto de Perfil (1 foto no bucket avatars) */}
          <div className="flex items-center gap-gutter-lg">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt="Sua foto de perfil"
                className="w-16 h-16 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0">
                <span className="font-label text-title-lg text-light-on-secondary-container dark:text-dark-on-secondary-container">
                  {initials}
                </span>
              </div>
            )}

            <div className="flex flex-col gap-gutter-xs">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-gutter-xs self-start px-gutter-lg py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg transition-editorial hover:opacity-90 disabled:opacity-60"
              >
                <Camera className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  {isUploadingAvatar ? "Enviando..." : "Alterar foto de perfil"}
                </span>
              </button>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                JPG, PNG ou WEBP até 2 MB
              </span>
            </div>
          </div>

          <form onSubmit={handleSaveName} className="flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="settings-name"
                className="font-label text-label-lg"
              >
                Nome exibido
              </label>
              <input
                id="settings-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome"
                className="w-full h-11 px-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg">E-mail da conta</span>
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
              <span>{isSavingProfile ? "Salvando..." : "Salvar perfil"}</span>
            </button>
          </form>
        </article>

        {/* Atalhos de Personalizacao: Categorias e Cartoes */}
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
                    {categories.length} categorias personalizáveis (ícones e cores)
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
                Referência usada pelo simulador &ldquo;Posso Comprar Isso?&rdquo;
                para avisar quando uma compra ultrapassar seu orçamento.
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
                  className="flex-1 h-10 px-3 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md tabular-nums focus:outline-none focus:border-light-primary"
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
      </div>

      {/* Coluna Direita: Aparencia, Privacidade e Modulos Opcionais */}
      <div className="lg:col-span-6 flex flex-col gap-gutter-xl">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-xl">
          <div className="flex items-center gap-gutter-sm">
            <SlidersHorizontal
              className="w-4 h-4 text-light-primary dark:text-dark-primary"
              strokeWidth={1.5}
            />
            <h2 className="font-display text-headline-md">
              Aparência e Módulos
            </h2>
          </div>

          {/* Seletor de Tema */}
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-lg">Tema visual</span>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`flex items-center justify-center gap-gutter-sm h-11 rounded-DEFAULT border font-label text-label-lg transition-editorial ${
                  theme === "light"
                    ? "bg-light-primary-container border-light-primary/40 text-light-on-primary-container"
                    : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                <Sun className="w-4 h-4" strokeWidth={1.5} />
                <span>Linho Claro</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`flex items-center justify-center gap-gutter-sm h-11 rounded-DEFAULT border font-label text-label-lg transition-editorial ${
                  theme === "dark"
                    ? "bg-dark-primary-container border-dark-primary/40 text-dark-on-primary-container"
                    : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                }`}
              >
                <Moon className="w-4 h-4" strokeWidth={1.5} />
                <span>Expresso Escuro</span>
              </button>
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="py-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md flex items-center gap-gutter-xs">
                  <Eye className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant" strokeWidth={1.5} />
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

            <div className="py-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md">
                  Receitas e Saldo em Contas
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Módulo opcional para acompanhar saldo de contas e entradas
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enableIncomeBalance}
                onClick={() =>
                  void handleToggleModule(
                    "enable_income_balance",
                    !enableIncomeBalance
                  )
                }
                className={`relative w-12 h-7 rounded-full transition-editorial shrink-0 ${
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

            <div className="py-gutter-md flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md">
                  Dinheiro a Receber
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Módulo opcional para controlar valores que pessoas devem a você
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enableReceivables}
                onClick={() =>
                  void handleToggleModule(
                    "enable_receivables",
                    !enableReceivables
                  )
                }
                className={`relative w-12 h-7 rounded-full transition-editorial shrink-0 ${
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
  );
}
