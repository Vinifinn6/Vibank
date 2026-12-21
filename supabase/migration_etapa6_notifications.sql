-- =============================================================================
-- AUREO — MIGRACAO DA ETAPA 6: NOTIFICACOES AUTOMATICAS E WEB PUSH (PWA)
-- =============================================================================
-- Como usar (se voce ja rodou o schema.sql anteriormente):
-- 1. No painel do Supabase, clique em "SQL Editor" no menu esquerdo.
-- 2. Clique em "New query".
-- 3. Cole TODO este arquivo e clique em "Run" (ou pressione Ctrl + Enter).
-- Este script e seguro para rodar mais de uma vez (usa IF NOT EXISTS).
-- =============================================================================

-- 1. Preferencias de notificacao no perfil do usuario
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS notify_days_before SMALLINT[] NOT NULL DEFAULT ARRAY[3, 1, 0]::SMALLINT[],
  ADD COLUMN IF NOT EXISTS notify_invoice_closing BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_budget_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_receivables_overdue BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Colunas extras na tabela notifications para evitar duplicidade, suportar
--    "Limpar tudo" sem reaparecer o mesmo alerta e rastrear envio de Push
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS event_key TEXT,
  ADD COLUMN IF NOT EXISTS action_url TEXT,
  ADD COLUMN IF NOT EXISTS is_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS push_sent_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_event_key
  ON public.notifications(user_id, event_key)
  WHERE event_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_user_visible
  ON public.notifications(user_id, is_dismissed, trigger_at DESC);

-- 3. Tabela de inscricoes de Web Push por aparelho (celular, tablet, computador)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions(user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_subscriptions_all_own" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_all_own" ON public.push_subscriptions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_push_subscriptions_updated_at ON public.push_subscriptions;
CREATE TRIGGER trg_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
