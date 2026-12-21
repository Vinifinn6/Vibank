"use client";

import { SensitiveValue } from "@/components/ui/sensitive-value";
import { formatCurrency } from "@/lib/format";

export type GoalTone = "safe" | "warning" | "danger";

export interface GoalMetrics {
  percent: number;
  barWidth: number;
  remaining: number;
  overflow: number;
  isExceeded: boolean;
  tone: GoalTone;
  statusLabel: string;
}

/**
 * Regras de cor das barras de metas:
 * - Ate 75%: Verde salvia (ritmo tranquilo)
 * - Entre 75% e 95%: Ambar suave (atencao)
 * - Acima de 95% ou estourada: Terracota queimada (no limite / ultrapassada)
 */
export function getGoalMetrics(spent: number, limit: number): GoalMetrics {
  if (limit <= 0) {
    return {
      percent: 0,
      barWidth: 0,
      remaining: 0,
      overflow: 0,
      isExceeded: false,
      tone: "safe",
      statusLabel: "Sem meta",
    };
  }

  const rawPercent = (spent / limit) * 100;
  const percent = Math.round(rawPercent);
  const barWidth = Math.min(100, Math.max(0, rawPercent));
  const isExceeded = spent > limit;
  const remaining = Math.max(0, limit - spent);
  const overflow = Math.max(0, spent - limit);

  let tone: GoalTone;
  let statusLabel: string;

  if (rawPercent > 95) {
    tone = "danger";
    statusLabel = isExceeded ? "Meta ultrapassada" : "No limite";
  } else if (rawPercent > 75) {
    tone = "warning";
    statusLabel = "Atenção ao ritmo";
  } else {
    tone = "safe";
    statusLabel = "No ritmo";
  }

  return {
    percent,
    barWidth,
    remaining,
    overflow,
    isExceeded,
    tone,
    statusLabel,
  };
}

export function getGoalBarColorClass(tone: GoalTone): string {
  switch (tone) {
    case "danger":
      return "bg-burnt-terracotta dark:bg-dark-tertiary";
    case "warning":
      return "bg-[#C68B3C] dark:bg-[#E5B567]";
    default:
      return "bg-light-primary dark:bg-dark-primary";
  }
}

export function getGoalBadgeClass(tone: GoalTone): string {
  switch (tone) {
    case "danger":
      return "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container";
    case "warning":
      return "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container";
    default:
      return "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container";
  }
}

export function getGoalTextToneClass(tone: GoalTone): string {
  switch (tone) {
    case "danger":
      return "text-burnt-terracotta dark:text-dark-tertiary";
    case "warning":
      return "text-[#9A6824] dark:text-[#E5B567]";
    default:
      return "text-light-primary dark:text-dark-primary";
  }
}

interface GoalProgressBarProps {
  spent: number;
  limit: number;
  ariaLabel?: string;
  compact?: boolean;
  showFooter?: boolean;
}

export function GoalProgressBar({
  spent,
  limit,
  ariaLabel = "Progresso da meta de gastos",
  compact = false,
  showFooter = true,
}: GoalProgressBarProps) {
  const metrics = getGoalMetrics(spent, limit);

  return (
    <div className="flex flex-col gap-gutter-xs">
      <div
        role="progressbar"
        aria-valuenow={Math.min(100, metrics.percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={ariaLabel}
        className={`w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden ${
          compact ? "h-1.5" : "h-2"
        }`}
      >
        <div
          style={{ width: `${metrics.barWidth}%` }}
          className={`h-full rounded-full transition-all duration-300 ${getGoalBarColorClass(
            metrics.tone
          )}`}
        />
      </div>

      {showFooter && (
        <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
          <span
            className={`font-body text-body-sm tabular-nums font-medium ${getGoalTextToneClass(
              metrics.tone
            )}`}
          >
            {metrics.percent}% da meta
          </span>

          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {metrics.isExceeded ? (
              <>
                Ultrapassou{" "}
                <span className="font-medium text-burnt-terracotta dark:text-dark-tertiary">
                  <SensitiveValue>
                    {formatCurrency(metrics.overflow)}
                  </SensitiveValue>
                </span>
              </>
            ) : (
              <>
                Restam{" "}
                <SensitiveValue>
                  {formatCurrency(metrics.remaining)}
                </SensitiveValue>
              </>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
