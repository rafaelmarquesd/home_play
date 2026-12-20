-- Home Play: estrutura do banco de dados (Supabase / Postgres)
-- Cole este arquivo inteiro no "SQL Editor" do Supabase e clique em "Run".
-- Pode rodar de novo sem problema: ele só cria o que ainda não existe.

-- ============ Tabelas ============

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null default '',
  emoji text not null default '🙂',
  color text not null default '#7c6cff',
  role text not null default 'pending' check (role in ('admin', 'player', 'pending')),
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  emoji text not null default '✅',
  kind text not null check (kind in ('fixed', 'bonus')),
  owner_id uuid references public.profiles(id) on delete cascade, -- nulo nas tarefas bônus (valem para os dois)
  frequency text not null default 'daily' check (frequency in ('daily', 'weekly', 'biweekly')),
  times_per_week int not null default 1,
  points numeric not null default 1,      -- fixas: pontos por vez (base 100/semana) | bônus: ⭐ por vez
  daily_limit int not null default 1,     -- só bônus: quantas vezes por dia
  anchor_date date,                       -- só quinzenal: uma segunda-feira de uma semana em que a tarefa acontece
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.completions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  done_date date not null,
  note text,
  photo_url text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'contested')),
  contest_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists completions_date_idx on public.completions (done_date);

create table if not exists public.days_off (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  weekly_goal int not null default 100,
  auto_confirm_hours int not null default 24,
  days_off_per_month int not null default 2
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ============ Funções de permissão ============

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_member() returns boolean
language sql stable as $$ select coalesce(public.my_role() in ('admin', 'player'), false) $$;

create or replace function public.is_admin() returns boolean
language sql stable as $$ select coalesce(public.my_role() = 'admin', false) $$;

-- Cria o perfil automaticamente quando um login é criado.
-- O login com e-mail admin@homeplay.app vira administrador; os demais começam como "pending"
-- e só passam a jogar quando o admin os ativa pelo app.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare uname text := lower(split_part(new.email, '@', 1));
begin
  insert into public.profiles (id, username, display_name, role)
  values (new.id, uname, initcap(uname), case when uname = 'admin' then 'admin' else 'pending' end)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ Segurança (RLS) ============

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.completions enable row level security;
alter table public.days_off enable row level security;
alter table public.settings enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (public.is_member() or id = auth.uid());
drop policy if exists "profiles admin write" on public.profiles;
create policy "profiles admin write" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "tasks read" on public.tasks;
create policy "tasks read" on public.tasks for select using (public.is_member());
drop policy if exists "tasks admin write" on public.tasks;
create policy "tasks admin write" on public.tasks for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "completions read" on public.completions;
create policy "completions read" on public.completions for select using (public.is_member());
drop policy if exists "completions insert own" on public.completions;
create policy "completions insert own" on public.completions for insert
  with check (public.is_member() and (user_id = auth.uid() or public.is_admin()));
-- quem revisa (confirma/contesta) é o parceiro, nunca o próprio dono
drop policy if exists "completions review" on public.completions;
create policy "completions review" on public.completions for update
  using (public.is_member() and (user_id <> auth.uid() or public.is_admin()));
drop policy if exists "completions delete own" on public.completions;
create policy "completions delete own" on public.completions for delete
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "days_off read" on public.days_off;
create policy "days_off read" on public.days_off for select using (public.is_member());
drop policy if exists "days_off own" on public.days_off;
create policy "days_off own" on public.days_off for insert
  with check (public.is_member() and (user_id = auth.uid() or public.is_admin()));
drop policy if exists "days_off delete" on public.days_off;
create policy "days_off delete" on public.days_off for delete using (user_id = auth.uid() or public.is_admin());

drop policy if exists "settings read" on public.settings;
create policy "settings read" on public.settings for select using (public.is_member());
drop policy if exists "settings admin" on public.settings;
create policy "settings admin" on public.settings for update using (public.is_admin());

-- ============ Tempo real ============
do $$ begin
  alter publication supabase_realtime add table public.profiles, public.tasks, public.completions, public.days_off, public.settings;
exception when others then null; end $$;

-- ============ Fotos de check-in ============
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict do nothing;
drop policy if exists "photos upload" on storage.objects;
create policy "photos upload" on storage.objects for insert
  with check (bucket_id = 'photos' and public.is_member());
drop policy if exists "photos delete" on storage.objects;
create policy "photos delete" on storage.objects for delete using (bucket_id = 'photos' and public.is_admin());

-- Se você já criou o login admin@homeplay.app ANTES de rodar este arquivo, esta linha cria o perfil dele:
insert into public.profiles (id, username, display_name, role)
select id, 'admin', 'Admin', 'admin' from auth.users where email = 'admin@homeplay.app'
on conflict (id) do update set role = 'admin';

-- ============ Permissões de acesso às tabelas ============
-- Projetos novos do Supabase não liberam automaticamente as tabelas criadas pelo SQL.
-- Sem isto o app mostra "permission denied for table profiles".
-- (A proteção de verdade continua nas regras RLS acima: quem não for jogador ativo não vê nada.)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.tasks, public.completions, public.days_off, public.settings to authenticated;
grant execute on function public.my_role(), public.is_member(), public.is_admin() to authenticated;

-- ============ Notificações no celular ============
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
