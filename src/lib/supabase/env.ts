export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  const isConfigured =
    url.length > 0 &&
    anonKey.length > 0 &&
    !url.includes("SEU-PROJETO") &&
    !anonKey.includes("SUA-CHAVE") &&
    (url.startsWith("https://") || url.startsWith("http://"));

  return { url, anonKey, isConfigured };
}
