"use client";

import type { ReactNode } from "react";
import { useAppPreferences } from "@/components/providers/app-preferences-provider";

interface SensitiveValueProps {
  children: ReactNode;
  className?: string;
}

export function SensitiveValue({ children, className = "" }: SensitiveValueProps) {
  const { privacyMode } = useAppPreferences();

  return (
    <span
      className={`sensitive-value tabular-nums transition-privacy ${privacyMode ? "privacy-blurred" : ""} ${className}`}
      aria-label={privacyMode ? "Valor oculto pelo modo privacidade" : undefined}
    >
      {children}
    </span>
  );
}
