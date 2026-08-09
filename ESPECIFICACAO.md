# Especificação — App de Calendarização e Gestão de Projetos (Correção de Cor)

## 1. Contexto e objetivo

Empresa de correção de cor (publicidade, cinema, séries), atualmente com 2 pessoas fixas + 1 freelancer ocasional (equipa não deverá ultrapassar 4-5 pessoas). A gestão de agenda é hoje feita manualmente no Google Calendar, o que é impraticável porque:

- Trabalhos de prioridade máxima (fixos) surgem a qualquer momento e obrigam a reorganizar o resto da agenda.
- Trabalhos de prioridade média (flexíveis) têm de ser reencaixados manualmente sempre que isso acontece.

**Objetivo da app:** automatizar a calendarização respeitando as regras de prioridade abaixo, e servir também como ficha/organizador de cada projeto (cliente, orçamento, anexos, notas), com controlo de quem vê o quê.

**Fases de desenvolvimento:**
- **Fase 1 (atual):** a app tem o seu **próprio calendário interno**, guardado na base de dados, com vista de calendário própria na interface. Não toca no Google Calendar real — isto permite testar os automatismos de agendamento e realocação sem risco para marcações reais já existentes no Google Calendar.
- **Fase 2 (futura, opcional):** sincronização com o Google Calendar, só depois de validado o funcionamento do motor de agendamento em Fase 1.

## 2. Unidade de tempo

- A unidade mínima de agendamento é o **meio-dia (bloco de 4h)**: manhã / tarde.
- Qualquer trabalho, independentemente do tipo, pode ocupar 1 ou mais blocos de meio-dia.
- Normalmente os trabalhos ocupam o dia inteiro (2 blocos), mas pequenos acertos podem ocupar só 1 bloco.

## 3. Tipos de trabalho e regras de prioridade

### 3.1 Publicidade — Prioridade MÁXIMA (fixa)
- Duração típica: 1 dia (2 blocos), pode variar.
- Data fixa, definida manualmente por quem marca. Bloqueia os blocos escolhidos — nunca é movida automaticamente.

### 3.2 Cinema — duas fases
- **Fase 1 (sem clientes):** ~5 dias (10 blocos), **prioridade MÉDIA**, flexível.
  - Não precisam de ser consecutivos.
  - O sistema escolhe automaticamente os blocos livres, respeitando uma janela de tempo definida (data limite / intervalo) associada ao projeto.
- **Fase 2 (com clientes, em estúdio):** ~5 dias (10 blocos), **prioridade MÁXIMA**, igual à publicidade — datas fixas e bloqueadas.

### 3.3 Séries — Prioridade MÉDIA (flexível)
- Janela de tempo definida (ex.: 2 semanas), dentro da qual é preciso preencher um número de blocos (ex.: 5 dias = 10 blocos).
- O sistema escolhe automaticamente os melhores blocos livres dentro da janela.

### 3.4 Motor de realocação automática
- Sempre que um novo trabalho de prioridade MÁXIMA é criado/editado e entra em conflito com blocos já ocupados por trabalhos de prioridade MÉDIA, esses blocos médios são **automaticamente libertados e realocados** para outros blocos livres dentro da respetiva janela/disponibilidade.
- Se não houver blocos livres suficientes dentro da janela de um trabalho médio após uma realocação, a app deve **assinalar o conflito** ao admin (não pode simplesmente falhar em silêncio) — precisa de decisão humana (esticar prazo, trabalhar num dia extra, etc.).

## 4. Perfis de acesso (roles)

| Perfil | Quem | Acesso |
|---|---|---|
| **Admin** | Dono da empresa | Vê e edita tudo: orçamentos, anexos, notas privadas de clientes, todos os trabalhos e agendas |
| **Equipa interna** | Colega fixo | Vê os trabalhos e campos que o admin marcar como visíveis (ex.: data, tipo, cliente, duração, local) — sem orçamentos nem notas privadas, salvo indicação contrária |
| **Colaborador externo** | Freelancer | Acesso mais restrito: só vê os trabalhos em que está diretamente envolvido, e só os campos mínimos necessários (data, local, tipo de tarefa) |

- A visibilidade dos campos é definida **por campo e por trabalho** (o admin escolhe o que cada perfil vê nesse projeto específico), não é uma regra global rígida.

## 5. Modelo de dados (entidades principais)

**User**
- id, nome, email, role (admin / equipa / externo), password/auth

**Project (Trabalho)**
- id, título, cliente, tipo (publicidade / cinema / séries)
- prioridade (derivada do tipo + fase)
- estado (por marcar / agendado / em conflito / concluído)
- orçamento (visível só a admin, por definição — mas configurável)
- notas privadas (visível só a admin, por definição — mas configurável)
- anexos (ficheiros)
- janela de tempo (data início / data fim) — só relevante para prioridade média
- data(s) fixa(s) — só relevante para prioridade máxima
- nº de blocos necessários
- campos_visiveis: mapa {campo: [roles com acesso]}

**Booking (Bloco agendado)**
- id, project_id, data, período (manhã/tarde), tipo (fixo/flexível), estado (confirmado/realocado/em conflito)

**CalendarSync**
- mapeamento entre Booking e evento no Google Calendar (event id), para permitir atualizar/apagar eventos quando um bloco é realocado

## 6. Calendário (Fase 1: interno / Fase 2: Google Calendar)

**Fase 1 — calendário interno:**
- Os Bookings vivem só na base de dados da app.
- Vista de calendário (semana/mês) construída na própria interface, com cores diferentes para prioridade máxima vs. média.
- Todos os testes do motor de agendamento e realocação automática acontecem aqui, sem qualquer ligação externa.

**Fase 2 — sincronização com Google Calendar (só depois de validada a Fase 1):**
- Autenticação via OAuth2 (Google Calendar API), ligado à conta da empresa.
- Cada Booking confirmado passaria a corresponder a um evento no Google Calendar (criado/atualizado/apagado automaticamente pelo motor de agendamento).
- A entidade `CalendarSync` (mapeamento Booking ↔ evento Google) só é necessária nesta fase.

## 7. Páginas / funcionalidades da app (interface web, mobile-friendly)

1. **Login** (com role associado)
2. **Vista de calendário** (semana/mês) — mostra todos os blocos, com indicação visual de prioridade e conflitos
3. **Lista de projetos** — criar/editar trabalho, definir tipo, prioridade, janela ou data fixa, orçamento, anexos, notas
4. **Ficha de projeto** — detalhe completo (campos conforme role de quem está a ver)
5. **Ecrã de conflitos** — lista de realocações que precisam de decisão do admin
6. **Gestão de utilizadores** (admin) — criar/editar utilizadores e permissões por defeito

## 8. Requisitos não-funcionais

- Acesso via browser (desktop e mobile) — não é preciso app nativa.
- Equipa pequena (até 4-5 utilizadores) → hosting simples e barato é suficiente (ex.: Vercel para o frontend/backend + Supabase ou Postgres gerido para base de dados e autenticação).
- Dados sensíveis (orçamentos, notas de clientes) devem estar protegidos por permissões ao nível do backend, não só escondidos na interface.

## 9. Por decidir / próximos passos no Claude Code

- Confirmar stack técnica definitiva (sugestão: Next.js + Supabase, por simplicidade de auth + DB + hosting integrados).
- Desenhar o algoritmo exato de escolha de blocos livres para trabalhos flexíveis (ex.: preencher o mais cedo possível dentro da janela, ou distribuir de forma equilibrada).
- Definir regras de dias úteis (fins de semana/feriados contam como disponíveis?).
- Fluxo exato de notificação quando há um conflito sem solução automática.
- Confirmar que os campos por projeto e as permissões por role ficam configuráveis pela interface (não fixos no código), para facilitar alterações futuras.
- A Fase 2 (Google Calendar) só deve ser iniciada depois de a Fase 1 (calendário interno + motor de agendamento) estar testada e validada.
