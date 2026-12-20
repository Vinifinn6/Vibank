"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart2,
  Bell,
  Check,
  Eye,
  EyeOff,
  Home,
  Layers,
  LogOut,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { formatHeaderDate, getFirstName, getInitials } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

interface AppShellProps {
  children: ReactNode;
  userEmail?: string | null;
}

const NAV_ITEMS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/parcelas", label: "Parcelas", icon: Layers },
  { href: "/relatorios", label: "Relatórios", icon: BarChart2 },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
] as const;

export function AppShell({ children, userEmail }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    privacyMode,
    togglePrivacyMode,
    profile,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    isQuickAddOpen,
    setIsQuickAddOpen,
    isNotificationsOpen,
    setIsNotificationsOpen,
  } = useAppPreferences();

  const [isSigningOut, setIsSigningOut] = useState(false);

  const firstName = getFirstName(profile?.full_name, userEmail);
  const initials = getInitials(profile?.full_name, userEmail);
  const { dayMonth, weekday } = formatHeaderDate();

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

  function isActiveRoute(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Sidebar Desktop (visivel a partir de lg) */}
      <aside
        aria-label="Navegação lateral"
        className="hidden lg:flex lg:flex-col w-64 shrink-0 sticky top-0 h-screen bg-light-surface-container-lowest dark:bg-dark-surface-container border-r border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-xl justify-between"
      >
        <div className="flex flex-col gap-gutter-xl">
          {/* Marca Aureo */}
          <Link
            href="/"
            className="flex items-center gap-gutter-md px-gutter-sm group"
          >
            <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0">
              <span className="font-display text-2xl text-light-on-primary-container dark:text-dark-on-primary-container leading-none">
                A
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-display text-2xl leading-none tracking-tight text-light-on-surface dark:text-dark-on-surface">
                Aureo
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Caderno financeiro
              </span>
            </div>
          </Link>

          {/* Acao Rapida Principal */}
          <button
            type="button"
            onClick={() => setIsQuickAddOpen(true)}
            className="w-full h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm shadow-xs transition-editorial hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Novo lançamento</span>
          </button>

          {/* Links de Navegacao */}
          <nav className="flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActiveRoute(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-DEFAULT font-label text-label-lg transition-editorial ${
                    active
                      ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Rodape da Sidebar: Perfil + Sair */}
        <div className="flex flex-col gap-gutter-md pt-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-gutter-md px-gutter-xs">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt={`Foto de perfil de ${firstName}`}
                className="w-10 h-10 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0">
                <span className="font-label text-label-lg text-light-on-secondary-container dark:text-dark-on-secondary-container">
                  {initials}
                </span>
              </div>
            )}
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-md truncate">
                {profile?.full_name || firstName}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {userEmail || "Conta pessoal"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={isSigningOut}
            className="flex items-center gap-gutter-sm px-gutter-md py-2 rounded-DEFAULT text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg transition-editorial"
          >
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>{isSigningOut ? "Saindo..." : "Sair da conta"}</span>
          </button>
        </div>
      </aside>

      {/* Area Principal Centralizada */}
      <div className="flex-1 min-w-0 flex flex-col pb-28 lg:pb-12">
        <div className="w-full max-w-5xl mx-auto px-page-margin md:px-gutter-xl pt-gutter-xl flex-1 flex flex-col gap-section">
          {/* Cabecalho minimalista (Mobile + Desktop) */}
          <header className="flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md min-w-0">
              {/* Avatar visivel no cabecalho mobile */}
              <Link
                href="/ajustes"
                aria-label="Abrir perfil e ajustes"
                className="lg:hidden shrink-0"
              >
                {profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar_url}
                    alt={`Foto de perfil de ${firstName}`}
                    className="w-11 h-11 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center">
                    <span className="font-label text-label-lg text-light-on-secondary-container dark:text-dark-on-secondary-container">
                      {initials}
                    </span>
                  </div>
                )}
              </Link>

              <div className="flex flex-col min-w-0">
                <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                  Olá, {firstName}
                </h1>
                <div className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                  <span className="font-body text-body-sm tabular-nums">
                    {dayMonth}
                  </span>
                  <span
                    className="w-1 h-1 rounded-full bg-golden-sand inline-block shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-display italic text-body-sm">
                    {weekday}
                  </span>
                </div>
              </div>
            </div>

            {/* Acoes rapidas do cabecalho */}
            <div className="flex items-center gap-gutter-sm shrink-0">
              {/* Modo Privacidade / Blur */}
              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-label={
                  privacyMode ? "Exibir valores" : "Ocultar valores (Modo Privacidade)"
                }
                aria-pressed={privacyMode}
                title={privacyMode ? "Exibir valores" : "Ocultar valores"}
                className={`inline-flex items-center justify-center w-10 h-10 rounded-full border transition-editorial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                  privacyMode
                    ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/30 dark:border-dark-primary/30 text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                }`}
              >
                {privacyMode ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.5} />
                )}
              </button>

              {/* Alternar Modo Claro / Escuro */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Alternar modo claro ou escuro"
                aria-pressed={theme === "dark"}
                title={theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro"}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <Moon className="w-4 h-4" strokeWidth={1.5} />
                )}
              </button>

              {/* Sino de Notificacoes */}
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(true)}
                aria-label={
                  unreadCount > 0
                    ? `Notificações (${unreadCount} não lidas)`
                    : "Notificações"
                }
                title="Notificações"
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <Bell className="w-4 h-4" strokeWidth={1.5} />
                {unreadCount > 0 && (
                  <span
                    role="status"
                    aria-label="Nova notificação"
                    className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-burnt-terracotta ring-2 ring-light-surface-container-lowest dark:ring-dark-surface-container"
                  />
                )}
              </button>

              {/* Atalho de Ajustes no Cabecalho Mobile */}
              <Link
                href="/ajustes"
                aria-label="Abrir ajustes"
                title="Ajustes"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <Settings className="w-4 h-4" strokeWidth={1.5} />
              </Link>
            </div>
          </header>

          {/* Conteudo da pagina */}
          <main className="flex-1 flex flex-col gap-section">{children}</main>
        </div>
      </div>

      {/* Barra de Navegacao Inferior Flutuante (Mobile / Tablet) */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-md z-40"
      >
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-full px-gutter-md py-gutter-sm shadow-[var(--shadow-floating)] flex items-center justify-between gap-gutter-xs">
          {/* Início */}
          <Link
            href="/"
            aria-current={isActiveRoute("/") ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs px-gutter-xs sm:px-gutter-sm min-w-0 transition-editorial ${
              isActiveRoute("/")
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <Home className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-label-sm">Início</span>
          </Link>

          {/* Parcelas */}
          <Link
            href="/parcelas"
            aria-current={isActiveRoute("/parcelas") ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs px-gutter-xs sm:px-gutter-sm min-w-0 transition-editorial ${
              isActiveRoute("/parcelas")
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <Layers className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-label-sm">Parcelas</span>
          </Link>

          {/* Botao central "+" de acao rapida */}
          <button
            type="button"
            onClick={() => setIsQuickAddOpen(true)}
            aria-label="Novo lançamento rápido"
            className="w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-md inline-flex items-center justify-center transition-editorial hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 shrink-0"
          >
            <Plus className="w-5 h-5" strokeWidth={1.5} />
          </button>

          {/* Relatorios */}
          <Link
            href="/relatorios"
            aria-current={isActiveRoute("/relatorios") ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs px-gutter-xs sm:px-gutter-sm min-w-0 transition-editorial ${
              isActiveRoute("/relatorios")
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <BarChart2 className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-label-sm">Relatórios</span>
          </Link>

          {/* Ajustes */}
          <Link
            href="/ajustes"
            aria-current={isActiveRoute("/ajustes") ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs px-gutter-xs sm:px-gutter-sm min-w-0 transition-editorial ${
              isActiveRoute("/ajustes")
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <Settings className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-label-sm">Ajustes</span>
          </Link>
        </div>
      </nav>

      {/* Modal de Acao Rapida (Placeholder elegante da Etapa 1) */}
      {isQuickAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-add-modal-title"
          className="fixed inset-0 z-50 bg-deep-charcoal/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-gutter-lg"
          onClick={() => setIsQuickAddOpen(false)}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-floating)] flex flex-col gap-gutter-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm">
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Próxima etapa
                </span>
                <h2
                  id="quick-add-modal-title"
                  className="font-display text-headline-md leading-tight"
                >
                  Novo lançamento rápido
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(false)}
                aria-label="Fechar janela"
                className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              A base visual, o banco de dados e sua autenticação já estão no ar.
              Na Etapa 2, este botão abrirá o formulário completo para registrar
              despesas à vista, parcelamentos nos seus cartões e gastos
              recorrentes.
            </p>

            <button
              type="button"
              onClick={() => setIsQuickAddOpen(false)}
              className="w-full h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95"
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      {/* Drawer de Notificacoes */}
      {isNotificationsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notifications-modal-title"
          className="fixed inset-0 z-50 bg-deep-charcoal/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-gutter-lg"
          onClick={() => setIsNotificationsOpen(false)}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-floating)] flex flex-col gap-gutter-lg max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h2
                  id="notifications-modal-title"
                  className="font-display text-headline-md leading-tight"
                >
                  Notificações
                </h2>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {unreadCount > 0
                    ? `${unreadCount} aviso${unreadCount > 1 ? "s" : ""} não lido${unreadCount > 1 ? "s" : ""}`
                    : "Tudo em dia por aqui"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(false)}
                aria-label="Fechar notificações"
                className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {notifications.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant py-gutter-lg text-center">
                Nenhuma notificação no momento.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-y-auto">
                {notifications.map((item) => (
                  <li key={item.id} className="py-gutter-md flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        {item.title}
                      </span>
                      {!item.is_read && (
                        <span className="w-2 h-2 rounded-full bg-burnt-terracotta shrink-0" />
                      )}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.message}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="w-full h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-editorial hover:opacity-90"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>Marcar todas como lidas</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
