-- =============================================================================
-- AUREO — MIGRACAO DA ETAPA 8: SUPER BOT PESSOAL DO TELEGRAM + RATEIOS VINCULADOS
-- =============================================================================
-- Como usar (se voce ja rodou o schema.sql anteriormente):
-- 1. No painel do Supabase, clique em "SQL Editor" no menu esquerdo.
-- 2. Clique em "New query".
-- 3. Cole TODO este arquivo e clique em "Run" (ou pressione Ctrl + Enter).
-- Este script e seguro para rodar mais de uma vez (usa IF NOT EXISTS).
-- =============================================================================

-- Permite vincular cobrancas de rateio em "receivables" ao gasto original em "transactions".
-- Assim, ao clicar em "Desfazer" no Telegram (ou excluir o gasto no app), os rateios vinculados
-- tambem sao removidos automaticamente.
ALTER TABLE public.receivables
  ADD COLUMN IF NOT EXISTS linked_transaction_id UUID REFERENCES public.transactions(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_receivables_linked_transaction_id
  ON public.receivables(linked_transaction_id)
  WHERE linked_transaction_id IS NOT NULL;
