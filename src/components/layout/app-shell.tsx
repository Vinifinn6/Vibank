"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart2,
  Bell,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  HandCoins,
  Home,
  Layers,
  LayoutGrid,
  LogOut,
  Moon,
  Plus,
  Settings,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { NotificationsDrawer } from "@/components/notifications/notifications-drawer";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import { QuickAddModal } from "@/components/transactions/quick-add-modal";
import { formatHeaderDate, getFirstName, getInitials } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

interface AppShellProps {
  children: ReactNode;
  userEmail?: string | null;
}

interface NavItem {
  href: string;
  label: string;
  subtitle: string;
  icon: typeof Home;
}

const PRIMARY_MOBILE_ROUTES = new Set(["/", "/parcelas", "/relatorios"]);

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (target as HTMLInputElement).type;
    return !["checkbox", "radio", "button", "submit", "reset"].includes(type);
  }
  return false;
}

export function AppShell({ children, userEmail }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    privacyMode,
    togglePrivacyMode,
    profile,
    unreadCount,
    isQuickAddOpen,
    isNotificationsOpen,
    openQuickAdd,
    setIsNotificationsOpen,
  } = useAppPreferences();

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [isScrollingDown, setIsScrollingDown] = useState(false);
  const [isKeyboardOrInputFocused, setIsKeyboardOrInputFocused] =
    useState(false);

  const lastScrollYRef = useRef(0);
  const scrollRafRef = useRef<number | null>(null);

  const navItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      {
        href: "/",
        label: "Início",
        subtitle: "Resumo do mês",
        icon: Home,
      },
      {
        href: "/cartoes",
        label: "Cartões",
        subtitle: "Faturas e limites",
        icon: CreditCard,
      },
    ];
    if (profile?.enable_income_balance) {
      items.push({
        href: "/contas",
        label: "Contas",
        subtitle: "Saldos e entradas",
        icon: Wallet,
      });
    }
    items.push({
      href: "/parcelas",
      label: "Parcelas",
      subtitle: "Linha do alívio",
      icon: Layers,
    });
    if (profile?.enable_receivables) {
      items.push({
        href: "/receber",
        label: "A Receber",
        subtitle: "Rateios e cobranças",
        icon: HandCoins,
      });
    }
    items.push(
      {
        href: "/relatorios",
        label: "Relatórios",
        subtitle: "Gráficos e metas",
        icon: BarChart2,
      },
      {
        href: "/extrato",
        label: "Extrato",
        subtitle: "Histórico e CSV",
        icon: FileText,
      },
      {
        href: "/ajustes",
        label: "Ajustes",
        subtitle: "Perfil e módulos",
        icon: Settings,
      }
    );
    return items;
  }, [profile?.enable_income_balance, profile?.enable_receivables]);

  // Limpa estado otimista e reexibe a barra ao concluir a troca de rota
  useEffect(() => {
    setPendingHref(null);
    setIsMobileMenuOpen(false);
    setIsScrollingDown(false);
    lastScrollYRef.current = window.scrollY || 0;
  }, [pathname]);

  // Fallback de seguranca caso uma navegacao seja cancelada
  useEffect(() => {
    if (!pendingHref) return;
    const timeout = window.setTimeout(() => setPendingHref(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [pendingHref]);

  // Prefetch suave das abas ativas em segundo plano para acelerar trocas de tela
  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const item of navItems) {
        if (item.href !== pathname) {
          router.prefetch(item.href);
        }
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [navItems, pathname, router]);

  // Barra flutuante dinamica: oculta ao rolar para baixo e reaparece ao rolar para cima
  useEffect(() => {
    lastScrollYRef.current = window.scrollY || 0;

    const handleScroll = () => {
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const currentY = Math.max(0, window.scrollY || 0);
        const delta = currentY - lastScrollYRef.current;
        const docHeight = document.documentElement.scrollHeight;
        const nearBottom = window.innerHeight + currentY >= docHeight - 48;

        if (currentY <= 48 || nearBottom) {
          setIsScrollingDown(false);
          lastScrollYRef.current = currentY;
          return;
        }

        if (delta > 14 && currentY > 72) {
          setIsScrollingDown(true);
          lastScrollYRef.current = currentY;
        } else if (delta < -10) {
          setIsScrollingDown(false);
          lastScrollYRef.current = currentY;
        }
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Oculta a barra flutuante automaticamente quando um campo de texto/teclado mobile estiver aberto
  useEffect(() => {
    const handleFocusIn = (event: FocusEvent) => {
      if (isEditableElement(event.target)) {
        setIsKeyboardOrInputFocused(true);
      }
    };

    const handleFocusOut = () => {
      window.setTimeout(() => {
        if (!isEditableElement(document.activeElement)) {
          setIsKeyboardOrInputFocused(false);
        }
      }, 120);
    };

    const handleViewportResize = () => {
      if (!window.visualViewport) return;
      const ratio = window.visualViewport.height / window.innerHeight;
      if (ratio < 0.76) {
        setIsKeyboardOrInputFocused(true);
      } else if (!isEditableElement(document.activeElement)) {
        setIsKeyboardOrInputFocused(false);
      }
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    window.visualViewport?.addEventListener("resize", handleViewportResize);

    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      window.visualViewport?.removeEventListener(
        "resize",
        handleViewportResize
      );
    };
  }, []);

  // Fecha o menu mobile com ESC
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobileMenuOpen]);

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

  const effectivePath = pendingHref ?? pathname;

  function isActiveRoute(href: string) {
    if (href === "/") return effectivePath === "/";
    return effectivePath.startsWith(href);
  }

  function handleNavClick(href: string) {
    setIsMobileMenuOpen(false);
    if (href !== pathname) {
      setPendingHref(href);
    }
  }

  const isSecondaryMobileRoute = useMemo(() => {
    if (effectivePath === "/") return false;
    for (const primary of PRIMARY_MOBILE_ROUTES) {
      if (primary !== "/" && effectivePath.startsWith(primary)) {
        return false;
      }
    }
    return true;
  }, [effectivePath]);

  const shouldHideBottomBar =
    !isMobileMenuOpen &&
    (isScrollingDown ||
      isKeyboardOrInputFocused ||
      isQuickAddOpen ||
      isNotificationsOpen);

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface overflow-x-clip">
      {/* Barra fina de feedback imediato durante troca de aba */}
      {pendingHref && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[2.5px] z-[60] bg-light-primary/25 dark:bg-dark-primary/25 overflow-hidden pointer-events-none"
        >
          <div className="h-full w-2/3 bg-light-primary dark:bg-dark-primary animate-pulse rounded-r-full" />
        </div>
      )}

      {/* Sidebar Desktop (visivel a partir de lg) */}
      <aside
        aria-label="Navegação lateral"
        className="hidden lg:flex lg:flex-col w-64 shrink-0 sticky top-0 h-screen bg-light-surface-container-lowest dark:bg-dark-surface-container border-r border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-xl justify-between"
      >
        <div className="flex flex-col gap-gutter-xl">
          {/* Marca Aureo */}
          <Link
            href="/"
            prefetch={true}
            onClick={() => handleNavClick("/")}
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
            onClick={() => openQuickAdd()}
            className="w-full h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg inline-flex items-center justify-center gap-gutter-sm shadow-xs transition-editorial hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Novo lançamento</span>
          </button>

          {/* Links de Navegacao */}
          <nav className="flex flex-col gap-gutter-xs">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActiveRoute(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => handleNavClick(item.href)}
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

      {/* Area Principal Centralizada com safe-areas para iPhone (notch/Dynamic Island) e Android */}
      <div className="flex-1 min-w-0 flex flex-col pb-safe-nav">
        <div className="w-full max-w-5xl mx-auto px-4 min-[400px]:px-page-margin md:px-gutter-xl pt-safe-header flex-1 flex flex-col gap-section">
          {/* Cabecalho minimalista (Mobile + Desktop) */}
          <header className="flex items-center justify-between gap-2 min-[400px]:gap-gutter-md">
            <div className="flex items-center gap-2.5 min-[400px]:gap-gutter-md min-w-0">
              {/* Avatar visivel no cabecalho mobile */}
              <Link
                href="/ajustes"
                prefetch={true}
                onClick={() => handleNavClick("/ajustes")}
                aria-label="Abrir perfil e ajustes"
                className="lg:hidden shrink-0"
              >
                {profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar_url}
                    alt={`Foto de perfil de ${firstName}`}
                    className="w-10 h-10 min-[400px]:w-11 min-[400px]:h-11 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant"
                  />
                ) : (
                  <div className="w-10 h-10 min-[400px]:w-11 min-[400px]:h-11 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center">
                    <span className="font-label text-label-lg text-light-on-secondary-container dark:text-dark-on-secondary-container">
                      {initials}
                    </span>
                  </div>
                )}
              </Link>

              <div className="flex flex-col min-w-0">
                <h1 className="font-display text-[26px] min-[390px]:text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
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
            <div className="flex items-center gap-1.5 min-[400px]:gap-gutter-sm shrink-0">
              {/* Modo Privacidade / Blur */}
              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-label={
                  privacyMode
                    ? "Exibir valores"
                    : "Ocultar valores (Modo Privacidade)"
                }
                aria-pressed={privacyMode}
                title={privacyMode ? "Exibir valores" : "Ocultar valores"}
                className={`inline-flex items-center justify-center w-9 h-9 min-[400px]:w-10 min-[400px]:h-10 rounded-full border transition-editorial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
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
                title={
                  theme === "dark"
                    ? "Mudar para modo claro"
                    : "Mudar para modo escuro"
                }
                className="inline-flex items-center justify-center w-9 h-9 min-[400px]:w-10 min-[400px]:h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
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
                className="relative inline-flex items-center justify-center w-9 h-9 min-[400px]:w-10 min-[400px]:h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface transition-editorial hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              >
                <Bell className="w-4 h-4" strokeWidth={1.5} />
                {unreadCount > 0 && (
                  <span
                    role="status"
                    aria-label={`${unreadCount} novas notificações`}
                    className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-burnt-terracotta dark:bg-dark-tertiary text-pure-off-white dark:text-dark-on-tertiary font-label text-[10px] leading-none inline-flex items-center justify-center tabular-nums ring-2 ring-light-surface dark:ring-dark-surface"
                  >
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {/* Atalho de Ajustes no Cabecalho Mobile */}
              <Link
                href="/ajustes"
                prefetch={true}
                onClick={() => handleNavClick("/ajustes")}
                aria-label="Abrir ajustes"
                title="Ajustes"
                className={`lg:hidden inline-flex items-center justify-center w-9 h-9 min-[400px]:w-10 min-[400px]:h-10 rounded-full border transition-editorial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                  isActiveRoute("/ajustes")
                    ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/30 dark:border-dark-primary/30 text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                }`}
              >
                <Settings className="w-4 h-4" strokeWidth={1.5} />
              </Link>
            </div>
          </header>

          {/* Conteudo da pagina */}
          <main className="flex-1 flex flex-col gap-section min-w-0">
            {children}
          </main>
        </div>
      </div>

      {/* Painel Mobile "Todas as abas" (mesmas abas completas da Sidebar do PC) */}
      {isMobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-nav-sheet-title"
          className="lg:hidden fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end justify-center"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant rounded-t-2xl shadow-[var(--shadow-floating)] px-gutter-xl pt-gutter-lg sheet-safe-padded flex flex-col gap-gutter-lg max-h-[82dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Alca visual discreta */}
            <div className="flex justify-center">
              <span
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant"
              />
            </div>

            <div className="flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col">
                <h2
                  id="mobile-nav-sheet-title"
                  className="font-display text-headline-md leading-tight text-light-on-surface dark:text-dark-on-surface"
                >
                  Todas as abas
                </h2>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Acesso completo ao seu caderno financeiro
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Fechar menu de abas"
                className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Grade completa com todas as abas ativas (identicas ao PC) */}
            <div className="grid grid-cols-2 gap-gutter-sm">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActiveRoute(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => handleNavClick(item.href)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-gutter-md p-gutter-md rounded-lg border transition-editorial active:scale-[0.98] ${
                      active
                        ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/35 dark:border-dark-primary/35 text-light-on-primary-container dark:text-dark-on-primary-container"
                        : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        active
                          ? "bg-light-primary/15 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary"
                          : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      }`}
                    >
                      <Icon className="w-4 h-4" strokeWidth={1.5} />
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-lg leading-tight truncate">
                        {item.label}
                      </span>
                      <span
                        className={`font-body text-[11px] leading-tight truncate ${
                          active
                            ? "text-light-on-primary-container/80 dark:text-dark-on-primary-container/80"
                            : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        }`}
                      >
                        {item.subtitle}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Rodape discreto do menu mobile: conta + sair */}
            <div className="flex items-center justify-between gap-gutter-md pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex flex-col min-w-0">
                <span className="font-title text-title-md truncate">
                  {profile?.full_name || firstName}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {userEmail || "Conta pessoal"}
                </span>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="inline-flex items-center gap-gutter-xs px-gutter-md h-9 rounded-full border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-sm transition-editorial shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{isSigningOut ? "Saindo..." : "Sair"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barra de Navegacao Inferior Flutuante Dinamica (oculta ao rolar para baixo e ao digitar) */}
      <nav
        aria-label="Navegação principal"
        aria-hidden={shouldHideBottomBar}
        className={`lg:hidden fixed bottom-safe-nav left-1/2 -translate-x-1/2 w-[calc(100%-24px)] min-[400px]:w-[calc(100%-32px)] max-w-md z-40 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
          shouldHideBottomBar
            ? "translate-y-[145%] opacity-0 pointer-events-none"
            : "translate-y-0 opacity-100"
        }`}
      >
        <div className="bg-light-surface-container-lowest/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline-variant dark:border-dark-outline-variant rounded-full px-2.5 min-[390px]:px-gutter-md py-gutter-sm shadow-[var(--shadow-floating)] grid grid-cols-5 items-center">
          {/* Início */}
          <Link
            href="/"
            prefetch={true}
            onClick={() => handleNavClick("/")}
            aria-current={isActiveRoute("/") ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 min-w-0 transition-editorial active:scale-95 ${
              isActiveRoute("/")
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <Home className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-[11px] min-[390px]:text-label-sm leading-tight truncate">
              Início
            </span>
          </Link>

          {/* Parcelas */}
          <Link
            href="/parcelas"
            prefetch={true}
            onClick={() => handleNavClick("/parcelas")}
            aria-current={isActiveRoute("/parcelas") ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 min-w-0 transition-editorial active:scale-95 ${
              isActiveRoute("/parcelas")
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <Layers className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-[11px] min-[390px]:text-label-sm leading-tight truncate">
              Parcelas
            </span>
          </Link>

          {/* Botao central "+" de acao rapida */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openQuickAdd()}
              aria-label="Novo lançamento rápido"
              className="w-11 h-11 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-md inline-flex items-center justify-center transition-editorial hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 shrink-0"
            >
              <Plus className="w-5 h-5" strokeWidth={1.5} />
            </button>
          </div>

          {/* Relatorios */}
          <Link
            href="/relatorios"
            prefetch={true}
            onClick={() => handleNavClick("/relatorios")}
            aria-current={isActiveRoute("/relatorios") ? "page" : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 min-w-0 transition-editorial active:scale-95 ${
              isActiveRoute("/relatorios")
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <BarChart2 className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-[11px] min-[390px]:text-label-sm leading-tight truncate">
              Relatórios
            </span>
          </Link>

          {/* Menu completo (Cartoes, Contas, A Receber, Extrato, Ajustes...) */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            aria-expanded={isMobileMenuOpen}
            aria-label="Abrir todas as abas"
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1 min-w-0 transition-editorial active:scale-95 ${
              isMobileMenuOpen || isSecondaryMobileRoute
                ? "text-light-primary dark:text-dark-primary"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <LayoutGrid className="w-5 h-5" strokeWidth={1.5} />
            <span className="font-label text-[11px] min-[390px]:text-label-sm leading-tight truncate">
              Menu
            </span>
          </button>
        </div>
      </nav>

      {/* Modal de Lancamento Rapido */}
      <QuickAddModal />

      {/* Central de Notificacoes In-App (Etapa 6) */}
      <NotificationsDrawer />
    </div>
  );
}
