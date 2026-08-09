-- Mudança de abordagem: a Fase 1 da app usa um calendário interno,
-- completamente independente do Google Calendar (ver ESPECIFICACAO.md,
-- secção 6). A sincronização com o Google Calendar fica para uma Fase 2
-- futura, só depois de validado o motor de agendamento — por agora removemos
-- as tabelas que só fariam sentido nessa fase (DROP TABLE remove também os
-- triggers e policies associados).

drop table if exists public.calendar_sync;
drop table if exists public.google_credentials;
