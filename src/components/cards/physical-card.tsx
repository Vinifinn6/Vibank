"use client";

import { Sparkles, Wifi } from "lucide-react";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import {
  buildCardSurfaceStyle,
  parseBankStyle,
  type CardBrandId,
  type CardPresetId,
} from "@/lib/card-presets";
import { formatCurrency } from "@/lib/format";

export interface PhysicalCardDisplayProps {
  name: string;
  holderName: string;
  lastFourDigits?: string | null;
  bankStyle?: string | null;
  presetId?: CardPresetId;
  brandId?: CardBrandId;
  customColor?: string | null;
  customGradient?: string | null;
  closingDay?: number;
  dueDay?: number;
  creditLimit?: number;
  currentSpend?: number;
  financialSummaryLabel?: string;
  bestDayBadge?: string | null;
  subtitle?: string;
  showFinancialSummary?: boolean;
  className?: string;
}

function CardBrandMark({
  brandId,
  isLight,
}: {
  brandId: CardBrandId;
  isLight: boolean;
}) {
  const textTone = isLight ? "text-deep-charcoal/80" : "text-pure-off-white/85";

  if (brandId === "mastercard") {
    return (
      <div className="flex items-center" aria-label="Mastercard">
        <span
          className={`w-5 h-5 rounded-full inline-block ${
            isLight ? "bg-deep-charcoal/25" : "bg-pure-off-white/30"
          }`}
        />
        <span
          className={`w-5 h-5 rounded-full -ml-2 inline-block ${
            isLight ? "bg-deep-charcoal/45" : "bg-pure-off-white/55"
          }`}
        />
      </div>
    );
  }

  if (brandId === "visa") {
    return (
      <span
        className={`font-display italic text-lg tracking-wide leading-none ${textTone}`}
        aria-label="Visa"
      >
        VISA
      </span>
    );
  }

  if (brandId === "elo") {
    return (
      <span
        className={`font-title text-sm tracking-widest lowercase leading-none ${textTone}`}
        aria-label="Elo"
      >
        elo
      </span>
    );
  }

  return (
    <span
      className={`font-label text-label-sm tracking-[0.18em] uppercase leading-none ${textTone}`}
      aria-label="American Express"
    >
      AMEX
    </span>
  );
}

export function PhysicalCard({
  name,
  holderName,
  lastFourDigits,
  bankStyle,
  presetId: presetOverride,
  brandId: brandOverride,
  customColor,
  customGradient,
  closingDay,
  dueDay,
  creditLimit,
  currentSpend,
  financialSummaryLabel,
  bestDayBadge,
  subtitle,
  showFinancialSummary = false,
  className = "",
}: PhysicalCardDisplayProps) {
  const parsed = parseBankStyle(bankStyle);
  const presetId = presetOverride ?? parsed.presetId;
  const brandId = brandOverride ?? parsed.brandId;

  const surface = buildCardSurfaceStyle({
    presetId,
    customColor,
    customGradient,
  });

  const primaryText = surface.isLight
    ? "text-deep-charcoal"
    : "text-pure-off-white";
  const secondaryText = surface.isLight
    ? "text-deep-charcoal/75"
    : "text-pure-off-white/80";
  const mutedBorder = surface.isLight
    ? "border-deep-charcoal/15"
    : "border-pure-off-white/15";
  const chipColor = surface.isLight
    ? "text-deep-charcoal/70"
    : "text-golden-sand/90";

  const cleanDigits = lastFourDigits?.replace(/\D/g, "").slice(-4) || "";
  const resolvedSubtitle =
    subtitle ??
    (closingDay && dueDay
      ? `Fecha dia ${String(closingDay).padStart(2, "0")} · Vence dia ${String(dueDay).padStart(2, "0")}`
      : "Cartão de crédito");

  return (
    <div
      style={{
        background: surface.background,
        borderColor: surface.borderColor,
      }}
      className={`relative aspect-[1.586/1] w-full min-w-0 rounded-xl px-[clamp(14px,6.5%,24px)] py-[clamp(12px,5.5%,24px)] border shadow-[var(--shadow-editorial)] overflow-hidden select-none flex flex-col justify-between ${primaryText} ${className}`}
    >
      {/* Acabamento fosco acetinado sutil */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: surface.isLight
            ? "linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 48%, rgba(30,28,26,0.08) 100%)"
            : "linear-gradient(135deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0.26) 100%)",
        }}
      />

      {/* Detalhe discreto estilo Itau (filete ambar minimalista) */}
      {surface.accentDotColor && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-1 opacity-85"
          style={{ backgroundColor: surface.accentDotColor }}
        />
      )}

      {/* Topo: Nome do cartao + Bandeira discreta */}
      <div className="relative flex items-start justify-between gap-gutter-sm min-w-0">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-title text-title-md leading-tight truncate">
            {name.trim() || "Meu Cartão"}
          </span>
          <span className={`font-body text-body-sm tabular-nums truncate ${secondaryText}`}>
            {resolvedSubtitle}
          </span>
        </div>
        <div className="shrink-0 pt-0.5">
          <CardBrandMark brandId={brandId} isLight={surface.isLight} />
        </div>
      </div>

      {/* Selo minimalista "Melhor dia de compra" quando hoje esta no periodo ideal */}
      {bestDayBadge && (
        <div className="relative -mt-1 min-w-0">
          <span
            className={`inline-flex max-w-full items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-[10px] min-[400px]:text-[11px] leading-none tabular-nums backdrop-blur-xs border ${
              surface.isLight
                ? "bg-deep-charcoal/10 border-deep-charcoal/15 text-deep-charcoal"
                : "bg-pure-off-white/14 border-pure-off-white/20 text-pure-off-white"
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" strokeWidth={1.5} />
            <span className="truncate">{bestDayBadge}</span>
          </span>
        </div>
      )}

      {/* Centro: Chip SVG minimalista + NFC + Resumo financeiro opcional */}
      <div className="relative flex items-end justify-between gap-gutter-sm min-[400px]:gap-gutter-md min-w-0">
        {showFinancialSummary && typeof currentSpend === "number" ? (
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className={`font-label text-label-sm truncate ${secondaryText}`}>
              {financialSummaryLabel ?? "Fatura atual"}
            </span>
            <span className="font-title text-title-md min-[400px]:text-title-lg leading-tight tabular-nums whitespace-nowrap">
              <SensitiveValue>{formatCurrency(currentSpend)}</SensitiveValue>
            </span>
          </div>
        ) : showFinancialSummary && typeof creditLimit === "number" ? (
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className={`font-label text-label-sm ${secondaryText}`}>
              Limite total
            </span>
            <span className="font-title text-title-md leading-tight tabular-nums whitespace-nowrap">
              <SensitiveValue>{formatCurrency(creditLimit)}</SensitiveValue>
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-gutter-sm" aria-hidden="true">
            <svg
              className={`w-9 h-7 ${chipColor}`}
              viewBox="0 0 36 26"
              fill="none"
            >
              <rect
                x="0.75"
                y="0.75"
                width="34.5"
                height="24.5"
                rx="4.25"
                stroke="currentColor"
                strokeWidth="1.2"
                fill="currentColor"
                fillOpacity="0.18"
              />
              <path
                d="M12 1V25M24 1V25M1 9H12M24 9H35M1 17H12M24 17H35"
                stroke="currentColor"
                strokeWidth="1"
                strokeOpacity="0.7"
              />
            </svg>
            <Wifi
              className={`w-4 h-4 rotate-90 ${secondaryText} opacity-75`}
              strokeWidth={1.5}
            />
          </div>
        )}

        {showFinancialSummary && (
          <div className="flex items-center gap-gutter-sm shrink-0" aria-hidden="true">
            <Wifi
              className={`w-4 h-4 rotate-90 ${secondaryText} opacity-75`}
              strokeWidth={1.5}
            />
            <svg
              className={`w-7 h-5 min-[400px]:w-8 min-[400px]:h-6 ${chipColor}`}
              viewBox="0 0 36 26"
              fill="none"
            >
              <rect
                x="0.75"
                y="0.75"
                width="34.5"
                height="24.5"
                rx="4.25"
                stroke="currentColor"
                strokeWidth="1.2"
                fill="currentColor"
                fillOpacity="0.18"
              />
              <path
                d="M12 1V25M24 1V25M1 9H12M24 9H35M1 17H12M24 17H35"
                stroke="currentColor"
                strokeWidth="1"
                strokeOpacity="0.7"
              />
            </svg>
          </div>
        )}
      </div>

      {/* Rodape fisico: Nome impresso + Ultimos 4 digitos */}
      <div
        className={`relative flex items-center justify-between gap-gutter-sm min-[400px]:gap-gutter-md pt-[clamp(6px,3%,10px)] border-t min-w-0 ${mutedBorder}`}
      >
        <span className="font-label text-label-sm tracking-[0.12em] uppercase truncate opacity-90 min-w-0">
          {holderName.trim() || "TITULAR DO CARTÃO"}
        </span>
        <span className="font-label text-label-sm tabular-nums shrink-0 opacity-90">
          {cleanDigits ? `•••• ${cleanDigits}` : "••••"}
        </span>
      </div>
    </div>
  );
}
