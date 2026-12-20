import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Sparkles,
  Wifi,
} from "lucide-react";
import { SensitiveValue } from "@/components/ui/sensitive-value";
import { getCategoryIcon } from "@/lib/category-icons";
import { formatCurrency } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Category } from "@/types/database";

export const metadata = {
  title: "Início",
};

export default async function HomePage() {
  const supabase = await createClient();
  let categories: Category[] = [];

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data } = await supabase
        .from("categories")
        .select("*")
        .eq("user_id", user.id)
        .order("type", { ascending: true })
        .order("name", { ascending: true });

      categories = (data as Category[] | null) ?? [];
    }
  }

  const expenseCategories = categories.filter((c) => c.type === "expense");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-section items-start">
      {/* Coluna Esquerda / Principal */}
      <div className="lg:col-span-7 flex flex-col gap-section min-w-0">
        {/* Resumo Mensal: Total do Mes */}
        <section aria-labelledby="monthly-summary-title">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-xl shadow-[var(--shadow-editorial)]">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm mb-gutter-md">
              <span
                id="monthly-summary-title"
                className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Total do Mês
              </span>

              <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                <Calendar className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="font-label text-label-sm tabular-nums">
                  Etapa 1 conectada
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-gutter-sm mb-gutter-lg">
              <p className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                <SensitiveValue>{formatCurrency(0)}</SensitiveValue>
              </p>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                de{" "}
                <SensitiveValue>{formatCurrency(0)}</SensitiveValue> definidos
              </span>
            </div>

            {/* Barra de progresso delicada */}
            <div className="flex flex-col gap-gutter-sm">
              <div
                role="progressbar"
                aria-valuenow={0}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progresso da meta mensal"
                className="w-full h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high overflow-hidden"
              >
                <div className="h-full w-0 rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300" />
              </div>
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-sm text-light-primary dark:text-dark-primary">
                  Teste o botão de privacidade no topo para borrá-lo
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  0%
                </span>
              </div>
            </div>
          </article>
        </section>

        {/* Meus Cartoes (Previa editorial para Etapa 2) */}
        <section
          aria-labelledby="my-cards-title"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-md">
            <h2
              id="my-cards-title"
              className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Meus Cartões
            </h2>
            <span className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm">
              Em breve na Etapa 2
            </span>
          </div>

          <div className="flex gap-gutter-lg overflow-x-auto no-scrollbar snap-x snap-mandatory pb-gutter-xs">
            {/* Cartao de Boas-vindas com materialidade fisica Aureo */}
            <div className="shrink-0 snap-start w-full sm:w-[320px]">
              <div className="relative rounded-xl p-gutter-xl bg-card-plum text-pure-off-white border border-card-plum-highlight shadow-[var(--shadow-editorial)] overflow-hidden">
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-pure-off-white/10 via-transparent to-deep-charcoal/25" />

                <div className="relative flex flex-col justify-between gap-gutter-xl">
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-title text-title-md text-pure-off-white">
                        Seu primeiro cartão
                      </span>
                      <span className="font-body text-body-sm text-pure-off-white/80">
                        Cores, limites e fechamento sob medida
                      </span>
                    </div>
                    <div className="flex items-center" aria-hidden="true">
                      <span className="w-5 h-5 rounded-full bg-pure-off-white/30 inline-block" />
                      <span className="w-5 h-5 rounded-full bg-pure-off-white/50 -ml-2 inline-block" />
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center gap-gutter-sm">
                        <span className="font-label text-label-sm text-pure-off-white/80">
                          Fatura atual
                        </span>
                        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container">
                          <Sparkles className="w-3 h-3" strokeWidth={1.5} />
                          <span className="font-label text-label-sm">
                            Pronto
                          </span>
                        </span>
                      </div>
                      <span className="font-title text-title-lg text-pure-off-white">
                        <SensitiveValue>{formatCurrency(0)}</SensitiveValue>
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-gutter-sm"
                      aria-hidden="true"
                    >
                      <Wifi
                        className="w-4 h-4 rotate-90 text-pure-off-white/60"
                        strokeWidth={1.5}
                      />
                      <div className="w-8 h-6 rounded-sm border border-golden-sand/80 bg-golden-sand/15" />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-gutter-sm border-t border-pure-off-white/15">
                    <span className="font-label text-label-sm tracking-wider uppercase text-pure-off-white/85">
                      Aureo Personalizável
                    </span>
                    <span className="font-label text-label-sm tabular-nums text-pure-off-white/85">
                      •••• 0000
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Segundo card convidativo */}
            <div className="shrink-0 snap-start w-[260px] flex">
              <div className="flex-1 rounded-xl p-gutter-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between gap-gutter-lg">
                <div className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <CreditCard className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-md">
                    Adicionar cartões
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Na Etapa 2 você poderá cadastrar todos os seus cartões com
                    cor personalizada e melhor dia de compra.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Coluna Direita / Secundaria */}
      <div className="lg:col-span-5 flex flex-col gap-section min-w-0">
        {/* Status da Conexao com o Supabase */}
        <section
          aria-labelledby="onboarding-status-title"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-md">
            <h2
              id="onboarding-status-title"
              className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Tudo Pronto por Aqui
            </h2>
            <Link
              href="/ajustes"
              className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-editorial"
            >
              <span className="font-label text-label-lg">Personalizar</span>
              <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
            </Link>
          </div>

          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-gutter-lg shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md">
            <div className="flex items-start gap-gutter-md">
              <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md">
                  Conta autenticada e protegida
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Seu perfil, seu tema e suas categorias iniciais já foram
                  criados automaticamente no banco de dados com segurança
                  individual.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Categorias Iniciais Criadas Automaticamente */}
        <section
          aria-labelledby="initial-categories-title"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-md">
            <h2
              id="initial-categories-title"
              className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Suas Categorias
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {categories.length} criadas
            </span>
          </div>

          <ul className="bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-gutter-lg divide-y divide-light-outline-variant dark:divide-dark-outline-variant shadow-[var(--shadow-editorial)]">
            {expenseCategories.length === 0 ? (
              <li className="py-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Nenhuma categoria encontrada ainda.
              </li>
            ) : (
              expenseCategories.slice(0, 6).map((category) => {
                const Icon = getCategoryIcon(category.icon);

                return (
                  <li
                    key={category.id}
                    className="py-gutter-md flex items-center justify-between gap-gutter-md"
                  >
                    <div className="flex items-center gap-gutter-md min-w-0">
                      <div className="w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                          {category.name}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Editável a qualquer momento
                        </span>
                      </div>
                    </div>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: category.color }}
                      aria-hidden="true"
                    />
                  </li>
                );
              })
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
