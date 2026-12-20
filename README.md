# Home Play 🦡🐿️

Jogo da casa para o Rafael e a Wendy: cada um tem suas tarefas fixas (meta de **100 pontos por semana**),
tarefas bônus ⭐ que decidem quem ganha o mês, e o vencedor usa o cartão.

Web app feito para celular (pode ser instalado na tela inicial).

## Regras do jogo

- 🏠 **Tarefas fixas**: cada um tem as suas. Numa semana normal elas somam 100 pontos.
  Na semana do banheiro (quinzenal) o total previsto passa de 100 e o app ajusta proporcionalmente; a meta continua 100.
- 📅 A semana vai de segunda a domingo. Tarefas diárias precisam ser feitas no dia; se esquecer de **marcar**,
  dá para marcar retroativamente até o fim da semana (na segunda ainda dá para marcar a semana anterior).
  O parceiro vê que foi “marcado depois”.
- ⭐ **Bônus** (ler, estudar, treinar): 1 ponto, 1 vez por dia. Valem na proporção da meta da casa:
  fez 80% da casa na semana → os bônus da semana valem 80%.
- 🏆 Quem tiver mais ⭐ no mês ganha. Empate: dividem o prêmio. A semana conta para o mês em que termina.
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
- Notificações no celular
