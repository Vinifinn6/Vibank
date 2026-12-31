import { cache } from "react";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getSupabaseEnv } from "./env";

export interface AuthenticatedServerUser {
  id: string;
  email: string | null;
}

export const createClient = cache(async () => {
  const { url, anonKey, isConfigured } = getSupabaseEnv();

  if (!isConfigured) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options: CookieOptions;
        }>
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Em Server Components somente leitura, a atualizacao de cookies e feita pelo middleware.
        }
      },
    },
  });
});

/**
 * Reaproveita o usuario ja validado pelo middleware nesta mesma requisicao (0 ms de rede)
 * e faz fallback seguro para supabase.auth.getUser() com deduplicacao por requisicao.
 */
export const getRequestUser = cache(
  async (): Promise<AuthenticatedServerUser | null> => {
    const headerStore = await headers();
    const uid = headerStore.get("x-aureo-uid");
    if (uid) {
      return {
        id: uid,
        email: headerStore.get("x-aureo-uemail") || null,
      };
    }

    const supabase = await createClient();
    if (!supabase) return null;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;
    return {
      id: user.id,
      email: user.email ?? null,
    };
  }
);
