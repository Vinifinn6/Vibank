# Regras Permanentes do Projeto — Aureo (Finanças Pessoais)

Este documento guarda as diretrizes permanentes do projeto **Aureo**. Ele deve ser seguido em todas as etapas futuras e atualizado ao final de cada entrega com o resumo do que foi concluído.

---

## 1. Modo Guia para Iniciante (Obrigatório)

O dono do projeto **não sabe programação**. Sempre que uma ação manual for necessária (criar algo no Supabase, copiar chaves, rodar um comando no terminal, colar código SQL ou criar/editar arquivos de configuração como `.env.local`):

1. Explicar em **português simples**, sem jargões técnicos desnecessários.
2. Fornecer um **passo a passo numerado e literal** (ex.: "Clique no botão X no canto esquerdo, depois cole o texto abaixo...").
3. Nunca assumir que o usuário sabe onde fica um menu, um botão ou como rodar comandos no terminal.
4. No Windows PowerShell, lembrar que o comando `npm.cmd` evita bloqueios da política de execução do PowerShell (`npm.ps1`).

---

## 2. Regra de ZERO Emojis (Rigorosa)

- É **estritamente proibido** usar emojis em qualquer parte da interface, botões, categorias, alertas, notificações, títulos ou placeholders.
- Todos os ícones devem vir exclusivamente da biblioteca **Lucide React**, com estética linear fina (`strokeWidth={1.5}`).

---

## 3. Stack Obrigatória (100% Gratuita)

- **Framework:** Next.js (App Router) + TypeScript
- **Estilização:** Tailwind CSS
- **Ícones:** Lucide React
- **Gráficos:** Recharts (para etapas futuras de relatórios e projeções)
- **Banco de Dados, Autenticação e Storage (apenas 1 foto de perfil):** Supabase (Plano Free)
- **Hospedagem / Deploy futuro:** GitHub + Vercel
- **Formato:** PWA Mobile-First (instalável em Android e iOS) e responsivo para Desktop

---

## 4. Estilo Visual — Warm Editorial Minimalism / Cozy Aesthetic

Referência visual completa na pasta `Design - G. Stitch/stitch_aureo_financial_pwa_design`.

- **Sensação:** Calma, tátil, editorial e acolhedora (como um caderno financeiro de papelaria fina). Zero visual genérico de fintech, zero neon, zero poluição visual.
- **Modo Claro (padrão — Linho Quente):**
  - Fundo principal: `#F7F5F0`
  - Cartões: `#FFFFFF`
  - Bordas finas (`1px`): `#E8E3DA`
  - Texto principal: `#1E1C1A` | Texto secundário: `#635E56` / `#7A746C`
  - Verde Sálvia (destaque positivo / metas): `#4E6E58`
  - Terracota Queimada (alertas / vencimentos): `#B85D43` / `#99452D`
  - Areia Dourada (detalhes sutis): `#C49A6C`
- **Modo Escuro (Café Expresso):**
  - Fundo principal: `#151412`
  - Cartões: `#1F1D1A`
  - Bordas finas (`1px`): `#343029`
  - Texto principal: `#F7F5F0` | Texto secundário: `#B1AAA1`
  - Sálvia escuro: `#91B39A` | Terracota suave: `#F78F72` | Areia dourada: `#ECBE8E`
- **Tipografia:**
  - Títulos editoriais e saudações: `Instrument Serif` (regular e itálico)
  - Interface, valores e controles: `Plus Jakarta Sans`
  - **Obrigatório:** aplicar `tabular-nums` em todos os valores monetários, percentuais, datas e finais de cartões.
- **Privacidade:** suporte global ao Modo Privacidade (desfoque suave sobre valores sensíveis).

---

## 5. Resumo do Progresso por Etapa

### Etapa 1 — Fundação, Design System, Banco de Dados e Autenticação (Concluída)
- Projeto Next.js (App Router) + TypeScript + Tailwind CSS + Lucide React + Recharts + Supabase SSR inicializado e configurado como PWA (`src/app/manifest.ts` e `public/icon.svg`).
- Design System completo do Aureo implementado em `src/app/globals.css` com fontes `Instrument Serif` e `Plus Jakarta Sans`, `tabular-nums`, Modo Claro (Linho Quente) padrão e Modo Escuro (Café Expresso) com persistência no navegador e no banco.
- Layout base responsivo construído:
  - **Mobile:** cabeçalho minimalista (avatar, saudação, data editorial, Modo Privacidade/Blur, alternador de tema, sino de notificações com indicador e atalho de ajustes) + barra inferior flutuante com 4 abas (`Início`, `Parcelas`, `Relatórios`, `Ajustes`) e botão central `+`.
  - **Desktop:** sidebar fixa elegante à esquerda + área principal centralizada.
- Arquitetura completa do banco de dados criada em `supabase/schema.sql` com RLS ativado para todas as 10 tabelas (`profiles`, `cards`, `accounts`, `categories`, `invoices`, `transactions`, `installments`, `receivables`, `budgets`, `notifications`), gatilho automático ao criar conta (cria perfil, 10 categorias iniciais personalizáveis e notificação de boas-vindas) e bucket seguro `avatars` no Storage.
- Autenticação por E-mail e Senha implementada (`/login` + `/auth/callback` + proteção de rotas no middleware) com tela editorial combinando com o app e tela amigável de aviso caso `.env.local` ainda não esteja preenchido.
- Tela inicial (`/`) exibindo as categorias iniciais criadas automaticamente no Supabase e tela de Ajustes (`/ajustes`) já permitindo editar nome, enviar foto de perfil para o bucket `avatars`, alternar tema, modo privacidade e toggles dos módulos opcionais.

### Etapa 2 — Estúdio de Cartões, Gestão de Categorias e Lançamento Rápido (Concluída)
- **Estúdio de Cartões Realistas (`/cartoes` + modal interativo):** cadastro, edição e exclusão de cartões salvos diretamente na tabela `cards` do Supabase, com pré-visualização ao vivo em proporção real (`aspect-ratio: 1.586`), acabamento fosco acetinado, chip minimalista em SVG, ícone contactless, nome impresso, últimos 4 dígitos opcionais e bandeira discreta (`Mastercard`, `Visa`, `Elo`, `Amex`).
- **Presets e Personalização Livre:** presets sofisticados (Nubank roxo ameixa fosco, Inter âmbar fosco, Itaú azul-marinho com filete âmbar, C6 carbono fosco, Santander bordô fosco) e modo "Personalizado" com paleta editorial + seletor livre de cor principal e gradiente, com ajuste automático de contraste do texto.
- **Carrossel na Home e Tela Dedicada do Cartão (`/cartoes/[id]`):** carrossel horizontal clicável na Home abrindo a tela individual de cada cartão com resumo de limite, datas de fechamento/vencimento e lista de lançamentos daquele cartão (pronta para o motor de faturas da Etapa 3).
- **Gestão 100% Personalizável de Categorias (`/ajustes/categorias`):** acessível em Ajustes (e por atalho na Home), permitindo criar, renomear, mudar tipo (despesa/receita), cor (16 tons terrosos/cozy + seletor livre), ícone (curadoria de 65 ícones Lucide com busca e filtros por grupo, zero emojis) e excluir qualquer categoria.
- **Modal de Lançamento Rápido (Botão `+` central):** drawer/modal fluido para registrar despesas (e receitas quando o módulo opcional está ativo) com máscara automática em R$ estilo app bancário, descrição, data com atalhos Hoje/Ontem, seletor visual de categorias, forma de pagamento (Cartão de Crédito com lista dos cartões cadastrados, Pix, Débito ou Dinheiro), toggle "Compra parcelada?" (2x até 24x com prévia do valor da parcela e gravação das parcelas em `installments`) e toggle "Gasto recorrente (mensal)?" com dia de cobrança mensal.
- **Últimos Lançamentos na Home:** resumo mensal real (`Total do Mês`) respeitando o Modo Privacidade e lista de últimos lançamentos clicáveis para editar ou excluir diretamente no banco Supabase.

### Etapa 3 — Motor de Faturas, Parcelamentos, Simulador e Próximos Prazos (Concluída)
- **Motor Matemático de Faturas (`src/lib/billing-engine.ts`):** implementação da regra real de cartão de crédito brasileiro com precisão em centavos inteiros, ajuste automático para meses de 28/29/30/31 dias (incluindo anos bissextos) e viradas de ano: compras anteriores ao `closing_day` entram na fatura do mês atual; compras no dia ou após o `closing_day` vão automaticamente para a fatura do mês seguinte (incluindo a 1ª parcela de compras parceladas). Vencimentos com `due_day <= closing_day` avançam automaticamente para o mês seguinte.
- **Tela de Detalhes do Cartão (`/cartoes/[id]`):** seletor de meses (passados, atual e projeções futuras), composição da fatura (Avulsas, Parcelas, Recorrentes), datas exatas de fechamento/vencimento, status (`Aberta`, `Fechada`, `Paga`), limite real comprometido vs disponível, botão **"Marcar fatura como paga"** (persiste em `invoices`, baixa as parcelas daquele mês em `installments` e destaca imediatamente o valor recalculado da próxima fatura somando compras após fechamento + parcelas ativas + recorrentes) e opção de desfazer pagamento.
- **Selo "Melhor Dia de Compra":** cálculo automático para cada cartão exibido de forma minimalista sobre os cartões físicos na Home, em `/cartoes` e nos detalhes do cartão (ex.: `"Melhor dia · 38 dias p/ pagar"`).
- **Tela Dedicada de Parcelamentos (`/parcelas`):** KPIs no topo (comprometido no mês + saldo total restante), gráfico **"Linha do Tempo do Alívio"** em Recharts (projeção de 6 ou 12 meses respeitando o Modo Privacidade e tema claro/escuro), lista detalhada com barra de progresso fina, contador `"X de Y pagas"`, valor da parcela, saldo restante, mês exato de quitação e ações de **Editar**, **Adiantar / Quitar** (1 a N parcelas ou quitação total) e **Excluir**.
- **Simulador "Posso Comprar Isso?":** drawer interativo dentro de `/parcelas` (zero escrita de compras simuladas no banco) comparando lado a lado o antes e depois de cada fatura futura, conferindo limite disponível do cartão e alertando caso ultrapasse a meta mensal do usuário (salva em `budgets` e também editável em Ajustes).
- **Próximos Prazos na Home:** card compacto listando automaticamente faturas em aberto próximas do vencimento e contas recorrentes ordenadas por urgência (`Vence hoje`, `Vence amanhã`, `Vence em X dias`, `Venceu há X dias`).
