begin;

alter table public.transactions
  drop constraint if exists transactions_customer_id_fkey;
alter table public.transactions
  drop constraint if exists transactions_user_customer_fkey;
drop index if exists public.transactions_customer_id_idx;
drop index if exists public.customers_user_id_id_key;
drop index if exists public.transactions_user_id_id_key;

alter table public.customers
  add column id_uuid uuid not null default gen_random_uuid();
alter table public.transactions
  add column id_uuid uuid not null default gen_random_uuid(),
  add column customer_id_uuid uuid;

update public.transactions as txn
set customer_id_uuid = customer.id_uuid
from public.customers as customer
where customer.id = txn.customer_id;

do $$
begin
  if exists (
    select 1
    from public.transactions
    where customer_id_uuid is null
  ) then
    raise exception 'UUID migration found transactions without a matching customer'
      using errcode = '23503';
  end if;
end
$$;

alter table public.transactions
  alter column customer_id_uuid set not null;
alter table public.customers
  drop constraint if exists customers_pkey;
alter table public.transactions
  drop constraint if exists transactions_pkey;

alter table public.transactions
  drop column customer_id,
  drop column id;
alter table public.customers
  drop column id;

alter table public.customers
  rename column id_uuid to id;
alter table public.transactions
  rename column id_uuid to id;
alter table public.transactions
  rename column customer_id_uuid to customer_id;

alter table public.customers
  add constraint customers_pkey primary key (id);
alter table public.transactions
  add constraint transactions_pkey primary key (id);

create unique index customers_user_id_id_key
  on public.customers(user_id, id);
create unique index transactions_user_id_id_key
  on public.transactions(user_id, id);
create index transactions_customer_id_idx
  on public.transactions(customer_id);

alter table public.transactions
  add constraint transactions_user_customer_fkey
  foreign key (user_id, customer_id)
  references public.customers(user_id, id)
  on delete cascade;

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
    id uuid, name text, mobile text, address text, notes text, created_date timestamptz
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
    id uuid, customer_id uuid, date date, type text, amount numeric,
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
      from jsonb_to_recordset(p_transactions) as incoming(id uuid)
      where incoming.id = existing.id
    );

  delete from public.customers as existing
  where existing.user_id = current_user_id
    and not exists (
      select 1
      from jsonb_to_recordset(p_customers) as incoming(id uuid)
      where incoming.id = existing.id
    );

  return jsonb_build_object('saved', true);
end;
$$;

commit;
