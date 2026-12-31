export type ThemePreference = "light" | "dark" | "system";

export type PaymentMethod =
  | "credit_card"
  | "debit"
  | "pix"
  | "cash"
  | "transfer"
  | "boleto";

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  theme_preference: ThemePreference;
  enable_income_balance: boolean;
  enable_receivables: boolean;
  privacy_mode: boolean;
  notifications_enabled?: boolean;
  notify_days_before?: number[] | null;
  notify_invoice_closing?: boolean;
  notify_budget_alerts?: boolean;
  notify_receivables_overdue?: boolean;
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
  event_key?: string | null;
  action_url?: string | null;
  trigger_at: string;
  is_read: boolean;
  is_dismissed?: boolean;
  push_sent_at?: string | null;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
  updated_at: string;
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

export interface Transaction {
  id: string;
  user_id: string;
  description: string;
  total_amount: number;
  purchase_date: string; // YYYY-MM-DD
  type: "expense" | "income";
  payment_method: PaymentMethod;
  card_id: string | null;
  account_id: string | null;
  category_id: string | null;
  is_installment: boolean;
  total_installments: number;
  is_recurring: boolean;
  recurrence_day: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Installment {
  id: string;
  user_id: string;
  transaction_id: string;
  installment_number: number;
  total_installments: number;
  amount: number;
  reference_month: number;
  reference_year: number;
  payment_status: "pending" | "paid" | "overdue";
  invoice_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Invoice {
  id: string;
  user_id: string;
  card_id: string;
  month: number;
  year: number;
  status: "open" | "closed" | "paid";
  paid_at: string | null;
  calculated_total: number;
  created_at: string;
  updated_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  category_id: string | null;
  is_global: boolean;
  amount: number;
  month: number | null;
  year: number | null;
  created_at: string;
  updated_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  color: string;
  initial_balance: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Receivable {
  id: string;
  user_id: string;
  person_name: string;
  description: string;
  amount: number;
  expected_date: string; // YYYY-MM-DD
  is_recurring: boolean;
  status: "pending" | "received";
  received_at: string | null;
  linked_transaction_id?: string | null;
  created_at: string;
  updated_at: string;
}
