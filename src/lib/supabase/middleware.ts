import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

const PUBLIC_PATHS = [
  "/login",
  "/auth/callback",
  "/api/cron",
  "/api/telegram/webhook",
];

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Rotas de cron e webhook do Telegram possuem autenticacao propria por cabecalho/segredo
  if (
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/api/telegram/webhook")
  ) {
    return NextResponse.next({ request });
  }

  const { url, anonKey, isConfigured } = getSupabaseEnv();

  // Remove qualquer cabecalho interno forjado pelo cliente antes de validar a sessao
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-aureo-uid");
  requestHeaders.delete("x-aureo-uemail");

  // Se o .env.local ainda nao foi preenchido, permite abrir a tela amigavel de orientacao
  if (!isConfigured) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  let pendingCookies: Array<{
    name: string;
    value: string;
    options: CookieOptions;
  }> = [];

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options: CookieOptions;
        }>
      ) {
        pendingCookies = cookiesToSet;
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        requestHeaders.set("cookie", request.cookies.toString());
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublicPath = PUBLIC_PATHS.some((path) => pathname.startsWith(path));

  if (!user && !isPublicPath) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  if (user && pathname.startsWith("/login")) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    return NextResponse.redirect(homeUrl);
  }

  if (user) {
    requestHeaders.set("x-aureo-uid", user.id);
    requestHeaders.set("x-aureo-uemail", user.email ?? "");
  }

  const supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  });

  pendingCookies.forEach(({ name, value, options }) =>
    supabaseResponse.cookies.set(name, value, options)
  );

  return supabaseResponse;
}
