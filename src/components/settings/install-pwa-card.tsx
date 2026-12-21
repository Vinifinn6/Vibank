"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
} from "lucide-react";
import {
  PWA_INSTALL_PROMPT_EVENT,
  type BeforeInstallPromptEvent,
} from "@/components/pwa/pwa-register";
import {
  detectDevicePlatform,
  isStandaloneDisplayMode,
} from "@/lib/pwa-utils";

export function InstallPwaCard() {
  const [selectedGuide, setSelectedGuide] = useState<"ios" | "android">("ios");
  const [isStandalone, setIsStandalone] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isPrompting, setIsPrompting] = useState(false);

  useEffect(() => {
    const platform = detectDevicePlatform();
    setSelectedGuide(platform === "android" ? "android" : "ios");
    setIsStandalone(isStandaloneDisplayMode());

    const syncPrompt = () => {
      setDeferredPrompt(window.__aureoDeferredInstallPrompt ?? null);
      setIsStandalone(isStandaloneDisplayMode());
    };

    syncPrompt();
    window.addEventListener(PWA_INSTALL_PROMPT_EVENT, syncPrompt);
    return () => {
      window.removeEventListener(PWA_INSTALL_PROMPT_EVENT, syncPrompt);
    };
  }, []);

  async function handleInstallNow() {
    if (!deferredPrompt || isPrompting) return;
    setIsPrompting(true);
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      window.__aureoDeferredInstallPrompt = null;
      setDeferredPrompt(null);
    } finally {
      setIsPrompting(false);
    }
  }

  return (
    <article
      id="instalar"
      className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <Smartphone
            className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0"
            strokeWidth={1.5}
          />
          <h2 className="font-display text-headline-md leading-tight">
            Instalar no celular
          </h2>
        </div>

        {isStandalone && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-[11px] leading-none shrink-0">
            <CheckCircle2 className="w-3 h-3" strokeWidth={1.6} />
            <span>Instalado</span>
          </span>
        )}
      </div>

      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {isStandalone
          ? "Você já está usando o Aureo em modo aplicativo. Se quiser instalar em outro celular, siga os 2 passos abaixo."
          : "Adicione o Aureo à tela inicial para abrir em tela cheia, sem barra de navegador e com cara de aplicativo nativo."}
      </p>

      {/* Botao direto de instalacao quando o Android/Chrome oferece o prompt */}
      {!isStandalone && deferredPrompt && (
        <button
          type="button"
          disabled={isPrompting}
          onClick={() => void handleInstallNow()}
          className="inline-flex items-center justify-center gap-gutter-xs self-start px-gutter-xl h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-editorial hover:opacity-95 disabled:opacity-60"
        >
          <Download className="w-4 h-4" strokeWidth={1.5} />
          <span>
            {isPrompting ? "Abrindo instalação..." : "Instalar aplicativo agora"}
          </span>
        </button>
      )}

      {/* Seletor discreto iPhone (iOS) / Android */}
      <div className="inline-flex self-start items-center p-1 rounded-full bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant">
        <button
          type="button"
          onClick={() => setSelectedGuide("ios")}
          className={`px-3.5 py-1 rounded-full font-label text-label-sm transition-editorial ${
            selectedGuide === "ios"
              ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
              : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          }`}
        >
          iPhone (iOS)
        </button>
        <button
          type="button"
          onClick={() => setSelectedGuide("android")}
          className={`px-3.5 py-1 rounded-full font-label text-label-sm transition-editorial ${
            selectedGuide === "android"
              ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
              : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          }`}
        >
          Android
        </button>
      </div>

      {/* Guia visual em 2 passos */}
      {selectedGuide === "ios" ? (
        <ol className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <li className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm">
            <span className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm tabular-nums flex items-center justify-center shrink-0">
              1
            </span>
            <div className="flex flex-col gap-1 min-w-0">
              <span className="font-title text-label-lg flex items-center gap-1.5">
                <Share
                  className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0"
                  strokeWidth={1.5}
                />
                <span>Toque em Compartilhar</span>
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Abra o Aureo no <strong>Safari</strong> e toque no ícone de
                compartilhar na barra inferior.
              </span>
            </div>
          </li>

          <li className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm">
            <span className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm tabular-nums flex items-center justify-center shrink-0">
              2
            </span>
            <div className="flex flex-col gap-1 min-w-0">
              <span className="font-title text-label-lg flex items-center gap-1.5">
                <PlusSquare
                  className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0"
                  strokeWidth={1.5}
                />
                <span>Adicionar à Tela de Início</span>
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Role a lista, toque em{" "}
                <strong>Adicionar à Tela de Início</strong> e confirme em{" "}
                <strong>Adicionar</strong>.
              </span>
            </div>
          </li>
        </ol>
      ) : (
        <ol className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <li className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm">
            <span className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm tabular-nums flex items-center justify-center shrink-0">
              1
            </span>
            <div className="flex flex-col gap-1 min-w-0">
              <span className="font-title text-label-lg flex items-center gap-1.5">
                <MoreVertical
                  className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0"
                  strokeWidth={1.5}
                />
                <span>Abra o menu do Chrome</span>
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Com o Aureo aberto no <strong>Chrome</strong>, toque nos três
                pontinhos no canto superior direito.
              </span>
            </div>
          </li>

          <li className="rounded-lg p-gutter-md bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant flex items-start gap-gutter-sm">
            <span className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm tabular-nums flex items-center justify-center shrink-0">
              2
            </span>
            <div className="flex flex-col gap-1 min-w-0">
              <span className="font-title text-label-lg flex items-center gap-1.5">
                <Download
                  className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0"
                  strokeWidth={1.5}
                />
                <span>Instalar aplicativo</span>
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Toque em <strong>Instalar aplicativo</strong> (ou{" "}
                <strong>Adicionar à tela inicial</strong>) e confirme.
              </span>
            </div>
          </li>
        </ol>
      )}
    </article>
  );
}
