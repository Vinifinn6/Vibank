import { BarChart2, PieChart } from "lucide-react";

export const metadata = {
  title: "Relatórios",
};

export default function RelatoriosPage() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
      <div className="lg:col-span-6">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-display text-headline-md">
                Gastos por Categoria
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Distribuição mensal com paleta terrosa
              </span>
            </div>
            <div className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <PieChart className="w-4 h-4" strokeWidth={1.5} />
            </div>
          </div>

          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Os gráficos interativos de rosca e evolução mensal (com Recharts)
            entrarão em cena assim que cadastrarmos os primeiros lançamentos nas
            próximas etapas.
          </p>
        </article>
      </div>

      <div className="lg:col-span-6">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-display text-headline-md">
                Metas e Orçamentos
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Meta global mensal e limites por categoria
              </span>
            </div>
            <div className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <BarChart2 className="w-4 h-4" strokeWidth={1.5} />
            </div>
          </div>

          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            A estrutura de metas já está salva no seu Supabase e será conectada
            a esta tela para acompanhar seu ritmo com tranquilidade.
          </p>
        </article>
      </div>
    </div>
  );
}
