-- Home Play: notificações no celular.
-- Cole no SQL Editor do Supabase e clique em Run (pode rodar mais de uma vez).

-- chave pública das notificações (a privada fica só nos "Secrets" da função)
alter table public.settings add column if not exists vapid_public_key text;

-- cada celular que ativou as notificações
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
drop policy if exists "push own" on public.push_subscriptions;
create policy "push own" on public.push_subscriptions for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() and public.is_member());

grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- a função "notify" (Edge Function) usa a conta interna service_role, que também precisa de acesso
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
