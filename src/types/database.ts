export type ThemePreference = "light" | "dark" | "system";

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  theme_preference: ThemePreference;
  enable_income_balance: boolean;
  enable_receivables: boolean;
  privacy_mode: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: string;
  type: "expense" | "income";
  monthly_budget: number | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "due_date";
  trigger_at: string;
  is_read: boolean;
  created_at: string;
}

export interface Card {
  id: string;
  user_id: string;
  name: string;
  bank_style: string;
  custom_color: string;
  custom_gradient: string | null;
  holder_name: string;
  last_four_digits: string | null;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
