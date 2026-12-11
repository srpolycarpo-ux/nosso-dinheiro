-- =====================================================================
-- Nosso Dinheiro — banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase. Pode rodar de
-- novo sem problema (é idempotente).
-- Segurança: todas as tabelas têm RLS. Só membros do espaço (household)
-- enxergam os dados dele; lançamentos "privados" só quem criou enxerga.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tabelas ----------
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Nosso espaço' check (char_length(name) between 1 and 80),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  split_mode text not null default 'joint', -- joint = dinheiro junto, sem divisão
  split_percent int not null default 50 check (split_percent between 0 and 100),
  split_percent_user uuid,
  created_at timestamptz not null default now()
);

alter table public.households drop constraint if exists households_split_mode_check;
alter table public.households add constraint households_split_mode_check check (split_mode in ('joint','equal','income','percent'));
alter table public.households alter column split_mode set default 'joint';

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  income_cents bigint not null default 0 check (income_cents >= 0),
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (user_id) -- cada pessoa participa de um único espaço
);

create table if not exists public.invites (
  code text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('expense','income')),
  color text not null default '#6b7280' check (color ~ '^#[0-9a-fA-F]{6}$'),
  budget_cents bigint not null default 0 check (budget_cents >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  type text not null default 'corrente' check (type in ('corrente','poupanca','carteira','outra')),
  initial_balance_cents bigint not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  limit_cents bigint not null default 0 check (limit_cents >= 0),
  closing_day int not null check (closing_day between 1 and 31),
  due_day int not null check (due_day between 1 and 31),
  pay_account_id uuid references public.accounts(id) on delete set null,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.recurring (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'expense' check (kind in ('expense','income')),
  description text not null check (char_length(description) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0),
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid references public.accounts(id) on delete set null,
  card_id uuid references public.cards(id) on delete set null,
  day_of_month int not null check (day_of_month between 1 and 31),
  start_month text not null check (start_month ~ '^\d{4}-\d{2}$'),
  end_month text check (end_month ~ '^\d{4}-\d{2}$'),
  active boolean not null default true,
  private boolean not null default false,
  shared boolean not null default true,
  paid_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('expense','income','transfer','card_payment','adjustment','settlement')),
  description text not null default '' check (char_length(description) <= 120),
  amount_cents bigint not null,
  date date not null,
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid references public.accounts(id) on delete cascade,
  to_account_id uuid references public.accounts(id) on delete cascade,
  card_id uuid references public.cards(id) on delete cascade,
  invoice_month text check (invoice_month ~ '^\d{4}-\d{2}$'),
  installment_group uuid,
  installment_no int,
  installment_total int,
  recurring_id uuid references public.recurring(id) on delete set null,
  recurring_month text,
  paid boolean not null default true,
  private boolean not null default false,
  shared boolean not null default true,
  paid_by uuid references auth.users(id) on delete set null,
  to_user uuid references auth.users(id) on delete set null,
  notes text check (char_length(notes) <= 500),
  receipt_path text,
  import_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'adjustment' or amount_cents > 0),
  check (kind <> 'transfer' or (account_id is not null and to_account_id is not null and account_id <> to_account_id)),
  check (kind <> 'card_payment' or (card_id is not null and invoice_month is not null)),
  check (card_id is null or invoice_month is not null)
);
-- conta fixa: um lançamento por mês, nunca duplicado (NULLs não conflitam)
drop index if exists public.transactions_recurring_once;
create unique index transactions_recurring_once on public.transactions (recurring_id, recurring_month);
-- importação: não importa a mesma linha duas vezes
drop index if exists public.transactions_import_once;
create unique index transactions_import_once on public.transactions (account_id, import_id);
create index if not exists transactions_household_date on public.transactions (household_id, date);
create index if not exists transactions_card_invoice on public.transactions (card_id, invoice_month);
create index if not exists transactions_group on public.transactions (installment_group);

create table if not exists public.investments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type text not null default 'outro',
  institution text check (char_length(institution) <= 60),
  invested_cents bigint not null default 0 check (invested_cents >= 0),
  current_cents bigint not null default 0 check (current_cents >= 0),
  updated_on date not null default current_date,
  private boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target_cents bigint not null check (target_cents > 0),
  saved_cents bigint not null default 0 check (saved_cents >= 0),
  deadline date,
  created_at timestamptz not null default now()
);

-- índices de household_id (performance das regras RLS)
create index if not exists categories_hh on public.categories (household_id);
create index if not exists accounts_hh on public.accounts (household_id);
create index if not exists cards_hh on public.cards (household_id);
create index if not exists recurring_hh on public.recurring (household_id);
create index if not exists investments_hh on public.investments (household_id);
create index if not exists goals_hh on public.goals (household_id);
create index if not exists invites_hh on public.invites (household_id);

-- ---------- Funções auxiliares ----------
-- Retorna o espaço do usuário logado (security definer evita recursão no RLS)
create or replace function public.my_household()
returns uuid language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members where user_id = auth.uid()
$$;

create or replace function public.is_member(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members where household_id = h and user_id = auth.uid())
$$;

-- Garante que referências (conta, cartão, categoria) são do MESMO espaço
create or replace function public.check_same_household()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name in ('transactions','recurring') then
    if new.category_id is not null and not exists (select 1 from public.categories where id = new.category_id and household_id = new.household_id) then
      raise exception 'categoria inválida'; end if;
    if new.account_id is not null and not exists (select 1 from public.accounts where id = new.account_id and household_id = new.household_id) then
      raise exception 'conta inválida'; end if;
    if new.card_id is not null and not exists (select 1 from public.cards where id = new.card_id and household_id = new.household_id) then
      raise exception 'cartão inválido'; end if;
    if new.paid_by is not null and not exists (select 1 from public.household_members where user_id = new.paid_by and household_id = new.household_id) then
      raise exception 'pessoa inválida'; end if;
  end if;
  if tg_table_name = 'transactions' then
    if new.to_account_id is not null and not exists (select 1 from public.accounts where id = new.to_account_id and household_id = new.household_id) then
      raise exception 'conta de destino inválida'; end if;
    if new.recurring_id is not null and not exists (select 1 from public.recurring where id = new.recurring_id and household_id = new.household_id) then
      raise exception 'conta fixa inválida'; end if;
    if new.to_user is not null and not exists (select 1 from public.household_members where user_id = new.to_user and household_id = new.household_id) then
      raise exception 'pessoa inválida'; end if;
    if new.receipt_path is not null and split_part(new.receipt_path, '/', 1) <> new.household_id::text then
      raise exception 'comprovante inválido'; end if;
  end if;
  if tg_table_name = 'cards' then
    if new.pay_account_id is not null
       and not exists (select 1 from public.accounts where id = new.pay_account_id and household_id = new.household_id) then
      raise exception 'conta inválida'; end if;
  end if;
  return new;
end $$;

-- Quem criou não muda; espaço não muda; updated_at automático
create or replace function public.protect_owner_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.household_id := old.household_id;
    if to_jsonb(old) ? 'created_by' then new.created_by := old.created_by; end if;
    if to_jsonb(new) ? 'updated_at' then new.updated_at := now(); end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['transactions','recurring','cards'] loop
    execute format('drop trigger if exists same_household on public.%I', t);
    execute format('create trigger same_household before insert or update on public.%I for each row execute function public.check_same_household()', t);
  end loop;
  foreach t in array array['transactions','recurring','investments','categories','accounts','cards','goals'] loop
    execute format('drop trigger if exists protect_fields on public.%I', t);
    execute format('create trigger protect_fields before update on public.%I for each row execute function public.protect_owner_fields()', t);
  end loop;
end $$;

-- ---------- RLS ----------
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.invites enable row level security;
alter table public.categories enable row level security;
alter table public.accounts enable row level security;
alter table public.cards enable row level security;
alter table public.recurring enable row level security;
alter table public.transactions enable row level security;
alter table public.investments enable row level security;
alter table public.goals enable row level security;

-- Visitantes sem login não acessam nada
revoke all on all tables in schema public from anon;
revoke all on public.invites from authenticated;  -- convites só via funções

-- households: membros leem; só as configurações de divisão/nome podem ser alteradas
drop policy if exists hh_select on public.households;
create policy hh_select on public.households for select to authenticated using (public.is_member(id));
drop policy if exists hh_update on public.households;
create policy hh_update on public.households for update to authenticated using (public.is_member(id)) with check (public.is_member(id));
revoke insert, update, delete on public.households from authenticated;
grant select on public.households to authenticated;
grant update (name, split_mode, split_percent, split_percent_user) on public.households to authenticated;

-- membros: veem quem é do mesmo espaço; cada um edita só o próprio nome e renda
drop policy if exists hm_select on public.household_members;
create policy hm_select on public.household_members for select to authenticated using (public.is_member(household_id));
drop policy if exists hm_update on public.household_members;
create policy hm_update on public.household_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.household_members from authenticated;
grant select on public.household_members to authenticated;
grant update (display_name, income_cents) on public.household_members to authenticated;

-- tabelas compartilhadas (sem "privado")
do $$
declare t text;
begin
  foreach t in array array['categories','accounts','cards','goals'] loop
    execute format('drop policy if exists %I on public.%I', t || '_all', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id))', t || '_all', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- tabelas com itens privados: privado só aparece para quem criou
do $$
declare t text;
begin
  foreach t in array array['transactions','recurring','investments'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(household_id) and (private = false or created_by = (select auth.uid())))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_member(household_id) and created_by = (select auth.uid()))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_member(household_id) and (private = false or created_by = (select auth.uid()))) with check (public.is_member(household_id) and (private = false or created_by = (select auth.uid())))', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_member(household_id) and (private = false or created_by = (select auth.uid())))', t || '_delete', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------- Funções do espaço e convites ----------
create or replace function public.create_household(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'não autenticado'; end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'você já participa de um espaço'; end if;
  insert into public.households (name, created_by) values (coalesce(nullif(trim(p_name), ''), 'Nosso espaço'), uid) returning id into h;
  insert into public.household_members (household_id, user_id, display_name, role)
    values (h, uid, coalesce(nullif(trim(p_display_name), ''), 'Eu'), 'owner');
  insert into public.categories (household_id, name, kind, color) values
    (h,'Mercado','expense','#16a34a'),(h,'Moradia','expense','#2563eb'),(h,'Contas da casa','expense','#0891b2'),
    (h,'Transporte','expense','#f59e0b'),(h,'Restaurantes','expense','#ef4444'),(h,'Saúde','expense','#db2777'),
    (h,'Lazer','expense','#8b5cf6'),(h,'Educação','expense','#0d9488'),(h,'Compras','expense','#ea580c'),
    (h,'Assinaturas','expense','#64748b'),(h,'Pets','expense','#a16207'),(h,'Outros','expense','#6b7280'),
    (h,'Salário','income','#16a34a'),(h,'Freelance','income','#0891b2'),(h,'Rendimentos','income','#8b5cf6'),(h,'Outras receitas','income','#6b7280');
  insert into public.accounts (household_id, name, type) values (h, 'Conta principal', 'corrente');
  return h;
end $$;

create or replace function public.create_invite()
returns text language plpgsql security definer set search_path = '' as $$
declare h uuid; c text;
begin
  select household_id into h from public.household_members where user_id = auth.uid();
  if h is null then raise exception 'você ainda não tem um espaço'; end if;
  if (select count(*) from public.household_members where household_id = h) >= 2 then
    raise exception 'o espaço já tem duas pessoas'; end if;
  -- invalida convites antigos ainda não usados
  delete from public.invites where household_id = h and used_by is null;
  c := upper(substr(replace(encode(extensions.gen_random_bytes(12), 'base64'), '/', ''), 1, 10));
  c := regexp_replace(c, '[^A-Z0-9]', 'X', 'g');
  insert into public.invites (code, household_id, created_by) values (c, h, auth.uid());
  return c;
end $$;

create or replace function public.accept_invite(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.invites; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'não autenticado'; end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'você já participa de um espaço'; end if;
  select * into inv from public.invites where code = upper(trim(p_code)) for update;
  if inv.code is null or inv.used_by is not null or inv.expires_at < now() then
    raise exception 'convite inválido ou expirado'; end if;
  if (select count(*) from public.household_members where household_id = inv.household_id) >= 2 then
    raise exception 'o espaço já tem duas pessoas'; end if;
  insert into public.household_members (household_id, user_id, display_name, role)
    values (inv.household_id, uid, coalesce(nullif(trim(p_display_name), ''), 'Parceiro(a)'), 'member');
  update public.invites set used_by = uid, used_at = now() where code = inv.code;
  return inv.household_id;
end $$;

create or replace function public.current_invite()
returns table (code text, expires_at timestamptz) language sql stable security definer set search_path = '' as $$
  select i.code, i.expires_at from public.invites i
  where i.household_id = public.my_household() and i.used_by is null and i.expires_at > now()
  order by i.expires_at desc limit 1
$$;

revoke execute on function public.create_household(text, text) from public, anon;
revoke execute on function public.create_invite() from public, anon;
revoke execute on function public.accept_invite(text, text) from public, anon;
revoke execute on function public.current_invite() from public, anon;
revoke execute on function public.my_household() from public, anon;
revoke execute on function public.is_member(uuid) from public, anon;
revoke execute on function public.check_same_household() from public, anon, authenticated;
revoke execute on function public.protect_owner_fields() from public, anon, authenticated;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.create_invite() to authenticated;
grant execute on function public.accept_invite(text, text) to authenticated;
grant execute on function public.current_invite() to authenticated;
grant execute on function public.my_household() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

-- ---------- Realtime ----------
do $$
declare t text;
begin
  foreach t in array array['transactions','categories','accounts','cards','recurring','investments','goals','households','household_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Comprovantes (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 5242880, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists comprovantes_select on storage.objects;
create policy comprovantes_select on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = public.my_household()::text);
drop policy if exists comprovantes_insert on storage.objects;
create policy comprovantes_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = public.my_household()::text);
drop policy if exists comprovantes_delete on storage.objects;
create policy comprovantes_delete on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = public.my_household()::text);

-- ---------- Uso de armazenamento (mostrado em Ajustes) ----------
create or replace function public.storage_usage()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare h uuid := public.my_household();
begin
  if h is null then raise exception 'sem espaço'; end if;
  return jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'files_bytes', coalesce((select sum((o.metadata->>'size')::bigint) from storage.objects o where o.bucket_id = 'comprovantes'), 0),
    'files_count', (select count(*) from storage.objects o where o.bucket_id = 'comprovantes'),
    'files_last90', coalesce((select sum((o.metadata->>'size')::bigint) from storage.objects o where o.bucket_id = 'comprovantes' and o.created_at > now() - interval '90 days'), 0),
    'tx_count', (select count(*) from public.transactions t where t.household_id = h),
    'tx_last90', (select count(*) from public.transactions t where t.household_id = h and t.created_at > now() - interval '90 days')
  );
end $$;
revoke execute on function public.storage_usage() from public, anon;
grant execute on function public.storage_usage() to authenticated;
