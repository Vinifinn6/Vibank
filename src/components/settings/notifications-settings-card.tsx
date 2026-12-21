"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Info,
  Send,
  Smartphone,
} from "lucide-react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";
import {
  AVAILABLE_NOTIFY_LEAD_DAYS,
  DEFAULT_NOTIFY_DAYS_BEFORE,
  normalizeNotifyDaysBefore,
} from "@/lib/notifications-engine";
import {
  detectDevicePlatform,
  isNotificationApiSupported,
  isPushApiSupported,
  isStandaloneDisplayMode,
  showLocalDeviceNotification,
  urlBase64ToUint8Array,
  type DevicePlatform,
} from "@/lib/pwa-utils";
import { createClient } from "@/lib/supabase/client";

type NotificationPermissionState = "default" | "granted" | "denied" | "unsupported";

export function NotificationsSettingsCard() {
  const { profile, setProfile, syncNotifications } = useAppPreferences();

  const [platform, setPlatform] = useState<DevicePlatform>("desktop");
  const [isStandalone, setIsStandalone] = useState(false);
  const [permission, setPermission] =
    useState<NotificationPermissionState>("default");
  const [vapidConfigured, setVapidConfigured] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [hasActivePushSub, setHasActivePushSub] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    Boolean(profile?.notifications_enabled)
  );
  const [leadDays, setLeadDays] = useState<number[]>(() =>
    normalizeNotifyDaysBefore(profile?.notify_days_before)
  );
  const [notifyClosing, setNotifyClosing] = useState<boolean>(
    profile?.notify_invoice_closing ?? true
  );
  const [notifyBudgets, setNotifyBudgets] = useState<boolean>(
    profile?.notify_budget_alerts ?? true
  );
  const [notifyReceivables, setNotifyReceivables] = useState<boolean>(
    profile?.notify_receivables_overdue ?? true
  );

  const [isTogglingDevice, setIsTogglingDevice] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setPlatform(detectDevicePlatform());
    setIsStandalone(isStandaloneDisplayMode());

    if (!isNotificationApiSupported()) {
      setPermission("unsupported");
    } else {
      setPermission(Notification.permission);
    }

    // Carrega configuracao local caso o SQL da Etapa 6 ainda nao tenha sido rodado
    try {
      const localEnabled = window.localStorage.getItem(
        "aureo-notifications-enabled"
      );
      if (profile?.notifications_enabled === undefined && localEnabled === "true") {
        setNotificationsEnabled(true);
      }
      const localLead = window.localStorage.getItem("aureo-notify-days");
      if (!profile?.notify_days_before && localLead) {
        const parsed = JSON.parse(localLead) as number[];
        if (Array.isArray(parsed)) {
          setLeadDays(normalizeNotifyDaysBefore(parsed));
        }
      }
    } catch {
      // Ignora erro de localStorage
    }
  }, [profile?.notifications_enabled, profile?.notify_days_before]);

  useEffect(() => {
    if (!profile) return;
    if (typeof profile.notifications_enabled === "boolean") {
      setNotificationsEnabled(profile.notifications_enabled);
    }
    if (Array.isArray(profile.notify_days_before)) {
      setLeadDays(normalizeNotifyDaysBefore(profile.notify_days_before));
    }
    if (typeof profile.notify_invoice_closing === "boolean") {
      setNotifyClosing(profile.notify_invoice_closing);
    }
    if (typeof profile.notify_budget_alerts === "boolean") {
      setNotifyBudgets(profile.notify_budget_alerts);
    }
    if (typeof profile.notify_receivables_overdue === "boolean") {
      setNotifyReceivables(profile.notify_receivables_overdue);
    }
  }, [profile]);

  // Verifica status de Web Push no servidor + inscricao atual do navegador
  useEffect(() => {
    let active = true;

    async function checkPushStatus() {
      try {
        const res = await fetch("/api/push/subscribe", { method: "GET" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          vapidConfigured?: boolean;
          vapidPublicKey?: string | null;
          subscriptionsCount?: number;
          migrationPending?: boolean;
        };
        if (!active) return;
        setVapidConfigured(Boolean(data.vapidConfigured));
        setVapidPublicKey(data.vapidPublicKey ?? null);
        setMigrationPending(Boolean(data.migrationPending));

        if (isPushApiSupported()) {
          const reg = await navigator.serviceWorker.getRegistration("/");
          const sub = await reg?.pushManager.getSubscription();
          if (active) {
            setHasActivePushSub(Boolean(sub));
          }
        }
      } catch {
        // Silencioso
      }
    }

    void checkPushStatus();
    return () => {
      active = false;
    };
  }, []);

  const isIosNotInstalled = platform === "ios" && !isStandalone;
  const isDeviceActive =
    notificationsEnabled && permission === "granted" && !isIosNotInstalled;

  async function persistPreferences(patch: {
    notifications_enabled?: boolean;
    notify_days_before?: number[];
    notify_invoice_closing?: boolean;
    notify_budget_alerts?: boolean;
    notify_receivables_overdue?: boolean;
  }) {
    setSavingPrefs(true);
    try {
      if (patch.notifications_enabled !== undefined) {
        window.localStorage.setItem(
          "aureo-notifications-enabled",
          patch.notifications_enabled ? "true" : "false"
        );
      }
      if (patch.notify_days_before !== undefined) {
        window.localStorage.setItem(
          "aureo-notify-days",
          JSON.stringify(patch.notify_days_before)
        );
      }

      if (profile?.id) {
        const supabase = createClient();
        const { error } = await supabase
          .from("profiles")
          .update(patch)
          .eq("id", profile.id);

        if (error) {
          setMigrationPending(true);
        } else {
          setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
        }
      }
    } catch {
      // Mantem preferencia local
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleToggleDeviceNotifications() {
    if (isTogglingDevice) return;
    setStatusMessage(null);

    if (isIosNotInstalled) {
      setStatusMessage({
        type: "info",
        text: "No iPhone, primeiro adicione o Aureo à Tela de Início (veja o guia logo abaixo) e abra o app pelo ícone instalado para liberar as notificações.",
      });
      return;
    }

    if (!isNotificationApiSupported()) {
      setStatusMessage({
        type: "info",
        text: "Este navegador não suporta notificações do aparelho, mas o sino interno do Aureo continua gerando todos os seus lembretes normalmente.",
      });
      return;
    }

    // Desativar notificacoes no aparelho
    if (isDeviceActive) {
      setIsTogglingDevice(true);
      try {
        let endpoint: string | undefined;
        if (isPushApiSupported()) {
          const reg = await navigator.serviceWorker.getRegistration("/");
          const sub = await reg?.pushManager.getSubscription();
          if (sub) {
            endpoint = sub.endpoint;
            await sub.unsubscribe();
          }
        }

        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint, disableAll: !endpoint }),
        }).catch(() => undefined);

        setHasActivePushSub(false);
        setNotificationsEnabled(false);
        await persistPreferences({ notifications_enabled: false });
        setStatusMessage({
          type: "info",
          text: "Notificações no aparelho pausadas. Os alertas continuam aparecendo no sino do topo.",
        });
      } finally {
        setIsTogglingDevice(false);
      }
      return;
    }

    // Ativar notificacoes no aparelho
    setIsTogglingDevice(true);
    try {
      const nextPerm = await Notification.requestPermission();
      setPermission(nextPerm);

      if (nextPerm !== "granted") {
        setStatusMessage({
          type: "error",
          text:
            nextPerm === "denied"
              ? "As notificações estão bloqueadas nas configurações do navegador ou celular. Libere a permissão para este site e tente novamente."
              : "Permissão não concedida. Quando quiser, toque novamente para ativar.",
        });
        return;
      }

      // Garante Service Worker registrado
      let registeredPush = false;
      if (isPushApiSupported() && vapidConfigured && vapidPublicKey) {
        try {
          const reg = await navigator.serviceWorker.ready;
          let sub = await reg.pushManager.getSubscription();
          if (!sub) {
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
            });
          }

          const json = sub.toJSON();
          const saveRes = await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: sub.endpoint,
              keys: json.keys,
              userAgent: navigator.userAgent,
            }),
          });

          if (saveRes.ok) {
            registeredPush = true;
            setHasActivePushSub(true);
          } else {
            const errData = (await saveRes.json().catch(() => ({}))) as {
              migrationPending?: boolean;
            };
            if (errData.migrationPending) {
              setMigrationPending(true);
            }
          }
        } catch {
          // Segue com notificacao local se Web Push falhar
        }
      }

      setNotificationsEnabled(true);
      await persistPreferences({ notifications_enabled: true });

      setStatusMessage({
        type: "success",
        text: registeredPush
          ? "Notificações ativadas neste aparelho, incluindo lembretes em segundo plano."
          : "Notificações ativadas neste aparelho. Para receber avisos mesmo com o app fechado, conclua a configuração gratuita das chaves VAPID.",
      });
    } finally {
      setIsTogglingDevice(false);
    }
  }

  async function handleToggleLeadDay(day: number) {
    const exists = leadDays.includes(day);
    let next: number[];
    if (exists) {
      // Mantem pelo menos 1 opcao selecionada para evitar silenciar todos os vencimentos sem querer
      if (leadDays.length <= 1) {
        setStatusMessage({
          type: "info",
          text: "Mantenha ao menos um prazo selecionado para os avisos de vencimento.",
        });
        return;
      }
      next = leadDays.filter((d) => d !== day);
    } else {
      next = [...leadDays, day].sort((a, b) => b - a);
    }

    setLeadDays(next);
    setStatusMessage(null);
    await persistPreferences({ notify_days_before: next });
    void syncNotifications();
  }

  async function handleToggleRule(
    field:
      | "notify_invoice_closing"
      | "notify_budget_alerts"
      | "notify_receivables_overdue",
    nextValue: boolean
  ) {
    if (field === "notify_invoice_closing") setNotifyClosing(nextValue);
    if (field === "notify_budget_alerts") setNotifyBudgets(nextValue);
    if (field === "notify_receivables_overdue") setNotifyReceivables(nextValue);

    await persistPreferences({ [field]: nextValue });
    void syncNotifications();
  }

  async function handleSendTestNotification() {
    if (isSendingTest) return;
    setIsSendingTest(true);
    setStatusMessage(null);

    try {
      if (hasActivePushSub && vapidConfigured) {
        const res = await fetch("/api/push/test", { method: "POST" });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          mode?: "web_push" | "local_fallback";
        };
        if (res.ok && data.mode === "web_push") {
          setStatusMessage({
            type: "success",
            text: "Notificação de teste enviada via Web Push. Ela deve aparecer no aparelho em instantes.",
          });
          return;
        }
      }

      const shown = await showLocalDeviceNotification({
        title: "Aureo · Notificações ativas",
        body: "Perfeito. Seus lembretes de faturas, contas e metas estão prontos.",
        url: "/ajustes#notificacoes",
        tag: "aureo-test",
      });

      if (shown) {
        setStatusMessage({
          type: "success",
          text: "Notificação de teste exibida neste aparelho.",
        });
      } else {
        setStatusMessage({
          type: "error",
          text: "Não foi possível exibir o teste. Verifique se as notificações estão permitidas neste aparelho.",
        });
      }
    } finally {
      setIsSendingTest(false);
    }
  }

  const effectiveLeadSummary =
    leadDays.length > 0 ? leadDays : DEFAULT_NOTIFY_DAYS_BEFORE;

  return (
    <article
      id="notificacoes"
      className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg scroll-mt-6"
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <Bell
              className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
              strokeWidth={1.5}
            />
            <h2 className="font-display text-headline-md leading-tight">
              Notificações e Lembretes
            </h2>
          </div>

          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full font-label text-[11px] leading-none shrink-0 ${
              isDeviceActive
                ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
            }`}
          >
            {isDeviceActive
              ? hasActivePushSub
                ? "Push ativo"
                : "Ativas"
              : "Somente no app"}
          </span>
        </div>

        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Receba lembretes antes dos vencimentos de faturas e contas fixas,
          fechamento de cartão e metas de gastos.
        </p>
      </div>

      {/* Aviso amigavel especifico para iPhone / iOS Safari */}
      {isIosNotInstalled && (
        <div className="rounded-lg p-gutter-md bg-light-secondary-container/70 dark:bg-dark-secondary-container/50 border border-golden-sand/30 flex items-start gap-gutter-sm">
          <Smartphone
            className="w-4 h-4 text-light-on-secondary-container dark:text-dark-on-secondary-container shrink-0 mt-0.5"
            strokeWidth={1.5}
          />
          <div className="flex flex-col gap-1 min-w-0">
            <span className="font-title text-label-lg text-light-on-secondary-container dark:text-dark-on-secondary-container">
              Para receber notificações no iPhone (iOS)
            </span>
            <p className="font-body text-body-sm text-light-on-secondary-container/90 dark:text-dark-on-secondary-container/90 leading-relaxed">
              O Safari do iOS exige que você primeiro adicione o Aureo à{" "}
              <strong>Tela de Início</strong> (Compartilhar &rarr; Adicionar à
              Tela de Início) e abra o app pelo ícone criado. Depois disso,
              basta voltar aqui e ligar o botão abaixo.
            </p>
          </div>
        </div>
      )}

      {/* Aviso se a permissao foi bloqueada no navegador */}
      {!isIosNotInstalled && permission === "denied" && (
        <div className="rounded-lg p-gutter-md bg-light-tertiary-container dark:bg-dark-tertiary-container border border-light-tertiary/20 dark:border-dark-tertiary/25 flex items-start gap-gutter-sm">
          <BellOff
            className="w-4 h-4 text-light-on-tertiary-container dark:text-dark-on-tertiary-container shrink-0 mt-0.5"
            strokeWidth={1.5}
          />
          <p className="font-body text-body-sm text-light-on-tertiary-container dark:text-dark-on-tertiary-container leading-relaxed">
            As notificações deste site foram bloqueadas no navegador. Para
            reativar, toque no ícone de cadeado ou ajustes da barra de endereço
            e altere &ldquo;Notificações&rdquo; para Permitir.
          </p>
        </div>
      )}

      {/* Aviso discreto se SQL da Etapa 6 ainda nao foi aplicado */}
      {migrationPending && (
        <div className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm">
          <Info
            className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 mt-0.5"
            strokeWidth={1.5}
          />
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
            Seus alertas internos já estão funcionando. Para salvar estas
            preferências na nuvem e ativar o Web Push, rode o script{" "}
            <code className="font-mono text-[11px]">
              migration_etapa6_notifications.sql
            </code>{" "}
            no SQL Editor do Supabase.
          </p>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className={`rounded-lg px-gutter-md py-gutter-sm font-body text-body-sm border ${
            statusMessage.type === "success"
              ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/20 dark:border-dark-primary/25 text-light-on-primary-container dark:text-dark-on-primary-container"
              : statusMessage.type === "error"
                ? "bg-light-tertiary-container dark:bg-dark-tertiary-container border-light-tertiary/20 dark:border-dark-tertiary/25 text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Controle principal: Notificacoes no aparelho */}
      <div className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex items-start gap-gutter-md min-w-0">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-editorial ${
              isDeviceActive
                ? "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
            }`}
          >
            <BellRing className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="font-title text-title-md">
              Notificações neste aparelho
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isDeviceActive
                ? hasActivePushSub
                  ? "Conectado ao Web Push para avisos mesmo com o app fechado."
                  : "Permitido neste navegador. Avisos internos e locais estão ativos."
                : "Ative para receber lembretes diretamente na tela do celular ou computador."}
            </span>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isDeviceActive}
          aria-label="Ativar notificações neste aparelho"
          disabled={isTogglingDevice}
          onClick={() => void handleToggleDeviceNotifications()}
          className={`relative w-12 h-7 rounded-full transition-editorial shrink-0 mt-0.5 disabled:opacity-60 ${
            isDeviceActive
              ? "bg-light-primary dark:bg-dark-primary"
              : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
              isDeviceActive ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      {/* Antecedencia dos avisos de vencimento */}
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-label-lg">
            Avisar antes do vencimento
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Escolha com quantos dias de antecedência deseja ser lembrado de
            faturas e contas recorrentes.
          </span>
        </div>

        <div className="flex flex-wrap gap-gutter-xs pt-1">
          {AVAILABLE_NOTIFY_LEAD_DAYS.map((opt) => {
            const active = effectiveLeadSummary.includes(opt.day);
            return (
              <button
                key={opt.day}
                type="button"
                disabled={savingPrefs}
                aria-pressed={active}
                onClick={() => void handleToggleLeadDay(opt.day)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-sm tabular-nums border transition-editorial ${
                  active
                    ? "bg-light-primary-container dark:bg-dark-primary-container border-light-primary/40 dark:border-dark-primary/40 text-light-on-primary-container dark:text-dark-on-primary-container"
                    : "bg-light-surface dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                }`}
              >
                {active && <Check className="w-3.5 h-3.5" strokeWidth={1.8} />}
                <span>{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Gatilhos automaticos */}
      <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
        <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col min-w-0">
            <span className="font-body text-body-md font-medium">
              Fechamento de fatura
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Avisar com o valor fechado assim que o ciclo do cartão encerrar
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={notifyClosing}
            aria-label="Avisar quando uma fatura fechar"
            onClick={() =>
              void handleToggleRule("notify_invoice_closing", !notifyClosing)
            }
            className={`relative w-11 h-6 rounded-full transition-editorial shrink-0 ${
              notifyClosing
                ? "bg-light-primary dark:bg-dark-primary"
                : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                notifyClosing ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col min-w-0">
            <span className="font-body text-body-md font-medium">
              Metas de gastos (80% e 100%)
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Alertar quando a meta mensal ou de uma categoria chegar perto do
              limite
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={notifyBudgets}
            aria-label="Avisar quando metas atingirem 80% ou 100%"
            onClick={() =>
              void handleToggleRule("notify_budget_alerts", !notifyBudgets)
            }
            className={`relative w-11 h-6 rounded-full transition-editorial shrink-0 ${
              notifyBudgets
                ? "bg-light-primary dark:bg-dark-primary"
                : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                notifyBudgets ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {profile?.enable_receivables && (
          <div className="py-gutter-sm last:pb-0 flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col min-w-0">
              <span className="font-body text-body-md font-medium">
                Valores &ldquo;A Receber&rdquo; em atraso
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Lembrar quando um pagamento combinado passar da data prevista
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notifyReceivables}
              aria-label="Avisar quando valores a receber atrasarem"
              onClick={() =>
                void handleToggleRule(
                  "notify_receivables_overdue",
                  !notifyReceivables
                )
              }
              className={`relative w-11 h-6 rounded-full transition-editorial shrink-0 ${
                notifyReceivables
                  ? "bg-light-primary dark:bg-dark-primary"
                  : "bg-light-surface-container-high dark:bg-dark-surface-container-high"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-pure-off-white shadow-xs transition-transform duration-150 ${
                  notifyReceivables ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        )}
      </div>

      {/* Botao de teste rapido quando permitido */}
      {isDeviceActive && (
        <div className="pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {vapidConfigured
              ? "Disparo diário em segundo plano pronto."
              : "Push em segundo plano aguarda chaves VAPID."}
          </span>
          <button
            type="button"
            disabled={isSendingTest}
            onClick={() => void handleSendTestNotification()}
            className="inline-flex items-center gap-1.5 px-gutter-md h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm transition-editorial hover:opacity-90 disabled:opacity-60 shrink-0"
          >
            <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>
              {isSendingTest ? "Enviando..." : "Testar notificação"}
            </span>
          </button>
        </div>
      )}
    </article>
  );
}
