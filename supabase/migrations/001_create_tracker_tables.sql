create table if not exists public.customers (
  id bigint primary key,
  name text not null,
  mobile text not null default '',
  address text not null default '',
  notes text not null default '',
  created_date timestamptz
);

create table if not exists public.transactions (
  id bigint primary key,
  customer_id bigint not null references public.customers(id) on delete cascade,
  date date not null,
  type text not null check (type in ('Give', 'Got')),
  amount numeric(14, 2) not null check (amount > 0),
  description text not null default '',
  created_at timestamptz,
  updated_at timestamptz
);

create index if not exists transactions_customer_id_idx
  on public.transactions(customer_id);
