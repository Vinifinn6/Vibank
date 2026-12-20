import { SettingsPanel } from "@/components/settings/settings-panel";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Ajustes",
};

export default async function AjustesPage() {
  const supabase = await createClient();
  let email = "";

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    email = user?.email ?? "";
  }

  return <SettingsPanel userEmail={email} />;
}
