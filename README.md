# Aureo — Finanças Pessoais

Um aplicativo web e instalável no celular (PWA) de finanças pessoais, com estética editorial calma, clara e personalizável. Controle cartões de crédito com fechamento real de fatura, parcelamentos, metas de gastos, relatórios interativos, extrato em CSV, contas bancárias (opcional) e valores a receber (opcional).

Este guia foi escrito para quem **não sabe programação** conseguir ter a própria cópia privada do Aureo funcionando no ar, **de graça**, em poucos minutos.

> **Seus dados ficam 100% isolados:** ao seguir este passo a passo, você cria o seu próprio banco de dados no Supabase e o seu próprio endereço na Vercel. Ninguém mais (nem o criador original do repositório) tem acesso aos seus lançamentos ou senhas.

---

## Sumário

1. [Você precisa do Antigravity?](#1-você-precisa-do-antigravity)
2. [Essencial vs. Opcional (o que fazer primeiro)](#2-essencial-vs-opcional-o-que-fazer-primeiro)
3. [Parte 1 — Essencial: colocar o app no ar](#3-parte-1--essencial-colocar-o-app-no-ar)
   - [Passo 1: Criar as contas gratuitas](#passo-1-criar-as-contas-gratuitas)
   - [Passo 2: Copiar o projeto para o seu GitHub (Fork)](#passo-2-copiar-o-projeto-para-o-seu-github-fork)
   - [Passo 3: Criar o banco de dados no Supabase](#passo-3-criar-o-banco-de-dados-no-supabase)
   - [Passo 4: Publicar o aplicativo na Vercel](#passo-4-publicar-o-aplicativo-na-vercel)
   - [Passo 5: Informar o endereço final ao Supabase](#passo-5-informar-o-endereço-final-ao-supabase)
   - [Passo 6: Criar sua conta no Aureo](#passo-6-criar-sua-conta-no-aureo)
   - [Passo 7: Instalar no celular como aplicativo (PWA)](#passo-7-instalar-no-celular-como-aplicativo-pwa)
4. [Parte 2 — Opcional: Notificações Push (app fechado)](#4-parte-2--opcional-notificações-push-app-fechado)
5. [Parte 3 — Opcional: Bot Pessoal no Telegram com IA](#5-parte-3--opcional-bot-pessoal-no-telegram-com-ia)
6. [Parte 4 — Opcional: Rodar no computador (com ou sem Antigravity)](#6-parte-4--opcional-rodar-no-computador-com-ou-sem-antigravity)
7. [Problemas comuns e soluções rápidas](#7-problemas-comuns-e-soluções-rápidas)
8. [Resumo de segurança e privacidade](#8-resumo-de-segurança-e-privacidade)
9. [Recursos e tecnologia](#9-recursos-e-tecnologia)

---

## 1. Você precisa do Antigravity?

**Não é obrigatório.** Se o seu objetivo é apenas usar o aplicativo igual ao original no navegador e no celular, você consegue fazer **100% da Parte 1 (Essencial) direto pelo navegador**, sem instalar nenhum programa no computador.

O **Antigravity** (ou outro editor com IA) só entra como um **atalho opcional** se você quiser:

- Gerar as chaves da Parte 2 (Notificações Push) ou configurar o webhook da Parte 3 (Telegram) com ajuda guiada, sem precisar decorar comandos.
- Rodar o aplicativo no seu próprio computador antes de publicar.
- Personalizar o projeto depois (trocar o nome "Aureo", mudar cores, ajustar o fuso horário ou pedir funções novas conversando em português).

> **Dica se você for usar o Antigravity:** depois de clonar o repositório e abrir a pasta no Antigravity, você pode colar esta mensagem no chat:
>
> `Quero colocar este projeto (Aureo) no ar seguindo o README.md. Não sei programação, então me guie passo a passo em português simples, começando pela Parte 1 (Essencial), e só avance para as partes opcionais se eu pedir.`

---

## 2. Essencial vs. Opcional (o que fazer primeiro)

Você pode começar **só pelo essencial** e usar o app imediatamente. As integrações opcionais podem ser ativadas a qualquer dia depois.

| Etapa | O que você ganha | Ferramentas (todas gratuitas) | Status |
| --- | --- | --- | --- |
| **Parte 1 — App Web + PWA** | Aplicativo completo no navegador e instalável no celular (Android e iPhone), cartões, faturas, parcelas, relatórios, metas, extrato CSV, foto de perfil, tema claro/escuro, modo privacidade, contas/receitas, dinheiro a receber e alertas dentro do sino. | GitHub + Supabase + Vercel | **Essencial** |
| **Parte 2 — Web Push** | Notificações automáticas na tela bloqueada do celular/PC mesmo com o app fechado (1x por dia, por volta de 08:00 BRT). | Chaves VAPID + Cron da Vercel | Opcional |
| **Parte 3 — Bot do Telegram + IA** | Lançar gastos, receitas e rateios por texto, áudio ou foto de notinha/Pix no Telegram, consultar resumos com IA, desfazer em 1 clique e receber resumo matinal apenas quando houver alerta. | Telegram + Google AI Studio (Gemini) | Opcional |
| **Parte 4 — Rodar localmente** | Testar ou editar o código no seu computador. | Node.js + Git (e opcionalmente Antigravity) | Opcional |

---

## 3. Parte 1 — Essencial: colocar o app no ar

Tempo estimado: **15 a 20 minutos**. Você só vai precisar de um navegador (Chrome, Edge, Safari, etc.).

### Passo 1: Criar as contas gratuitas

Crie uma conta gratuita (plano **Free / Hobby**, sem cartão de crédito) nestes 3 sites:

1. **GitHub:** [https://github.com](https://github.com) — guarda a sua cópia do código.
2. **Supabase:** [https://supabase.com](https://supabase.com) — guarda o seu banco de dados, login e foto de perfil.
3. **Vercel:** [https://vercel.com](https://vercel.com) — coloca o aplicativo no ar com um link `https://...vercel.app`.
   - *Dica:* na Vercel, clique em **"Continue with GitHub"** para entrar usando a mesma conta do GitHub. Isso deixa o Passo 4 muito mais fácil.

---

### Passo 2: Copiar o projeto para o seu GitHub (Fork)

1. Acesse o repositório no GitHub: [https://github.com/Vinifinn6/Vibank](https://github.com/Vinifinn6/Vibank)
   - *Atenção:* se a página aparecer como "404" (não encontrada), o repositório está privado — peça ao dono do repositório para deixar você como colaborador em `Settings -> Collaborators` ou liberar uma cópia.
2. No canto superior direito da página, clique no botão **"Fork"**.
3. Na tela seguinte, mantenha as opções padrão e clique em **"Create fork"**.
4. Pronto! Agora você tem uma cópia do projeto na **sua** conta do GitHub.

> **Prefere clonar direto para o computador?** Isso é opcional (veja a [Parte 4](#6-parte-4--opcional-rodar-no-computador-com-ou-sem-antigravity)). Para publicar na Vercel, o **Fork** direto pelo site já resolve tudo.

---

### Passo 3: Criar o banco de dados no Supabase

#### 3.1. Criar o projeto

1. Entre no painel do [Supabase](https://supabase.com/dashboard).
2. Clique em **"New project"**.
3. Escolha sua organização (já vem criada por padrão) e preencha:
   - **Name:** `aureo` (ou qualquer nome que você quiser).
   - **Database Password:** crie uma senha forte (guarde em um lugar seguro, embora você quase nunca precise digitá-la).
   - **Region:** escolha **`South America (São Paulo)`** (`sa-east-1`) para o aplicativo ficar mais rápido no Brasil.
4. Deixe o plano em **Free** e clique em **"Create new project"**.
5. Aguarde cerca de 1 a 2 minutos até o painel terminar de carregar.

#### 3.2. Criar as tabelas automaticamente (SQL)

1. No menu lateral esquerdo do Supabase, clique em **"SQL Editor"**.
2. Clique no botão **"New query"** (nova consulta).
3. Abra o arquivo [`supabase/schema.sql`](supabase/schema.sql) no seu repositório do GitHub, clique no botão de copiar todo o texto do arquivo (ícone de duas folhinhas) e **cole tudo** dentro do editor do Supabase.
4. Clique em **"Run"** (no canto inferior direito) ou pressione `Ctrl + Enter`.
5. Deve aparecer uma mensagem de sucesso (`Success. No rows returned`).

> **Importante:** se este é um projeto novo, **você só precisa rodar o `supabase/schema.sql`**. Os arquivos `migration_etapa6_notifications.sql` e `migration_etapa8_telegram.sql` são apenas para quem já tinha uma versão antiga do banco; tudo o que existe neles já está incluído dentro do `schema.sql`.

#### 3.3. Facilitar o login (opcional, mas recomendado para iniciantes)

Por padrão, o Supabase exige que você clique em um link enviado por e-mail antes de conseguir entrar. Se você quiser criar a conta e **entrar na hora**:

1. No menu esquerdo do Supabase, clique em **"Authentication"**.
2. Depois clique em **"Sign In / Providers"** (em algumas versões aparece como **"Providers"**) e abra **"Email"**.
3. Desative a opção **"Confirm email"**.
4. Clique em **"Save"** no final da página.

#### 3.4. Copiar as 2 chaves essenciais do Supabase

1. No menu esquerdo do Supabase, clique na engrenagem **"Project Settings"** e depois em **"API"** (ou **"API Keys"** / **"Data API"**, conforme a versão do painel).
2. Copie e deixe anotados em um bloco de notas temporário:
   - **Project URL** — parece com `https://abcdefghijkl.supabase.co`
   - **anon / public key** (ou **Publishable key**) — uma sequência longa de letras e números marcada como pública.

> **Cuidado:** nesta parte **não** copie a chave chamada **`service_role`** (ou **Secret key**). Ela só é usada se você ativar as Partes 2 ou 3 (opcionais).

---

### Passo 4: Publicar o aplicativo na Vercel

1. Entre no painel da [Vercel](https://vercel.com/dashboard).
2. Clique em **"Add New..."** e depois em **"Project"**.
3. Na lista **"Import Git Repository"**, procure o seu fork (`Vibank`) e clique em **"Import"**.
4. Na tela de configuração do projeto:
   - **Framework Preset:** deixe como `Next.js` (a Vercel detecta sozinha).
   - **Root Directory:** deixe padrão (`./`).
5. Abra a seção **"Environment Variables"** (variáveis de ambiente) e adicione **apenas estas 2 variáveis essenciais**:

| Name (nome exato) | Value (valor) |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Sua **Project URL** do Supabase (ex.: `https://abcdefghijkl.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sua chave **anon / public** do Supabase |

   *(Digite o nome no campo **Key**, cole o valor no campo **Value** e clique em **Add** para cada uma. Sem espaços antes ou depois e sem aspas.)*

6. Clique no botão **"Deploy"**.
7. Aguarde cerca de 1 a 2 minutos até aparecer a tela de comemoração com o link do seu aplicativo (algo como `https://vibank-seu-nome.vercel.app`).

---

### Passo 5: Informar o endereço final ao Supabase

Esse passo garante que o login e os retornos de sessão funcionem sempre no endereço correto:

1. Copie o endereço `https://...vercel.app` que a Vercel acabou de criar.
2. Volte ao painel do **Supabase** -> **"Authentication"** -> **"URL Configuration"**.
3. Em **Site URL**, cole o seu endereço da Vercel (ex.: `https://vibank-seu-nome.vercel.app`, sem barra no final).
4. Em **Redirect URLs**, clique em **"Add URL"** e adicione:
   - `https://vibank-seu-nome.vercel.app/**`
5. Clique em **"Save"**.

---

### Passo 6: Criar sua conta no Aureo

1. Abra o link do seu app (`https://vibank-seu-nome.vercel.app`).
2. Clique em **"Criar conta"** (ou alterne para a aba de cadastro).
3. Preencha seu nome, e-mail e uma senha com pelo menos 6 caracteres.
4. Ao entrar, o próprio Supabase já cria automaticamente para você:
   - Seu perfil com tema claro editorial (`Linho Quente`).
   - 10 categorias iniciais (todas editáveis e removíveis em `Ajustes -> Categorias`).
   - Uma notificação de boas-vindas no sino.

> **Módulos opcionais dentro do próprio app:** em **`Ajustes`**, você pode ligar ou desligar quando quiser:
> - **Saldo, Contas e Receitas** (`/contas`)
> - **Dinheiro a Receber / Divisão de Contas** (`/receber`)
> - **Tema** (Claro, Escuro ou Automático do sistema)
> - **Foto de perfil** (com recorte e ajuste de zoom)

**Pronto!** Concluindo a Parte 1, o aplicativo web já está funcionando do mesmo jeito que o original. As partes abaixo são totalmente opcionais.

---

### Passo 7: Instalar no celular como aplicativo (PWA)

- **No Android (Chrome):**
  1. Abra o link do seu app no Google Chrome.
  2. Toque nos três pontinhos (canto superior direito).
  3. Toque em **"Instalar aplicativo"** (ou **"Adicionar à tela inicial"**).
- **No iPhone (Safari):**
  1. Abra o link do seu app no **Safari** (precisa ser o Safari).
  2. Toque no ícone de **Compartilhar** (quadrado com seta para cima).
  3. Role para baixo e toque em **"Adicionar à Tela de Início"**.

Dentro do próprio app, em **`Ajustes`**, existe também o card **"Instalar no celular"** com esse guia rápido sempre à mão.

---

## 4. Parte 2 — Opcional: Notificações Push (app fechado)

Mesmo sem fazer esta parte, o **sino de notificações dentro do app** já avisa sobre faturas fechando, vencimentos, metas e valores a receber atrasados toda vez que você abre o Aureo.

Faça esta parte **somente** se quiser receber avisos na tela bloqueada do celular ou computador **mesmo com o aplicativo fechado**. O agendamento diário já está configurado em [`vercel.json`](vercel.json) para rodar automaticamente todo dia às `11:00 UTC` (`08:00` no horário de Brasília).

### Passo 1: Gerar as chaves VAPID (1 vez só)

Abra um terminal no computador (no Windows, pode ser o PowerShell) ou peça ajuda ao Antigravity:

- **Windows (PowerShell):**
  ```powershell
  npx.cmd web-push generate-vapid-keys
  ```
- **Mac ou Linux:**
  ```bash
  npx web-push generate-vapid-keys
  ```

*(Usar `npx.cmd` no Windows evita o erro de política de execução do PowerShell.)*

O terminal vai exibir duas linhas: **Public Key** e **Private Key**. Anote as duas.

### Passo 2: Pegar a `service_role` e criar uma senha para o Cron

1. No **Supabase**, vá em **`Project Settings -> API`** (ou `API Keys`).
2. Agora sim copie a chave secreta **`service_role`** (nunca compartilhe essa chave com ninguém).
3. Invente qualquer senha longa e aleatória usando apenas letras e números (ex.: 32 caracteres) para proteger a rota do agendamento diário. Esse será o seu `CRON_SECRET`.

### Passo 3: Adicionar as variáveis na Vercel

1. Abra seu projeto na **Vercel**.
2. Vá em **`Settings -> Environment Variables`**.
3. Adicione estas 5 variáveis:

| Name (nome exato) | Value (valor) |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | A **Public Key** gerada no Passo 1 |
| `VAPID_PRIVATE_KEY` | A **Private Key** gerada no Passo 1 |
| `VAPID_SUBJECT` | `mailto:seu-email@exemplo.com` (troque pelo seu e-mail) |
| `SUPABASE_SERVICE_ROLE_KEY` | Sua chave **`service_role`** do Supabase |
| `CRON_SECRET` | A senha aleatória criada no Passo 2 |

### Passo 4: Republicar (Redeploy) e ativar no app

1. Na Vercel, vá em **`Deployments`**.
2. Nos três pontinhos (`...`) do deploy mais recente, clique em **"Redeploy"** e confirme. *(Sempre que você altera variáveis na Vercel, precisa fazer Redeploy para elas entrarem em vigor.)*
3. Abra o seu aplicativo, vá em **`Ajustes -> Notificações e Lembretes`**, ative o interruptor, aceite a permissão do navegador e clique no botão de teste.
   - *Atenção no iPhone:* a Apple só libera notificações Push depois que o app foi adicionado à Tela de Início pelo Safari (Passo 7 da Parte 1).

> **Sobre o plano gratuito da Vercel:** no plano Hobby, o agendamento diário roda 1 vez por dia e pode variar alguns minutos dentro da janela configurada. Se você preferir checar em outro horário exato, é possível alterar o campo `"schedule"` em [`vercel.json`](vercel.json) (horário em UTC — Brasília é UTC-3).

---

## 5. Parte 3 — Opcional: Bot Pessoal no Telegram com IA

Esta integração é **totalmente opcional** e **100% gratuita**. Com ela, você ganha um bot privado no Telegram que:

- Entende **texto**, **áudio de voz** e **fotos** (cupom fiscal, nota ou print de Pix).
- Lança despesas (avulsas, parceladas ou recorrentes), receitas e rateios com outras pessoas automaticamente.
- Permite dar baixa em quem pagou e desfazer qualquer lançamento com 1 toque no botão **"Desfazer"**.
- Responde perguntas sobre seus gastos direto do seu banco no Supabase (ex.: *"quanto gastei de alimentação esse mês?"*).
- Responde comandos diretos sem gastar cota da IA: `/start`, `/ajuda`, `/resumo`, `/devendo` e `/vencimentos`.
- Envia **1 única mensagem matinal consolidada** apenas nos dias em que houver vencimento, melhor dia de compra hoje ou cobrança prevista para hoje (sem spam nos demais dias).
- **Segurança em 2 camadas:** só aceita requisições com sua senha secreta do webhook **e** ignora silenciosamente qualquer pessoa que não seja o seu `Chat ID`. As fotos e áudios são lidos apenas em memória e **não** ocupam espaço no seu Supabase Storage.

### Passo 1: Criar o bot no Telegram

1. Abra o Telegram e procure por **`@BotFather`** (perfil oficial com selo azul de verificado).
2. Clique em **Começar** (ou envie `/start`).
3. Envie o comando: `/newbot`
4. Escolha um **nome** para aparecer no chat (ex.: `Aureo Finanças`) e depois um **usuário** terminado em `bot` (ex.: `meu_aureo_financas_bot`).
5. O `@BotFather` vai responder com um código longo parecido com `1234567890:AAH...`. Esse é o seu **`TELEGRAM_BOT_TOKEN`**. Guarde em segredo.

### Passo 2: Descobrir o seu Chat ID numérico

1. No Telegram, procure por **`@userinfobot`** e envie `/start`.
2. Ele vai responder com alguns dados; copie o número ao lado de **`Id`** (apenas dígitos, ex.: `123456789`).
3. Esse é o seu **`TELEGRAM_ALLOWED_CHAT_ID`**. É ele que trava o bot para obedecer somente a você.

### Passo 3: Criar a chave gratuita da IA (Google AI Studio)

1. Acesse [https://aistudio.google.com](https://aistudio.google.com) e entre com sua conta Google (não exige cartão de crédito).
2. Clique em **"Get API key"** -> **"Create API key"**.
3. Copie a chave gerada. Esse é o seu **`GEMINI_API_KEY`**.

### Passo 4: Copiar o seu User ID no Supabase

1. Primeiro certifique-se de já ter criado a sua conta no Aureo (Passo 6 da Parte 1).
2. No painel do **Supabase**, vá em **`Authentication -> Users`**.
3. Na linha do seu e-mail, copie o código da coluna **`User UID`** (formato `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).
4. Esse é o seu **`TELEGRAM_OWNER_USER_ID`**.
5. Se você **não** fez a Parte 2 antes, copie também a chave **`service_role`** em **`Project Settings -> API`** (esse é o `SUPABASE_SERVICE_ROLE_KEY`).

### Passo 5: Inventar a senha secreta do webhook

Crie uma senha aleatória longa (ex.: 32 caracteres) usando **somente** letras sem acento (`a-z`, `A-Z`), números (`0-9`), hífen (`-`) ou sublinhado (`_`). Esse é o seu **`TELEGRAM_WEBHOOK_SECRET`**.

*(Não use símbolos como `@`, `#`, `?`, `&` ou espaços, porque o Telegram rejeita caracteres fora desse padrão.)*

### Passo 6: Cadastrar as variáveis na Vercel

No seu projeto da **Vercel**, vá em **`Settings -> Environment Variables`** e adicione:

| Name (nome exato) | Value (valor) | Obrigatório para o bot? |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Token gerado pelo `@BotFather` | Sim |
| `TELEGRAM_WEBHOOK_SECRET` | Sua senha secreta do Passo 5 | Sim |
| `TELEGRAM_ALLOWED_CHAT_ID` | Seu número `Id` do `@userinfobot` | Sim |
| `TELEGRAM_OWNER_USER_ID` | Seu `User UID` do Supabase | Sim |
| `GEMINI_API_KEY` | Chave criada no Google AI Studio | Sim |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave `service_role` do Supabase *(pule se já adicionou na Parte 2)* | Sim |
| `CRON_SECRET` | Senha aleatória *(pule se já adicionou na Parte 2)* | Apenas para o resumo matinal automático |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` (padrão do projeto) | Opcional |

### Passo 7: Fazer Redeploy na Vercel

1. Vá em **`Deployments`** na Vercel.
2. Nos três pontinhos (`...`) do último deploy, clique em **"Redeploy"** e aguarde terminar.

### Passo 8: Conectar o Telegram ao seu app (setWebhook)

Agora falta avisar ao Telegram qual é o endereço do seu aplicativo. Você só faz isso **uma única vez**.

Monte este endereço substituindo **exatamente** os 3 trechos em maiúsculo (mantendo `bot` colado antes do token, sem espaços):

```text
https://api.telegram.org/botSEU_TELEGRAM_BOT_TOKEN/setWebhook?url=https://SEU-APP.vercel.app/api/telegram/webhook&secret_token=SUA_TELEGRAM_WEBHOOK_SECRET
```

Exemplo fictício de como fica preenchido:
```text
https://api.telegram.org/bot123456:AAHxyz.../setWebhook?url=https://vibank-joao.vercel.app/api/telegram/webhook&secret_token=MinhaSenhaLonga_2027_XyZ
```

1. Abra esse link em uma **aba anônima** do navegador (para o token não ficar salvo no histórico) ou peça para o Antigravity executar a chamada.
2. Deve aparecer na tela:
   ```json
   {"ok":true,"result":true,"description":"Webhook was set"}
   ```
3. Se aparecer `"ok":true`, está conectado!

### Passo 9: Testar o seu bot

Abra uma conversa com o seu novo bot no Telegram e teste:

- `/start` ou `/ajuda` — lista todos os comandos.
- `Gastei 45 reais no almoço no pix` — registra uma despesa com botão **Desfazer**.
- `Paguei 120 da pizza no cartão e o Pedro me deve 60` — registra a despesa e cria o rateio em *A Receber* vinculado ao gasto.
- Envie um **áudio de voz** dizendo um gasto ou uma **foto de comprovante Pix / cupom fiscal**.
- Pergunte: `Quanto gastei de alimentação esse mês?`
- Use os comandos rápidos (sem gastar IA): `/resumo`, `/devendo` e `/vencimentos`.

> **Observação sobre fuso horário:** atualmente a interpretação de datas do bot do Telegram usa `America/Fortaleza` e o motor de alertas in-app usa `America/Sao_Paulo` (ambos UTC-3, sem horário de verão). Se você morar em outro fuso do Brasil, pode pedir ao Antigravity para ajustar em `src/lib/telegram-ai.ts` e `src/lib/notifications-engine.ts`.

---

## 6. Parte 4 — Opcional: Rodar no computador (com ou sem Antigravity)

Você **não precisa** desta parte para usar o Aureo pela internet. Ela serve apenas se quiser abrir o projeto no seu PC para testar, gerar chaves ou fazer alterações no código.

### Pré-requisitos
- [Node.js](https://nodejs.org) (versão LTS)
- [Git](https://git-scm.com)
- (Opcional) Antigravity ou VS Code

### Passos

1. **Baixe o projeto (clone):**
   ```bash
   git clone https://github.com/SEU-USUARIO/Vibank.git
   cd Vibank
   ```
   *(Troque `SEU-USUARIO` pelo seu nome de usuário do GitHub depois de fazer o Fork.)*

2. **Instale as dependências:**
   - **Windows (PowerShell):**
     ```powershell
     npm.cmd install
     ```
   - **Mac ou Linux:**
     ```bash
     npm install
     ```

3. **Configure as chaves locais:**
   - Copie o arquivo [`.env.local.example`](.env.local.example) e renomeie a cópia para **`.env.local`** (na mesma pasta raiz).
   - Preencha pelo menos `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - *Nunca envie o arquivo `.env.local` para o GitHub!* Ele já está bloqueado no [`.gitignore`](.gitignore) para sua proteção.

4. **Inicie o servidor local:**
   - **Windows (PowerShell):**
     ```powershell
     npm.cmd run dev
     ```
   - **Mac ou Linux:**
     ```bash
     npm run dev
     ```

5. Abra **`http://localhost:3000`** no navegador.

---

## 7. Problemas comuns e soluções rápidas

- **Aparece a tela "Falta conectar o Aureo ao Supabase":**
  - Confira se as duas variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` estão preenchidas exatamente com esses nomes (na Vercel ou no `.env.local`).
  - Na Vercel, faça **Redeploy** após salvar variáveis.

- **"Seu e-mail ainda não foi confirmado" ao tentar entrar:**
  - Verifique a caixa de entrada e o spam **ou** desative a confirmação no Supabase em `Authentication -> Sign In / Providers -> Email -> Confirm email` (Passo 3.3 da Parte 1).

- **Alterei uma variável na Vercel e nada mudou:**
  - Variáveis de ambiente na Vercel só passam a valer após um novo deploy. Vá em `Deployments -> ... -> Redeploy`.

- **O bot do Telegram não responde nada:**
  - Confira se o `setWebhook` retornou `"ok":true`.
  - Confira se `TELEGRAM_ALLOWED_CHAT_ID` está igual ao número `Id` do `@userinfobot` (sem espaços). Se estiver diferente, o bot ignora de propósito por segurança.
  - Confira se `TELEGRAM_WEBHOOK_SECRET` na Vercel é exatamente igual ao `secret_token` usado no `setWebhook`.
  - Confira se `TELEGRAM_OWNER_USER_ID` é o `User UID` correto da sua conta em `Authentication -> Users`.
  - Confira se `GEMINI_API_KEY` e `SUPABASE_SERVICE_ROLE_KEY` estão preenchidas e se houve **Redeploy** depois.

- **Erro no PowerShell do Windows dizendo que "a execução de scripts foi desabilitada":**
  - Troque `npm` por **`npm.cmd`** e `npx` por **`npx.cmd`**.

- **Depois de muito tempo sem abrir, o aplicativo parou de carregar os dados:**
  - No plano gratuito do Supabase, projetos ficam pausados após 7 dias sem nenhum acesso. Basta entrar no painel do Supabase e clicar em **"Restore project"** (nenhum dado é perdido).

---

## 8. Resumo de segurança e privacidade

- **Isolamento total por usuário (RLS):** todas as tabelas do banco (`profiles`, `cards`, `accounts`, `categories`, `invoices`, `transactions`, `installments`, `receivables`, `budgets`, `notifications` e `push_subscriptions`) têm **Row Level Security** ativado no `supabase/schema.sql`.
- **Chaves secretas protegidas:** o `.gitignore` impede que `.env` e `.env*.local` sejam enviados para o GitHub. As chaves `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` e `GEMINI_API_KEY` só existem no servidor da Vercel.
- **Foto de perfil enxuta:** ao enviar um avatar, o próprio navegador recorta em `400x400 px` e comprime para menos de `150 KB` antes de salvar; ao trocar a foto, a antiga é apagada automaticamente.
- **Sem armazenamento extra no Telegram:** fotos de notas/Pix e áudios enviados ao bot são convertidos em memória apenas para leitura da IA e descartados em seguida.

---

## 9. Recursos e tecnologia

- **Principais telas:**
  - **Início (`/`):** resumo do mês, meta global, carrossel de cartões com "melhor dia de compra", próximos prazos e últimos lançamentos.
  - **Cartões (`/cartoes` e `/cartoes/[id]`):** estúdio visual de cartões, fechamento/vencimento real, faturas por mês, marcar como paga e limite disponível.
  - **Parcelas (`/parcelas`):** linha do tempo do alívio (6 ou 12 meses), adiantar/quitar parcelas e simulador *"Posso Comprar Isso?"*.
  - **Relatórios (`/relatorios`):** gastos por categoria, evolução mensal, divisão por cartão/método e metas de gastos.
  - **Extrato (`/extrato`):** busca, filtros combináveis e exportação em CSV (UTF-8 com `;`, pronto para Excel e Google Sheets).
  - **Contas (`/contas`)** *(opcional em Ajustes)*: saldo inicial, receitas e comparativo Entradas vs. Saídas.
  - **A Receber (`/receber`)** *(opcional em Ajustes)*: controle de divisões de contas e cobranças avulsas ou mensais com baixa em 1 clique.
  - **Ajustes (`/ajustes` e `/ajustes/categorias`):** perfil, recorte de foto, tema (Claro/Escuro/Sistema), categorias personalizáveis, instalação PWA e notificações.
- **Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Lucide React · Recharts · Supabase (Auth, Postgres + RLS, Storage) · Vercel · Web Push · Google AI Studio (`@google/genai`).
