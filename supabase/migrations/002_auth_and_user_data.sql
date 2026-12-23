begin;

alter table public.customers
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.customers
  alter column user_id set default auth.uid();

alter table public.transactions
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.transactions
  alter column user_id set default auth.uid();

create unique index if not exists customers_user_id_id_key
  on public.customers(user_id, id);
create unique index if not exists transactions_user_id_id_key
  on public.transactions(user_id, id);

alter table public.transactions
  drop constraint if exists transactions_customer_id_fkey;
alter table public.transactions
  drop constraint if exists transactions_user_customer_fkey;
alter table public.transactions
  add constraint transactions_user_customer_fkey
  foreign key (user_id, customer_id)
  references public.customers(user_id, id)
  on delete cascade;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('customers', 'transactions')
  loop
    execute format(
      'drop policy %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end
$$;

alter table public.customers enable row level security;
alter table public.transactions enable row level security;

revoke all on public.customers, public.transactions from public, anon;
grant select, insert, update, delete on public.customers, public.transactions to authenticated;

create policy customers_select_own
  on public.customers for select to authenticated
  using (user_id = (select auth.uid()));
create policy customers_insert_own
  on public.customers for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy customers_update_own
  on public.customers for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy customers_delete_own
  on public.customers for delete to authenticated
  using (user_id = (select auth.uid()));

create policy transactions_select_own
  on public.transactions for select to authenticated
  using (user_id = (select auth.uid()));
create policy transactions_insert_own
  on public.transactions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy transactions_update_own
  on public.transactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy transactions_delete_own
  on public.transactions for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.save_tracker_data(p_customers jsonb, p_transactions jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  affected_rows integer;
begin
  if current_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if jsonb_typeof(p_customers) is distinct from 'array'
     or jsonb_typeof(p_transactions) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Customer and transaction data must be arrays';
  end if;

  insert into public.customers as existing_customer (id, user_id, name, mobile, address, notes, created_date)
  select incoming.id, current_user_id, incoming.name, coalesce(incoming.mobile, ''),
         coalesce(incoming.address, ''), coalesce(incoming.notes, ''), incoming.created_date
  from jsonb_to_recordset(p_customers) as incoming(
    id bigint, name text, mobile text, address text, notes text, created_date timestamptz
  )
  on conflict (id) do update
    set name = excluded.name,
        mobile = excluded.mobile,
        address = excluded.address,
        notes = excluded.notes,
        created_date = excluded.created_date
    where existing_customer.user_id = current_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> jsonb_array_length(p_customers) then
    raise exception using errcode = '23505', message = 'A customer ID conflicts with another account';
  end if;

  insert into public.transactions as existing_transaction
    (id, user_id, customer_id, date, type, amount, description, created_at, updated_at)
  select incoming.id, current_user_id, incoming.customer_id, incoming.date, incoming.type, incoming.amount,
         coalesce(incoming.description, ''), incoming.created_at, incoming.updated_at
  from jsonb_to_recordset(p_transactions) as incoming(
    id bigint, customer_id bigint, date date, type text, amount numeric,
    description text, created_at timestamptz, updated_at timestamptz
  )
  on conflict (id) do update
    set customer_id = excluded.customer_id,
        date = excluded.date,
        type = excluded.type,
        amount = excluded.amount,
        description = excluded.description,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at
    where existing_transaction.user_id = current_user_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> jsonb_array_length(p_transactions) then
    raise exception using errcode = '23505', message = 'A transaction ID conflicts with another account';
  end if;

  delete from public.transactions as existing
  where existing.user_id = current_user_id
    and not exists (
      select 1
      from jsonb_to_recordset(p_transactions) as incoming(id bigint)
      where incoming.id = existing.id
    );

  delete from public.customers as existing
  where existing.user_id = current_user_id
    and not exists (
      select 1
      from jsonb_to_recordset(p_customers) as incoming(id bigint)
      where incoming.id = existing.id
    );

  return jsonb_build_object('saved', true);
end;
$$;

revoke all on function public.save_tracker_data(jsonb, jsonb) from public, anon;
grant execute on function public.save_tracker_data(jsonb, jsonb) to authenticated;

commit;
