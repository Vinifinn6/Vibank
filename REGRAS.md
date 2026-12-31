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

### Etapa 4 — Relatórios Interativos, Metas de Gastos, Extrato Completo (CSV) e Modo Privacidade (Concluída)
- **Motor de Relatórios e Exportação (`src/lib/reports-engine.ts` e `src/lib/csv-export.ts`):** agregação mensal de consumo por competência (data do gasto para avulsas, início para recorrentes e 1 parcela por mês a partir da compra para parceladas, garantindo que compras feitas após o fechamento do cartão já contem no mês atual em Home, Metas e Relatórios enquanto as faturas de cartão em `/cartoes/[id]` e Próximos Prazos mantêm a regra exata de fechamento/vencimento) e gerador de CSV UTF-8 com BOM (`;`, vírgula decimal e datas `DD/MM/AAAA`) compatível com Excel em português e Google Sheets.
- **Tela de Relatórios com Gráficos Interativos (`/relatorios`):**
  - Filtros por período (`Este mês`, `Mês passado`, `Últimos 3 meses`, `Últimos 6 meses`, `Este ano`) e filtro opcional por cartão ou método de pagamento.
  - Insights objetivos no topo (Total no período, Maior categoria, Variação percentual vs período anterior e Média de gasto diário).
  - **Gráfico 1 — Gastos por Categoria:** Donut Chart interativo em Recharts com tooltip elegante e lista lateral com cor personalizada do usuário, ícone Lucide, porcentagem e valor exato.
  - **Gráfico 2 — Evolução Mensal:** gráfico de área suave em Recharts comparando os últimos 6 meses mês a mês (com linha tracejada discreta indicando a meta mensal quando configurada).
  - **Gráfico 3 — Divisão por Cartão e Método:** barras horizontais limpas em Recharts com cores dos cartões e métodos diretos, tooltip e resumo percentual.
- **Sistema de Metas de Gastos (`/relatorios?aba=metas` + barra na Home):** definição, edição e remoção da Meta Global Mensal e de Metas Individuais por Categoria salvas na tabela `budgets` do Supabase (mantendo `categories.monthly_budget` sincronizado), com barras de progresso limpas que mudam suavemente de cor (verde sálvia até 75%, âmbar entre 75% e 95%, terracota acima de 95% ou estourada) e barra discreta da Meta Global integrada no card principal da Home.
- **Extrato Completo (`/extrato`):** acessível pela Sidebar Desktop, pela Home (`Extrato`) e por Relatórios (`Extrato completo`), com busca instantânea por nome do gasto ou nota (ignorando acentos e maiúsculas), filtros combináveis por categoria, cartão/método, mês e tipo (`À vista`, `Parcelado`, `Recorrente`), clique para editar qualquer lançamento e botão **"Exportar CSV"** baixando todos os lançamentos filtrados.
- **Modo Privacidade (Blur) Global e Persistente:** botão de olho no cabeçalho conectado a todos os valores monetários (`R$`) do aplicativo (incluindo gráficos, tooltips, metas, simulador, parcelamentos e extrato), salvo simultaneamente no navegador (`localStorage` + atributo `data-privacy` sem flash ao recarregar) e na tabela `profiles` do Supabase para nunca resetar ao trocar de tela.

### Etapa 5 — Personalização Completa do Perfil, Editor de Foto e Módulos Opcionais (Concluída)
- **Perfil + Editor de Foto Integrado (`src/components/settings/avatar-crop-modal.tsx` e `src/lib/avatar-crop.ts`):**
  - Edição do Nome de Exibição em Ajustes (`/ajustes`) refletida imediatamente na saudação da Home e como titular padrão ao criar novos cartões.
  - Upload com editor interativo usando `react-easy-crop`: recorte circular 1:1, arraste e zoom (touch no celular e mouse/controle deslizante no desktop).
  - Redimensionamento via Canvas no navegador para no máximo `400x400 px` com compressão adaptativa em WebP (fallback JPEG) garantindo arquivos abaixo de `150 KB` antes do envio ao Supabase Storage (`avatars`).
  - Limpeza automática de fotos antigas do bucket `avatars` ao trocar ou remover a foto, mantendo sempre no máximo 1 arquivo armazenado por usuário.
- **Central de Módulos Opcionais ("Personalizar Recursos" em `/ajustes`):** switches salvos na tabela `profiles` do Supabase; quando desligados, permanecem totalmente ocultos sem poluir Home, Sidebar, Modal `+` ou Relatórios.
  - **Módulo 1 — Saldo, Contas e Receitas (`/contas`, `src/lib/accounts-engine.ts`):** cadastro/edição/exclusão de contas bancárias e carteira com saldo inicial e cor personalizada, registro de receitas e vínculo de conta no botão `+` (incluindo receitas recorrentes), card elegante de **"Saldo Total nas Contas"** na Home e comparativo gráfico **"Entradas vs Saídas"** (últimos 6 meses + balanço líquido e taxa de economia) nos Relatórios (`/relatorios`).
  - **Módulo 2 — Dinheiro a Receber / Divisão de Contas (`/receber`):** gestão de valores que amigos ou familiares devem ao usuário (avulsos ou mensais recorrentes com geração automática do próximo mês ao receber), filtros Pendentes/Recebidos/Todos com busca, KPIs do mês, botão **"Recebido" em 1 clique**, card compacto na Home e integração opcional com o Módulo 1 para somar automaticamente o valor recebido em uma conta escolhida.
- **Personalização Visual de Tema (3 opções persistidas):** seletor **Claro Aconchegante** (padrão), **Escuro Expresso** e **Automático do Sistema** (reagindo em tempo real ao tema do dispositivo sem flash ao recarregar) salvo em `profiles.theme_preference` no Supabase.

### Etapa 6 — PWA Premium (Android & iOS), Central de Notificações, Web Push e Revisão Mobile (Concluída)
- **PWA Instalável Premium (Android & iOS):**
  - Manifesto completo em `src/app/manifest.ts` (`display: "standalone"`, `orientation: "portrait"`, `lang: "pt-BR"`, `background_color` / `theme_color` em Linho Quente) e ícones editoriais minimalistas sem emojis em PNG e SVG (`public/icon.svg`, `public/apple-touch-icon.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png` e `public/icons/badge-72.png`).
  - Meta tags específicas para iOS (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-touch-icon`), `viewportFit: "cover"` e sincronização dinâmica de `<meta name="theme-color">` conforme o tema claro (`#F7F5F0`) ou escuro (`#151412`).
  - Service Worker leve e seguro (`public/sw.js` + `src/components/pwa/pwa-register.tsx` + cabeçalhos `no-cache` em `next.config.ts`) que habilita a instalação nativa e Web Push sem fazer cache agressivo de páginas/chunks do Next.js (evitando quebrar atualizações futuras na Vercel), com página editorial amigável caso o usuário fique sem internet.
  - Guia visual discreto **"Instalar no celular"** em Ajustes (`src/components/settings/install-pwa-card.tsx`) com detecção de app instalado, botão direto de instalação no Android/Chrome quando disponível e passo a passo em 2 etapas para iPhone (Safari) e Android (Chrome).
- **Central de Notificações In-App + Web Push + Cron Gratuito:**
  - Motor unificado (`src/lib/notifications-engine.ts`) gerando alertas automáticos deduplicados via `event_key` no fuso de Brasília (`America/Sao_Paulo`) para: (a) fechamento de fatura, (b) faturas e contas recorrentes vencendo conforme os dias de antecedência escolhidos (padrão: 3 dias, 1 dia e hoje) ou em atraso, (c) metas global e por categoria atingindo 80% ou 100%, e (d) valores "A Receber" atrasados quando o módulo está ativo.
  - Central de Notificações no sino do topo (`src/components/notifications/notifications-drawer.tsx`) com ícones Lucide por tipo, clique direto para a tela relacionada, marcar individualmente como lida, marcar todas como lidas e **Limpar tudo** (com `is_dismissed` para não reaparecer no mesmo ciclo).
  - Seção **"Notificações e Lembretes"** em Ajustes (`src/components/settings/notifications-settings-card.tsx`) com fluxo amigável de permissão (incluindo aviso claro no iPhone/Safari sobre adicionar à Tela de Início antes), seleção de dias de antecedência (`7`, `5`, `3`, `1`, `No dia`), toggles por tipo de alerta e botão de teste imediato.
  - Infraestrutura completa de Web Push (`src/lib/push-server.ts`, `/api/push/subscribe`, `/api/push/test`, `/api/notifications/sync`) e agendamento diário gratuito na Vercel (`vercel.json` + `/api/cron/notifications`) com migração SQL idempotente em `supabase/migration_etapa6_notifications.sql` (e `supabase/schema.sql` atualizado).
- **Revisão Mobile (360px a 430px) e Áreas Seguras (`safe-area`):**
  - Aplicação de `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` no cabeçalho, barra de navegação flutuante inferior e todos os modais/drawers (`sheet-safe`, `sheet-safe-padded`, `drawer-safe`).
  - Ajustes finos para telas estreitas (360px–430px) no cabeçalho, barra inferior em 5 colunas, cartões físicos (`PhysicalCard`), detalhes de fatura, gráficos Recharts (Donut, Evolução Mensal, Barras Horizontais e Linha do Tempo do Alívio), seletores de bandeira e listas de Ajustes.

### Etapa 8 — Super Bot Pessoal do Telegram com Google AI Studio (Concluída)
- **Integração Gratuita com Google AI Studio (`@google/genai` + `src/lib/telegram-ai.ts`):**
  - Modelo padrão configurável via `GEMINI_MODEL || "gemini-3.5-flash-lite"` usando Structured Outputs (`responseMimeType: "application/json"` + `responseSchema`), fuso `America/Fortaleza`, contexto real do usuário (`categories`, `cards`, `receivables` pendentes) e retry automático curto (`1,5s`) em caso de erro temporário ou `429`.
  - Suporte multimodal completo sem salvar mídia no Supabase Storage: texto livre, mensagens de voz/áudio (`inlineData` em memória) e fotos de cupons/notas ou prints de Pix com legenda opcional (`inlineData` descartado logo após a extração).
- **Webhook Seguro em 2 Camadas (`src/app/api/telegram/webhook/route.ts` + `src/lib/telegram-client.ts` + `src/lib/telegram-bot.ts`):**
  - Validação criptográfica (`timingSafeEqual`) do cabeçalho `x-telegram-bot-api-secret-token` (`401` se inválido) e trava estrita por `TELEGRAM_ALLOWED_CHAT_ID` (ignora silenciosamente terceiros com `200 OK` sem chamar a IA nem consultar o banco), com rota pública liberada no middleware (`src/lib/supabase/middleware.ts`).
  - Comandos diretos sem gasto de IA: `/start` e `/ajuda`, `/resumo`, `/devendo` (com botões inline para dar baixa com 1 toque) e `/vencimentos` (próximos 7 dias e atrasados).
  - Ações inteligentes via Gemini: `add_expense` (avulso, parcelado via `src/lib/billing-engine.ts`, recorrente e combo gasto + rateio em `receivables` via `linked_transaction_id`), `add_receivable`, `mark_receivable_paid` (com resolução de ambiguidade via botões inline), `add_income` (com aviso gentil quando o módulo de receitas estiver desativado) e `query_finances` (consultas reais no Supabase para gastos do mês, por categoria, por termo, parcelas e a receber), sempre com zero emojis e botão inline **"Desfazer"** em toda gravação.
  - Migração idempotente `supabase/migration_etapa8_telegram.sql` (e `supabase/schema.sql` atualizado) adicionando `linked_transaction_id` em `public.receivables` (com fallback automático caso o SQL ainda não tenha sido aplicado).
- **Alertas Matinais Consolidados no Telegram (`/api/cron/notifications/route.ts`):**
  - Integrado ao Cron diário existente na Vercel: envia 1 única mensagem matinal consolidada no Telegram apenas nos dias em que houver faturas/contas vencendo dentro de `notify_days_before` (ou hoje/atrasadas), cartão entrando no "Melhor dia de compra" hoje ou cobrança em `receivables` prevista para hoje (sem spam nos demais dias).
- **Otimização de Velocidade e Navegação Mobile Dinâmica:**
  - Eliminação de chamadas duplicadas de autenticação (`supabase.auth.getUser()`) entre `middleware.ts`, `layout.tsx` e todas as páginas via encaminhamento seguro de sessão validada + `React.cache()` em `src/lib/supabase/server.ts`, reduzindo round-trips de rede a cada troca de aba.
  - Cache local de rotas dinâmicas (`experimental.staleTimes` em `next.config.ts`), prefetch em segundo plano das abas ativas, adiamento não-bloqueante do sync de notificações, esqueleto editorial (`src/app/(app)/loading.tsx`) e barra fina de resposta imediata no clique.
  - Barra flutuante mobile dinâmica em `src/components/layout/app-shell.tsx`: oculta suavemente ao rolar para baixo, ao focar campos de texto/teclado mobile ou ao abrir modais, e reaparece ao rolar para cima ou no topo/fim da página.
  - Botão **Menu** (`LayoutGrid`) na barra mobile abrindo painel inferior ("Todas as abas") com acesso completo a 100% das abas do desktop (`Início`, `Cartões`, `Contas`, `Parcelas`, `A Receber`, `Relatórios`, `Extrato`, `Ajustes` e `Sair`).
