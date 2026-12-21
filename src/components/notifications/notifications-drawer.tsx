"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  RefreshCw,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import type { NotificationItem } from "@/types/database";

function formatNotificationDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const startOfTarget = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate()
  );

  const diffDays = Math.round(
    (startOfToday.getTime() - startOfTarget.getTime()) / 86_400_000
  );

  if (diffDays === 0) return "Hoje";
  if (diffDays === 1) return "Ontem";
  if (diffDays > 1 && diffDays < 7) return `Há ${diffDays} dias`;

  const day = String(parsed.getDate()).padStart(2, "0");
  const months = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  return `${day} ${months[parsed.getMonth()] ?? ""}`;
}

function getNotificationVisual(type: NotificationItem["type"]) {
  switch (type) {
    case "due_date":
      return {
        icon: CalendarClock,
        badgeClass:
          "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container",
      };
    case "warning":
      return {
        icon: AlertTriangle,
        badgeClass:
          "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container",
      };
    case "success":
      return {
        icon: CheckCircle2,
        badgeClass:
          "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container",
      };
    default:
      return {
        icon: CreditCard,
        badgeClass:
          "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant",
      };
  }
}

export function NotificationsDrawer() {
  const router = useRouter();
  const {
    notifications,
    unreadCount,
    isNotificationsOpen,
    setIsNotificationsOpen,
    isSyncingNotifications,
    syncNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications,
  } = useAppPreferences();

  const [isClearing, setIsClearing] = useState(false);

  // Atualiza alertas silenciosamente ao abrir o sino
  useEffect(() => {
    if (isNotificationsOpen) {
      void syncNotifications();
    }
  }, [isNotificationsOpen, syncNotifications]);

  // Fecha com tecla Escape
  useEffect(() => {
    if (!isNotificationsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsNotificationsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isNotificationsOpen, setIsNotificationsOpen]);

  if (!isNotificationsOpen) return null;

  async function handleItemClick(item: NotificationItem) {
    if (!item.is_read) {
      void markNotificationRead(item.id);
    }
    if (item.action_url) {
      setIsNotificationsOpen(false);
      router.push(item.action_url);
    }
  }

  async function handleClearAll() {
    if (isClearing) return;
    setIsClearing(true);
    try {
      await clearAllNotifications();
    } finally {
      setIsClearing(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-modal-title"
      className="fixed inset-0 z-50 bg-deep-charcoal/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-gutter-lg"
      onClick={() => setIsNotificationsOpen(false)}
    >
      <div
        className="w-full sm:max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container border-t sm:border border-light-outline-variant dark:border-dark-outline-variant rounded-t-xl sm:rounded-xl shadow-[var(--shadow-floating)] max-h-[85dvh] flex flex-col overflow-hidden sheet-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecalho */}
        <div className="flex items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant shrink-0">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2
              id="notifications-modal-title"
              className="font-display text-headline-md leading-tight"
            >
              Notificações
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {unreadCount > 0
                ? `${unreadCount} ${
                    unreadCount === 1 ? "aviso não lido" : "avisos não lidos"
                  }`
                : notifications.length > 0
                  ? "Todos os avisos foram lidos"
                  : "Tudo em dia por aqui"}
            </span>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => void syncNotifications()}
              disabled={isSyncingNotifications}
              aria-label="Verificar novos avisos"
              title="Verificar agora"
              className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isSyncingNotifications ? "animate-spin" : ""}`}
                strokeWidth={1.5}
              />
            </button>
            <button
              type="button"
              onClick={() => setIsNotificationsOpen(false)}
              aria-label="Fechar notificações"
              className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Lista de alertas */}
        <div className="flex-1 overflow-y-auto px-gutter-xl py-gutter-md">
          {notifications.length === 0 ? (
            <div className="py-10 flex flex-col items-center text-center gap-gutter-sm">
              <div className="w-11 h-11 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center">
                <Bell className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <span className="font-title text-title-md">
                Nenhum aviso pendente
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                Avisaremos automaticamente quando uma fatura fechar, um
                vencimento se aproximar ou uma meta atingir 80% ou 100%.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {notifications.map((item) => {
                const { icon: Icon, badgeClass } = getNotificationVisual(
                  item.type
                );
                const dateLabel = formatNotificationDate(
                  item.trigger_at || item.created_at
                );

                return (
                  <li
                    key={item.id}
                    className={`py-gutter-md first:pt-1 last:pb-1 transition-editorial ${
                      item.is_read ? "opacity-75" : ""
                    }`}
                  >
                    <div className="flex items-start gap-gutter-md">
                      <button
                        type="button"
                        onClick={() => void handleItemClick(item)}
                        className="flex-1 min-w-0 flex items-start gap-gutter-md text-left group"
                      >
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${badgeClass}`}
                        >
                          <Icon className="w-4 h-4" strokeWidth={1.5} />
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface leading-snug">
                              {item.title}
                            </span>
                            {!item.is_read && (
                              <span
                                aria-label="Não lida"
                                className="w-2 h-2 rounded-full bg-burnt-terracotta dark:bg-dark-tertiary shrink-0"
                              />
                            )}
                          </div>

                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                            {item.message}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                              {dateLabel}
                            </span>
                            {item.action_url && (
                              <span className="inline-flex items-center gap-0.5 font-label text-[11px] text-light-primary dark:text-dark-primary group-hover:underline">
                                <span>Abrir</span>
                                <ChevronRight
                                  className="w-3 h-3"
                                  strokeWidth={1.5}
                                />
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      {!item.is_read && (
                        <button
                          type="button"
                          onClick={() => void markNotificationRead(item.id)}
                          aria-label={`Marcar "${item.title}" como lida`}
                          title="Marcar como lida"
                          className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary flex items-center justify-center shrink-0 transition-editorial mt-0.5"
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Rodape com acoes */}
        <div className="px-gutter-xl py-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm shrink-0 bg-light-surface-container-lowest dark:bg-dark-surface-container">
          {notifications.length > 0 && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  className="flex-1 min-w-[140px] h-10 px-gutter-md rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm inline-flex items-center justify-center gap-1.5 transition-editorial hover:opacity-90"
                >
                  <CheckCheck className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span>Marcar todas como lidas</span>
                </button>
              )}
              <button
                type="button"
                disabled={isClearing}
                onClick={() => void handleClearAll()}
                className={`${
                  unreadCount > 0 ? "px-gutter-md" : "flex-1"
                } h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-burnt-terracotta dark:hover:text-dark-tertiary font-label text-label-sm inline-flex items-center justify-center gap-1.5 transition-editorial disabled:opacity-50`}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                <span>{isClearing ? "Limpando..." : "Limpar tudo"}</span>
              </button>
            </div>
          )}

          <Link
            href="/ajustes#notificacoes"
            onClick={() => setIsNotificationsOpen(false)}
            className="w-full h-9 rounded-full inline-flex items-center justify-center gap-1.5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
          >
            <Settings className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Configurar lembretes e notificações</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
