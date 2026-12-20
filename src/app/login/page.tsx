import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { SetupNotice } from "@/components/ui/setup-notice";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Entrar",
};

export default async function LoginPage() {
  const { isConfigured } = getSupabaseEnv();

  if (!isConfigured) {
    return <SetupNotice />;
  }

  const supabase = await createClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      redirect("/");
    }
  }

  return <AuthForm />;
}
