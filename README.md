# Home Play 🦡🐿️

Jogo da casa para o Rafael e a Wendy: cada um tem suas tarefas fixas (meta de **100 pontos por semana**),
tarefas bônus ⭐ que somam um extra, e quem fizer mais pontos no mês usa o cartão.

Web app feito para celular (pode ser instalado na tela inicial).

## Regras do jogo

- 🏠 **Tarefas fixas**: cada um tem as suas. Numa semana normal elas somam 100 pontos.
  Na semana do banheiro (quinzenal) o total previsto passa de 100 e o app ajusta proporcionalmente; a meta continua 100.
- 📅 A semana vai de segunda a domingo. Tarefas diárias precisam ser feitas no dia; se esquecer de **marcar**,
  dá para marcar retroativamente até o fim da semana (na segunda ainda dá para marcar a semana anterior).
  O parceiro vê que foi “marcado depois”.
- ⭐ **Bônus** (ler, estudar, treinar): 1 ponto cada, 1 vez por dia. Somam cheios, sem porcentagem.
- 🏆 **Pontuação = pontos da casa + bônus.** Quem somar mais no mês ganha. Empate: dividem o prêmio.
- 📅 Na virada do mês a pontuação zera. Se virar no meio da semana, cada mês fica com a parte proporcional da casa: os pontos dos dias dele (ex.: 4 dias no mês novo → até ~57 dos 100). Tarefas semanais contam no dia em que foram feitas.
- ✓ Cada registro pode ser **contestado** pelo parceiro em até 24h (com motivo). Sem resposta, confirma sozinho.
  Registro contestado não conta até ser aceito.
- 📷 Foto de check-in opcional em qualquer tarefa.
- 😴 2 folgas por mês para cada um: as tarefas diárias daquele dia saem da meta.
- 🛠️ O login **admin** altera tudo: jogadores, tarefas, pontos, registros e regras.

## Como colocar no ar (uma vez só)

### 1. Banco de dados (Supabase, grátis)
1. Crie uma conta em https://supabase.com e um projeto novo (região São Paulo).
2. Menu **SQL Editor** → cole todo o arquivo [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
3. Menu **Authentication → Sign In / Providers → Email**: desligue **Confirm email** e salve.
   (Os logins usam e-mails internos do tipo `rafael@homeplay.app`, que não recebem e-mail.)
4. Menu **Authentication → Users → Add user → Create new user**:
   e-mail `admin@homeplay.app`, uma senha forte, marque **Auto Confirm User**.
5. Pegue os dois dados que o site precisa:
   - **URL do projeto**: menu **Integrations → Data API**, campo **API URL**. Copie só o começo, **sem** `/rest/v1/`
     (fica assim: `https://xxxxxxxx.supabase.co`).
   - **Chave pública**: menu **Project Settings → API Keys**, seção **Publishable key**, botão de copiar
     (começa com `sb_publishable_`).
   - ⚠️ Nunca use a **Secret key** (`sb_secret_...`) no site: ela dá acesso total ao banco.

### 2. Site (GitHub Pages)
O site é publicado sozinho a cada envio para o `main` (arquivo `.github/workflows/deploy.yml`).

1. **Repositório privado?** O GitHub Pages só publica repositório privado no plano **GitHub Pro**.
   No plano grátis, torne o repositório público em **Settings → General → Danger Zone → Change visibility**.
   (Não há senhas no código: a chave anon do Supabase é feita para ficar no navegador, e a proteção dos dados está nas regras do banco.)
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → aba Variables → New repository variable**, crie:
   - `VITE_SUPABASE_URL` = URL do projeto (sem `/rest/v1/`)
   - `VITE_SUPABASE_ANON_KEY` = chave `sb_publishable_...`
4. **Actions → Publicar no GitHub Pages → Run workflow** (ou envie qualquer alteração para o `main`).
5. O jogo fica em **https://rafaelmarquesd.github.io/home_play/**.

Sem as variáveis do passo 3, o site sobe em modo demo.

### 3. Primeiro acesso
1. Abra o site e entre com usuário **admin** e a senha do passo 1.4.
2. **Admin → Jogadores → Criar login de jogador**: crie `rafael` (🦡) e `wendy` (🐿️).
3. **Admin → Tarefas → Carregar tarefas combinadas**.
4. Cada um entra no próprio celular e instala na tela inicial
   (iPhone: Safari → Compartilhar → Adicionar à Tela de Início; Android: Chrome → ⋮ → Instalar app).

## Notificações no celular (configurar uma vez)

Quando alguém faz um check-in, o parceiro recebe um aviso para confirmar. Quando um check-in é confirmado ou
contestado, o dono recebe um aviso. Tocar na notificação abre o app na aba **Casal**.

1. **Banco:** no Supabase, **SQL Editor** → cole o arquivo [`supabase/notifications.sql`](supabase/notifications.sql) → **Run**.
2. **Chaves:** no site, entre como **admin** → **Admin → Regras → Notificações → Gerar chaves de notificação**.
   Aparecem 3 valores. Deixe essa tela aberta; eles só aparecem uma vez.
3. **Função:** no Supabase, **Edge Functions → Deploy a new function → Via Editor**.
   - Nome: `notify`
   - Apague o código de exemplo e cole todo o arquivo [`supabase/functions/notify/index.ts`](supabase/functions/notify/index.ts)
   - **Deploy function**
   - Depois, na página da função, em **Details** (ou Settings), **desligue “Verify JWT”** (Enforce JWT verification) e salve.
     A proteção é feita pelo WEBHOOK_SECRET.
4. **Secrets:** **Edge Functions → Secrets** → adicione os 3 valores do passo 2, com estes nomes exatos:
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `WEBHOOK_SECRET`.
5. **Gatilho:** **Database → Webhooks** (ou **Integrations → Database Webhooks**; se pedir, clique em *Enable*) → **Create a new hook**:
   - Nome: `notify_checkin`
   - Tabela: `completions`
   - Eventos: **Insert** e **Update**
   - Tipo: **Supabase Edge Functions** → função `notify`, método `POST`
   - **HTTP Headers** → adicione `x-webhook-secret` com o valor do `WEBHOOK_SECRET`
   - **Create webhook**
6. **Em cada celular:** abra o Home Play → **Eu → Ativar notificações** → **Testar**.
   - **iPhone:** só funciona com o app instalado na tela inicial (Safari → Compartilhar → Adicionar à Tela de Início),
     aberto pelo ícone, com iOS 16.4 ou mais novo.
   - **Android:** funciona no Chrome, instalado ou não.

Se gerar chaves novas no admin, atualize os Secrets e ative as notificações de novo em cada celular.

### Lembrete da noite
Todo dia, no horário escolhido (padrão 21h, horário de Brasília), quem tiver tarefa diária pendente recebe um aviso.

1. Atualize a função: **Edge Functions → notify → Code**, cole de novo o arquivo `supabase/functions/notify/index.ts` → **Deploy**.
2. **SQL Editor** → cole [`supabase/reminder.sql`](supabase/reminder.sql), troque o `WEBHOOK_SECRET` e o `SEU-PROJETO` → **Run**.
3. O horário (ou desligar) fica em **Admin → Regras → Lembrete da noite**.

## Desenvolvimento

```bash
npm install
npm run dev
```

Sem as variáveis do Supabase, o app roda em **modo demo** (dados só no navegador),
com os usuários `admin`, `rafael` e `wendy`, senha `1234`.

## Próximas etapas
- Mudanças de regras/tarefas aprovadas pelos dois antes de valer (só na semana seguinte)
- Conquistas e medalhas
