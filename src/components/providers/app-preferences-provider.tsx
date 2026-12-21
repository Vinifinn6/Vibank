"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  Account,
  Card,
  Category,
  NotificationItem,
  Profile,
  ThemePreference,
  Transaction,
} from "@/types/database";

type ActiveTheme = "light" | "dark";

export interface OpenQuickAddOptions {
  defaultCardId?: string | null;
  defaultType?: "expense" | "income";
  defaultAccountId?: string | null;
}

interface AppPreferencesContextValue {
  theme: ActiveTheme;
  themePreference: ThemePreference;
  toggleTheme: () => void;
  setTheme: (next: ActiveTheme) => void;
  setThemePreference: (next: ThemePreference) => void;
  privacyMode: boolean;
  togglePrivacyMode: () => void;
  profile: Profile | null;
  setProfile: Dispatch<SetStateAction<Profile | null>>;
  notifications: NotificationItem[];
  unreadCount: number;
  markAllNotificationsRead: () => Promise<void>;
  cards: Card[];
  setCards: Dispatch<SetStateAction<Card[]>>;
  categories: Category[];
  setCategories: Dispatch<SetStateAction<Category[]>>;
  accounts: Account[];
  setAccounts: Dispatch<SetStateAction<Account[]>>;
  isQuickAddOpen: boolean;
  setIsQuickAddOpen: (open: boolean) => void;
  editingTransaction: Transaction | null;
  quickAddDefaults: OpenQuickAddOptions | null;
  openQuickAdd: (options?: OpenQuickAddOptions) => void;
  openEditTransaction: (transaction: Transaction) => void;
  closeQuickAdd: () => void;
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
  initialCards?: Card[];
  initialCategories?: Category[];
  initialAccounts?: Account[];
}

function getSystemTheme(): ActiveTheme {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolveTheme(preference: ThemePreference): ActiveTheme {
  if (preference === "system") return getSystemTheme();
  return preference;
}

export function AppPreferencesProvider({
  children,
  initialProfile = null,
  initialNotifications = [],
  initialCards = [],
  initialCategories = [],
  initialAccounts = [],
}: AppPreferencesProviderProps) {
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);
  const [cards, setCards] = useState<Card[]>(initialCards);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts);

  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(
    () => initialProfile?.theme_preference ?? "light"
  );
  const [theme, setThemeState] = useState<ActiveTheme>(() => {
    if (initialProfile?.theme_preference === "dark") return "dark";
    return "light";
  });
  const hasLocalThemeChangeRef = useRef(false);

  const [privacyMode, setPrivacyMode] = useState<boolean>(
    initialProfile?.privacy_mode ?? false
  );
  const hasLocalPrivacyChangeRef = useRef(false);

  const [isQuickAddOpen, setIsQuickAddOpenState] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<Transaction | null>(null);
  const [quickAddDefaults, setQuickAddDefaults] =
    useState<OpenQuickAddOptions | null>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Sincroniza dados quando o Server Component re-renderiza via router.refresh()
  useEffect(() => {
    setCards(initialCards);
  }, [initialCards]);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  useEffect(() => {
    if (initialProfile) {
      setProfile(initialProfile);
    }
  }, [initialProfile]);

  // Sincroniza preferencia inicial do perfil ou localStorage
  useEffect(() => {
    if (hasLocalThemeChangeRef.current) return;

    const storedPref = window.localStorage.getItem("aureo-theme-preference");
    const legacyStored = window.localStorage.getItem("aureo-theme");
    const profilePref = initialProfile?.theme_preference;

    let resolvedPref: ThemePreference = "light";
    if (
      profilePref === "light" ||
      profilePref === "dark" ||
      profilePref === "system"
    ) {
      resolvedPref = profilePref;
    } else if (
      storedPref === "light" ||
      storedPref === "dark" ||
      storedPref === "system"
    ) {
      resolvedPref = storedPref;
    } else if (legacyStored === "dark" || legacyStored === "light") {
      resolvedPref = legacyStored;
    }

    setThemePreferenceState(resolvedPref);
  }, [initialProfile?.theme_preference]);

  // Aplica a classe .dark no <html> e escuta mudancas do sistema quando em modo "system"
  useEffect(() => {
    const apply = () => {
      const resolved = resolveTheme(themePreference);
      setThemeState(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
      window.localStorage.setItem("aureo-theme-preference", themePreference);
      window.localStorage.setItem("aureo-theme", resolved);
    };

    apply();

    if (themePreference !== "system" || !window.matchMedia) return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => apply();

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", listener);
      return () => mediaQuery.removeEventListener("change", listener);
    }
    mediaQuery.addListener(listener);
    return () => mediaQuery.removeListener(listener);
  }, [themePreference]);

  useEffect(() => {
    if (hasLocalPrivacyChangeRef.current) return;

    const storedPrivacy = window.localStorage.getItem("aureo-privacy-mode");
    const resolvedPrivacy: boolean =
      storedPrivacy === "true"
        ? true
        : storedPrivacy === "false"
          ? false
          : typeof initialProfile?.privacy_mode === "boolean"
            ? initialProfile.privacy_mode
            : false;

    setPrivacyMode(resolvedPrivacy);
    if (resolvedPrivacy) {
      document.documentElement.dataset.privacy = "true";
    } else {
      delete document.documentElement.dataset.privacy;
    }
    window.localStorage.setItem(
      "aureo-privacy-mode",
      resolvedPrivacy ? "true" : "false"
    );
  }, [initialProfile?.privacy_mode]);

  const persistProfileField = useCallback(
    async (
      patch: Partial<Pick<Profile, "theme_preference" | "privacy_mode">>
    ) => {
      if (!profile?.id) return;
      try {
        const supabase = createClient();
        await supabase.from("profiles").update(patch).eq("id", profile.id);
      } catch {
        // Persistencia silenciosa
      }
    },
    [profile?.id]
  );

  const setThemePreference = useCallback(
    (next: ThemePreference) => {
      hasLocalThemeChangeRef.current = true;
      setThemePreferenceState(next);
      const resolved = resolveTheme(next);
      setThemeState(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
      window.localStorage.setItem("aureo-theme-preference", next);
      window.localStorage.setItem("aureo-theme", resolved);
      setProfile((prev) => (prev ? { ...prev, theme_preference: next } : prev));
      void persistProfileField({ theme_preference: next });
    },
    [persistProfileField]
  );

  const setTheme = useCallback(
    (next: ActiveTheme) => {
      setThemePreference(next);
    },
    [setThemePreference]
  );

  const toggleTheme = useCallback(() => {
    setThemePreference(theme === "dark" ? "light" : "dark");
  }, [setThemePreference, theme]);

  const togglePrivacyMode = useCallback(() => {
    hasLocalPrivacyChangeRef.current = true;
    setPrivacyMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.dataset.privacy = "true";
      } else {
        delete document.documentElement.dataset.privacy;
      }
      window.localStorage.setItem("aureo-privacy-mode", next ? "true" : "false");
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

  const openQuickAdd = useCallback((options?: OpenQuickAddOptions) => {
    setEditingTransaction(null);
    setQuickAddDefaults(options ?? null);
    setIsQuickAddOpenState(true);
  }, []);

  const openEditTransaction = useCallback((transaction: Transaction) => {
    setQuickAddDefaults(null);
    setEditingTransaction(transaction);
    setIsQuickAddOpenState(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setIsQuickAddOpenState(false);
    setEditingTransaction(null);
    setQuickAddDefaults(null);
  }, []);

  const setIsQuickAddOpen = useCallback(
    (open: boolean) => {
      if (open) {
        openQuickAdd();
      } else {
        closeQuickAdd();
      }
    },
    [openQuickAdd, closeQuickAdd]
  );

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  );

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      theme,
      themePreference,
      toggleTheme,
      setTheme,
      setThemePreference,
      privacyMode,
      togglePrivacyMode,
      profile,
      setProfile,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      cards,
      setCards,
      categories,
      setCategories,
      accounts,
      setAccounts,
      isQuickAddOpen,
      setIsQuickAddOpen,
      editingTransaction,
      quickAddDefaults,
      openQuickAdd,
      openEditTransaction,
      closeQuickAdd,
      isNotificationsOpen,
      setIsNotificationsOpen,
    }),
    [
      theme,
      themePreference,
      toggleTheme,
      setTheme,
      setThemePreference,
      privacyMode,
      togglePrivacyMode,
      profile,
      notifications,
      unreadCount,
      markAllNotificationsRead,
      cards,
      categories,
      accounts,
      isQuickAddOpen,
      setIsQuickAddOpen,
      editingTransaction,
      quickAddDefaults,
      openQuickAdd,
      openEditTransaction,
      closeQuickAdd,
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
