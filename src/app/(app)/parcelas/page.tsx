import { Layers, TrendingDown } from "lucide-react";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import { formatCurrency } from "@/lib/format";

export const metadata = {
  title: "Parcelas",
};

export default function ParcelasPage() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
      <div className="lg:col-span-5 flex flex-col gap-gutter-xl">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Comprometido em parcelas este mês
            </span>
            <span className="inline-flex items-center px-gutter-md py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm tabular-nums">
              0 ativas
            </span>
          </div>

          <p className="font-headline text-headline-lg-mobile md:text-headline-lg">
            <SensitiveValue>{formatCurrency(0)}</SensitiveValue>
          </p>

          <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm">
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total restante somado
            </span>
            <span className="font-title text-title-md">
              <SensitiveValue>{formatCurrency(0)}</SensitiveValue>
            </span>
          </div>
        </article>
      </div>

      <div className="lg:col-span-7">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-lg">
          <div className="flex items-start justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-display text-headline-md">
                Linha do Tempo do Alívio
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Projeção dos próximos meses e controle das suas compras
                parceladas
              </p>
            </div>
            <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm shrink-0">
              <TrendingDown className="w-3.5 h-3.5" strokeWidth={1.5} />
              Em preparação
            </span>
          </div>

          <div className="rounded-lg bg-light-surface dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
            <div className="w-11 h-11 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <Layers className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div className="flex flex-col gap-gutter-xs max-w-sm">
              <span className="font-title text-title-md">
                Suas parcelas aparecerão aqui
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                A tabela de parcelas já está pronta no seu banco de dados. Nas
                próximas etapas, você acompanhará aqui cada parcela e verá mês a
                mês quando seu orçamento ganha fôlego.
              </p>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
