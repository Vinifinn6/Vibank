"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "signup";

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Confira os dados e tente novamente.";
  }
  if (lower.includes("email not confirmed")) {
    return "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada ou desative a confirmação de e-mail nas configurações do Supabase.";
  }
  if (lower.includes("user already registered")) {
    return "Já existe uma conta cadastrada com este e-mail. Tente entrar na aba Entrar.";
  }
  if (lower.includes("password should be at least")) {
    return "A senha precisa ter pelo menos 6 caracteres.";
  }
  if (lower.includes("unable to validate email address") || lower.includes("invalid email")) {
    return "Digite um endereço de e-mail válido.";
  }
  if (lower.includes("rate limit")) {
    return "Muitas tentativas em pouco tempo. Aguarde um minuto e tente novamente.";
  }
  return "Não foi possível concluir agora. Verifique sua conexão e tente novamente.";
}

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  });

  function handleToggleTheme() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      window.localStorage.setItem("aureo-theme", nextDark ? "dark" : "light");
    } catch {
      // Ignora erro de storage
    }
  }

  function handleSwitchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (!trimmedEmail || !password) {
      setErrorMessage("Preencha seu e-mail e sua senha para continuar.");
      return;
    }

    if (mode === "signup" && !trimmedName) {
      setErrorMessage("Informe como gostaria de ser chamado.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Use uma senha com pelo menos 6 caracteres.");
      return;
    }

    setIsLoading(true);

    try {
      const supabase = createClient();

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(translateAuthError(error.message));
          return;
        }

        router.push("/");
        router.refresh();
        return;
      }

      // Cadastro de nova conta
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            full_name: trimmedName,
          },
          emailRedirectTo:
            typeof window !== "undefined"
              ? `${window.location.origin}/auth/callback`
              : undefined,
        },
      });

      if (error) {
        setErrorMessage(translateAuthError(error.message));
        return;
      }

      if (data.session) {
        router.push("/");
        router.refresh();
      } else {
        setSuccessMessage(
          "Conta criada com sucesso. Verifique sua caixa de entrada para confirmar o e-mail e depois faça login."
        );
        setMode("login");
      }
    } catch (err) {
      const fallback =
        err instanceof Error ? err.message : "Erro ao conectar ao Supabase.";
      setErrorMessage(translateAuthError(fallback));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col">
      {/* Barra superior discreta */}
      <header className="w-full max-w-5xl mx-auto px-page-margin md:px-gutter-xl pt-gutter-xl flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center">
            <span className="font-display text-xl text-light-on-primary-container dark:text-dark-on-primary-container leading-none">
              A
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-display text-2xl leading-none tracking-tight">
              Aureo
            </span>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Caderno financeiro
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label="Alternar modo claro ou escuro"
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          {isDark ? (
            <Sun className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Moon className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>
      </header>

      {/* Conteudo central editorial */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-page-margin md:px-gutter-xl py-section grid grid-cols-1 lg:grid-cols-12 gap-section items-center">
        {/* Coluna editorial esquerda (desktop) */}
        <section className="lg:col-span-6 flex flex-col gap-gutter-xl">
          <div className="flex flex-col gap-gutter-md max-w-md">
            <span className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-golden-sand" />
              Finanças com calma e clareza
            </span>

            <h1 className="font-display text-display-lg-mobile md:text-display-lg leading-tight">
              Um espaço sereno para acompanhar seu{" "}
              <span className="italic text-light-primary dark:text-dark-primary">
                ritmo mensal
              </span>
              .
            </h1>

            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Organize seus cartões, faturas, parcelas e metas em um ambiente
              pensado como um caderno editorial: sem ruído, sem pressa e 100%
              personalizável.
            </p>
          </div>

          {/* Cartao editorial de apresentacao (visivel em telas maiores) */}
          <div className="hidden lg:flex flex-col gap-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] max-w-md">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Privacidade em primeiro lugar
              </span>
              <ShieldCheck
                className="w-4 h-4 text-light-primary dark:text-dark-primary"
                strokeWidth={1.5}
              />
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Seus dados ficam protegidos na sua própria conta do Supabase com
              isolamento por usuário. Ao criar sua conta, já preparamos seu
              perfil e categorias iniciais editáveis.
            </p>
            <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>Modo claro e escuro</span>
              <span className="w-1 h-1 rounded-full bg-golden-sand" />
              <span>Modo privacidade</span>
              <span className="w-1 h-1 rounded-full bg-golden-sand" />
              <span>PWA instalável</span>
            </div>
          </div>
        </section>

        {/* Coluna direita: Formulario de Acesso */}
        <section className="lg:col-span-6 w-full max-w-md lg:ml-auto">
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-xl">
            {/* Alternador Entrar / Criar conta */}
            <div
              role="tablist"
              aria-label="Tipo de acesso"
              className="grid grid-cols-2 p-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                onClick={() => handleSwitchMode("login")}
                className={`py-2 px-4 rounded-full font-label text-label-lg transition-editorial ${
                  mode === "login"
                    ? "bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-xs"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                onClick={() => handleSwitchMode("signup")}
                className={`py-2 px-4 rounded-full font-label text-label-lg transition-editorial ${
                  mode === "signup"
                    ? "bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shadow-xs"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                Criar conta
              </button>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-display text-headline-md leading-tight">
                {mode === "login" ? "Que bom ver você novamente" : "Crie seu caderno financeiro"}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {mode === "login"
                  ? "Entre com seu e-mail e senha para abrir o Aureo."
                  : "Em poucos segundos sua conta estará pronta com categorias iniciais editáveis."}
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-md bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container px-gutter-lg py-gutter-md font-body text-body-sm"
              >
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container px-gutter-lg py-gutter-md font-body text-body-sm flex items-start gap-gutter-sm"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>{successMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-lg">
              {mode === "signup" && (
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="fullName"
                    className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
                  >
                    Seu nome
                  </label>
                  <div className="relative">
                    <User
                      className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.5}
                    />
                    <input
                      id="fullName"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex.: Clara Mendes"
                      className="w-full h-11 pl-10 pr-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="email"
                  className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  E-mail
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.5}
                  />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    className="w-full h-11 pl-10 pr-4 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="password"
                  className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Senha
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.5}
                  />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo de 6 caracteres"
                    className="w-full h-11 pl-10 pr-11 rounded-DEFAULT bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:border-light-primary dark:focus:border-dark-primary transition-editorial"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="mt-gutter-xs w-full h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm transition-editorial hover:opacity-95 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
              >
                <span>
                  {isLoading
                    ? mode === "login"
                      ? "Entrando..."
                      : "Criando sua conta..."
                    : mode === "login"
                      ? "Entrar no Aureo"
                      : "Criar conta gratuita"}
                </span>
                {!isLoading && <ArrowRight className="w-4 h-4" strokeWidth={1.5} />}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
