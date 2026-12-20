"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";
import type { NotificationItem, Profile } from "@/types/database";

type ActiveTheme = "light" | "dark";

interface AppPreferencesContextValue {
  theme: ActiveTheme;
  toggleTheme: () => void;
  setTheme: (next: ActiveTheme) => void;
  privacyMode: boolean;
  togglePrivacyMode: () => void;
  profile: Profile | null;
  setProfile: (profile: Profile | null) => void;
  notifications: NotificationItem[];
  unreadCount: number;
  markAllNotificationsRead: () => Promise<void>;
  isQuickAddOpen: boolean;
  setIsQuickAddOpen: (open: boolean) => void;
  isNotificationsOpen: boolean;
  setIsNotificationsOpen: (open: boolean) => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(
  null
);

interface AppPreferencesProviderProps {
  children: ReactNode;
  initialProfile?: Profile | null;
  initialNotifications?: NotificationItem[];
}

export function AppPreferencesProvider({
  children,
  initialProfile = null,
  initialNotifications = [],
}: AppPreferencesProviderProps) {
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);
  const [theme, setThemeState] = useState<ActiveTheme>(() => {
    if (initialProfile?.theme_preference === "dark") return "dark";
    return "light";
  });
  const [privacyMode, setPrivacyMode] = useState<boolean>(
    initialProfile?.privacy_mode ?? false
  );
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Sincroniza tema inicial com localStorage se nao houver preferencia salva no perfil
  useEffect(() => {
    const storedTheme = window.localStorage.getItem("aureo-theme");
    const resolvedTheme: ActiveTheme =
      initialProfile?.theme_preference === "dark"
        ? "dark"
        : initialProfile?.theme_preference === "light"
          ? "light"
          : storedTheme === "dark"
            ? "dark"
            : "light";

    setThemeState(resolvedTheme);
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    window.localStorage.setItem("aureo-theme", resolvedTheme);
  }, [initialProfile?.theme_preference]);

  useEffect(() => {
    if (typeof initialProfile?.privacy_mode === "boolean") {
      setPrivacyMode(initialProfile.privacy_mode);
    }
  }, [initialProfile?.privacy_mode]);

  const persistProfileField = useCallback(
    async (patch: Partial<Pick<Profile, "theme_preference" | "privacy_mode">>) => {
      if (!profile?.id) return;
      try {
        const supabase = createClient();
        await supabase.from("profiles").update(patch).eq("id", profile.id);
      } catch {
        // Persistencia silenciosa: mantem a experiencia fluida mesmo sem conexao momentanea
      }
    },
    [profile?.id]
  );

  const setTheme = useCallback(
    (next: ActiveTheme) => {
      setThemeState(next);
      document.documentElement.classList.toggle("dark", next === "dark");
      window.localStorage.setItem("aureo-theme", next);
      setProfile((prev) => (prev ? { ...prev, theme_preference: next } : prev));
      void persistProfileField({ theme_preference: next });
    },
    [persistProfileField]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      setProfile((p) => (p ? { ...p, privacy_mode: next } : p));
      void persistProfileField({ privacy_mode: next });
      return next;
    });
  }, [persistProfileField]);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
    if (!profile?.id) return;
    try {
      const supabase = createClient();
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", profile.id)
        .eq("is_read", false);
    } catch {
      // Mantem estado visual atualizado
    }
  }, [profile?.id]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      theme,
      toggleTheme,
      setTheme,
      privacyMode,
      togglePrivacyMode,
      profile,
      setProfile,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      isQuickAddOpen,
      setIsQuickAddOpen,
      isNotificationsOpen,
      setIsNotificationsOpen,
    }),
    [
      theme,
      toggleTheme,
      setTheme,
      privacyMode,
      togglePrivacyMode,
      profile,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      isQuickAddOpen,
      isNotificationsOpen,
    ]
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences() {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error(
      "useAppPreferences deve ser usado dentro de AppPreferencesProvider"
    );
  }
  return ctx;
}
