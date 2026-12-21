"use client";

import { useEffect } from "react";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface Window {
    __aureoDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export const PWA_INSTALL_PROMPT_EVENT = "aureo:install-prompt-available";

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Captura evento de instalacao nativa no Android / Chrome / Edge
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      window.__aureoDeferredInstallPrompt = event as BeforeInstallPromptEvent;
      window.dispatchEvent(new CustomEvent(PWA_INSTALL_PROMPT_EVENT));
    };

    const handleAppInstalled = () => {
      window.__aureoDeferredInstallPrompt = null;
      window.dispatchEvent(new CustomEvent(PWA_INSTALL_PROMPT_EVENT));
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Registro seguro do Service Worker (somente em ambiente seguro / localhost)
    if ("serviceWorker" in navigator) {
      const registerSW = async () => {
        try {
          const registration = await navigator.serviceWorker.register(
            "/sw.js",
            {
              scope: "/",
              updateViaCache: "none",
            }
          );

          // Se houver nova versao apos deploy na Vercel, ativa suavemente sem quebrar
          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (
                installing.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                installing.postMessage({ type: "SKIP_WAITING" });
              }
            });
          });

          void registration.update();
        } catch {
          // Ambiente sem suporte ou modo privado — app segue funcionando normalmente
        }
      };

      void registerSW();

      // Verifica atualizacoes silenciosamente ao retornar ao aplicativo
      const handleVisibility = () => {
        if (document.visibilityState !== "visible") return;
        navigator.serviceWorker
          .getRegistration("/")
          .then((reg) => reg?.update())
          .catch(() => undefined);
      };

      document.addEventListener("visibilitychange", handleVisibility);

      return () => {
        window.removeEventListener(
          "beforeinstallprompt",
          handleBeforeInstallPrompt
        );
        window.removeEventListener("appinstalled", handleAppInstalled);
        document.removeEventListener("visibilitychange", handleVisibility);
      };
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  return null;
}
