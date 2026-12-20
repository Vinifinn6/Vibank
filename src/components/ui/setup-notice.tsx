import { Database, KeyRound, Terminal } from "lucide-react";

export function SetupNotice() {
  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex items-center justify-center p-page-margin">
      <div className="w-full max-w-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-sm">
          <span className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
            <KeyRound className="w-3.5 h-3.5" strokeWidth={1.5} />
            Configuração inicial
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg leading-tight">
            Falta conectar o Aureo ao Supabase
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            O aplicativo já está funcionando no seu computador, mas ainda precisa
            das duas chaves do seu projeto no Supabase dentro do arquivo{" "}
            <code className="px-1.5 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface text-body-sm">
              .env.local
            </code>
            .
          </p>
        </div>

        <ol className="flex flex-col gap-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-lg">
          <li className="flex items-start gap-gutter-md">
            <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-title text-title-md">
                1. Crie o projeto e rode o arquivo SQL
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No SQL Editor do Supabase, cole e execute o conteúdo de{" "}
                <code>supabase/schema.sql</code>.
              </span>
            </div>
          </li>

          <li className="flex items-start gap-gutter-md">
            <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-title text-title-md">
                2. Preencha o arquivo .env.local
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Salve <code>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> na raiz da pasta{" "}
                <code>E:\Fintech</code>.
              </span>
            </div>
          </li>

          <li className="flex items-start gap-gutter-md">
            <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
              <Terminal className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-title text-title-md">
                3. Reinicie o servidor e recarregue esta página
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Depois de salvar o arquivo, reinicie o comando no terminal e
                atualize o navegador.
              </span>
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
