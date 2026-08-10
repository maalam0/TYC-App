# TYC App — Calendarização e Gestão de Projetos

App interna para uma empresa de correção de cor (publicidade, cinema, séries):
calendarização automática de trabalhos por prioridade, num calendário
interno próprio, e ficha de projeto com controlo de acesso por role.

Baseada na especificação em `ESPECIFICACAO.md`.

**Fase 1 (atual):** calendário 100% interno, guardado na base de dados —
sem qualquer ligação ao Google Calendar. O objetivo desta fase é testar a
fundo o motor de agendamento e de realocação automática antes de qualquer
integração externa. **Fase 2 (futura):** sincronização com o Google
Calendar, só depois de a Fase 1 estar validada — ver secção "Fase 2" abaixo.

## Stack

- **Next.js 16** (App Router, TypeScript, Server Actions) — frontend + backend.
- **Supabase** (Postgres + Auth) — base de dados, autenticação, storage de anexos.
- **Tailwind CSS v4** — UI.
- **Vitest** — testes unitários (motor de calendarização).

## Estrutura do código

```
src/
  lib/
    scheduling/        Motor de calendarização — funções puras, sem I/O (engine.ts + testes)
    actions/            Server Actions (projetos, conflitos, utilizadores, calendário, anexos)
                         + scheduling-service.ts, que liga o motor à base de dados
    visibility/         Filtro de visibilidade de campos por role (fields.ts)
    auth/               requireRole/requireAdmin — autorização ao nível do backend
    supabase/           Clientes Supabase (browser, server, admin/service-role)
    types/domain.ts     Tipos partilhados (Project, Booking, Role, ...)
  app/
    (app)/              Área autenticada: calendário, projetos, conflitos, utilizadores
    login/               Login
  components/           UI (calendário, projetos, conflitos, admin)
supabase/migrations/    Esquema SQL + RLS
```

## Como correr localmente

### 1. Criar o projeto Supabase

1. Cria um projeto em [supabase.com](https://supabase.com).
2. Em **SQL Editor**, corre por ordem os ficheiros em `supabase/migrations/`
   (`0001_init.sql`, `0002_storage.sql`, `0003_dynamic_fields.sql`,
   `0004_remove_google_calendar.sql`).
3. Copia `.env.example` para `.env.local` e preenche `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`
   (Project Settings → API).

### 2. Criar o primeiro utilizador admin

A gestão de utilizadores dentro da app (`/admin/utilizadores`) só está
acessível a quem já é admin — por isso o primeiro utilizador tem de ser
criado manualmente:

1. Supabase Dashboard → **Authentication → Users → Add user** (define email
   e password, confirma o email).
2. Isto dispara o trigger `handle_new_user`, que cria a linha correspondente
   em `public.profiles` com role `externo` por defeito.
3. Em **SQL Editor**, promove-o a admin:
   ```sql
   update public.profiles set role = 'admin' where email = 'o-teu-email@exemplo.com';
   ```

A partir daqui, todos os outros utilizadores podem ser criados a partir da
página **Utilizadores** da app.

### 3. Instalar e correr

```bash
npm install
npm run dev       # http://localhost:3000
npm run test      # testes do motor de calendarização
npm run lint
npm run build
```

## Deploy (Vercel)

A app precisa de exatamente estas três env vars definidas no Vercel
(**Project → Settings → Environment Variables**), com os nomes exatos
(maiúsculas/minúsculas incluídas, sem espaços a mais):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Erro comum: **"Variável de ambiente em falta: NEXT_PUBLIC_SUPABASE_URL"** na
página de login em produção, mesmo depois de as variáveis estarem
adicionadas no Vercel. Checklist, por ordem de probabilidade:

1. **Scope errado.** Ao adicionar a variável, o Vercel pergunta para que
   ambientes se aplica (Production / Preview / Development). Se a caixa
   "Production" não estiver marcada, a variável não chega ao build/runtime
   de produção. Confirma em Settings → Environment Variables que cada uma
   das três tem o badge **Production**.
2. **Falta redeploy.** Adicionar ou editar uma env var no dashboard **não**
   dispara automaticamente um novo deploy — os deploys já existentes
   continuam a correr com o ambiente antigo. Depois de guardar as
   variáveis, vai a **Deployments**, abre o deployment de produção mais
   recente e usa **Redeploy** (sem "Use existing Build Cache", para
   garantir que o valor é lido de novo).
3. **Nome com erro de escrita.** Confirma carácter a carácter contra a
   lista acima — `NEXT_PUBLIC_` tem de estar completo e em maiúsculas, e
   não pode haver espaços à volta do nome ou do valor.
4. **Acesso dinâmico a `process.env` no código do browser.** O Next.js só
   consegue substituir `NEXT_PUBLIC_*` no bundle do browser quando o
   código escreve `process.env.NOME_LITERAL` — um acesso dinâmico como
   `process.env[nome]` não é substituído e fica sempre `undefined` no
   cliente, mesmo com a variável corretamente definida no Vercel. Isto já
   está corrigido em `src/lib/env.ts`, mas é a primeira coisa a verificar
   se o erro voltar a aparecer só no browser (e não em código de servidor).

## O motor de calendarização

O núcleo da app é `src/lib/scheduling/engine.ts` (funções puras, testadas em
`engine.test.ts`):

- **Publicidade** e **Cinema Fase 2** → prioridade **máxima**: blocos fixos,
  escolhidos manualmente, nunca movidos automaticamente.
- **Cinema Fase 1** e **Séries** → prioridade **média**: o motor escolhe os
  blocos livres dentro de uma janela de tempo (`allocateFreeBlocks`).
- Quando um trabalho de prioridade máxima reclama um bloco já ocupado por um
  trabalho de prioridade média, esse bloco é libertado e o motor tenta
  realocá-lo dentro da janela do respetivo projeto (`resolveFixedPlacement`).
  Se não houver blocos livres suficientes, o projeto médio fica com estado
  `em_conflito` e é criado um registo em `conflicts` — nunca falha em
  silêncio (ver ecrã **Conflitos**, com ações para o admin alargar a janela
  e tentar de novo, ou marcar como resolvido manualmente).

A camada em `src/lib/actions/scheduling-service.ts` liga este motor à base
de dados (lê reservas ativas, aplica o resultado). Todas as reservas vivem
só na tabela `bookings` — não há nenhuma ligação externa nesta fase.

## Controlo de acesso

- **Autorização**: verificada sempre no servidor (`requireRole` /
  `requireAdmin` em `src/lib/auth/session.ts`), nunca só na interface —
  ver requisito da secção 8 da especificação.
- **Visibilidade de campos por projeto**: `projects.visible_fields` (JSON)
  define, por campo, que roles o veem nesse projeto específico. O admin
  pode ajustar isto na ficha de cada projeto. `src/lib/visibility/fields.ts`
  aplica o filtro do lado do servidor antes de qualquer dado chegar ao
  cliente.
- **RLS** (`supabase/migrations/0001_init.sql`) é uma segunda camada de
  defesa ao nível da base de dados, para o caso de dados serem lidos
  diretamente com a sessão do utilizador (ex.: Supabase Realtime).

## Campos configuráveis (sem código)

Os campos de um trabalho (cliente, orçamento, notas, e qualquer outro que
venhas a precisar) não estão fixos no código — são geridos em **Campos**
(`/admin/campos`, só admin):

- Cria, edita, apaga e reordena campos: nome, tipo (texto curto, número,
  texto longo, data, lista de opções, sim/não), a que tipos de trabalho se
  aplicam (ou todos), e que roles os veem por defeito.
- A visibilidade por defeito de cada campo pode depois ser ajustada por
  projeto individual, na ficha desse projeto — tal como já acontecia antes.
- Os valores ficam em `projects.custom_fields` (JSON); as definições em
  `public.field_definitions` (migração `0003_dynamic_fields.sql`).
- Os campos "de sistema" (janela de tempo, datas/blocos fixos, anexos)
  continuam ligados ao motor de calendarização e não são geríveis aqui —
  só a sua *visibilidade* por role é configurável, do mesmo modo.

Apagar um campo não apaga os valores já gravados nos projetos (ficam
"órfãos", sem efeito) — só deixa de aparecer nos formulários.

Não é preciso alterar código nem fazer deploy para adicionar um campo novo
a um tipo de trabalho.

## Fase 2 (futura): sincronização com o Google Calendar

Por agora fora de âmbito, de propósito — ver secção 6 e 9 da especificação.
Quando a Fase 1 estiver validada, a Fase 2 volta a acrescentar (sem alterar
o motor de agendamento em si, que já é independente do calendário usado):

- Tabelas `calendar_sync` (mapeamento Booking ↔ evento Google) e
  `google_credentials` (ligação OAuth2 da empresa) — existiram numa versão
  anterior desta app e foram removidas em `0004_remove_google_calendar.sql`;
  a Fase 2 recria-as.
- Fluxo OAuth2 (`/api/google/connect` e `/api/google/callback`) e um
  cliente da Calendar API.
- Uma chamada best-effort a criar/atualizar/apagar o evento Google
  correspondente sempre que uma reserva é criada, realocada ou cancelada em
  `src/lib/actions/scheduling-service.ts` — sem bloquear o motor de
  agendamento se a chamada falhar ou a conta não estiver ligada.

## Decisões tomadas nos pontos em aberto (secção 9 da especificação)

Estas ainda não foram confirmadas pelo cliente — ficam documentadas aqui
para serem revistas:

1. **Stack**: Next.js + Supabase, conforme sugerido.
2. **Capacidade do recurso**: assumido que o estúdio é um recurso único —
   só um trabalho pode ocupar um bloco de meio-dia de cada vez
   (`BLOCK_CAPACITY = 1` em `engine.ts`). Fácil de rever se afinal houver
   mais do que uma sala/estação de correção de cor em simultâneo.
3. **Algoritmo de alocação**: implementadas duas estratégias —
   `earliest` (preenche o mais cedo possível, por defeito) e `balanced`
   (distribui os blocos de forma equilibrada pela janela) — escolhida por
   quem cria/reagenda o projeto.
4. **Dias úteis / feriados**: por defeito, fins de semana contam como
   disponíveis (não há calendário de feriados). Ver `enumerateBlocks` em
   `src/lib/scheduling/blocks.ts` — isolado para ser fácil de adicionar
   mais tarde uma exclusão de fins de semana/feriados.
5. **Notificação de conflitos sem solução automática**: por agora,
   resolvido através do ecrã **Conflitos** (visível a admin/equipa, ações
   restritas ao admin). Não há ainda notificação por email/push — pode ser
   adicionado depois (ex.: Supabase Edge Function + webhook, ou um cron a
   verificar `conflicts` em aberto).
6. **Fase 1 vs. Fase 2**: seguido à risca — calendário 100% interno nesta
   fase, sem qualquer ligação ao Google Calendar (ver secção "Fase 2"
   acima).
