-- Home Play: lembrete da noite (tarefas diárias que faltam).
-- Antes de rodar, troque as 2 coisas marcadas com 👉 abaixo. Pode rodar de novo sem problema.

-- horário do lembrete (o admin muda em Admin → Regras; vazio = desligado)
alter table public.settings add column if not exists reminder_hour int default 21;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 👉 1) guarde o WEBHOOK_SECRET no cofre do Supabase (cole o código no lugar do texto).
--    Se já rodou antes e quer trocar, apague antes em Integrations → Vault.
select vault.create_secret('COLE_AQUI_O_WEBHOOK_SECRET', 'webhook_secret')
where not exists (select 1 from vault.secrets where name = 'webhook_secret');

-- agenda: de hora em hora chama a função; ela só envia na hora escolhida (horário de Brasília)
select cron.unschedule(jobid) from cron.job where jobname = 'homeplay-lembrete';
select cron.schedule('homeplay-lembrete', '0 * * * *', $$
  select net.http_post(
    -- 👉 2) troque SEU-PROJETO pelo código do seu projeto (o mesmo da URL do Supabase)
    url := 'https://SEU-PROJETO.supabase.co/functions/v1/notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'webhook_secret')
    ),
    body := '{"type":"REMINDER"}'::jsonb
  );
$$);
