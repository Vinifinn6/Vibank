import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "./env";

export function createClient() {
  const { url, anonKey, isConfigured } = getSupabaseEnv();

  if (!isConfigured) {
    throw new Error(
      "Supabase não configurado. Preencha o arquivo .env.local com a URL e a chave pública do seu projeto."
    );
  }

  return createBrowserClient(url, anonKey);
}
