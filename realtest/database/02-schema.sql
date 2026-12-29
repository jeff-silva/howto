-- Idempotent e-commerce schema for PostgREST load-testing lab
create extension if not exists pg_trgm;

create table if not exists shop_category (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists shop_product (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

alter table shop_product
  add column if not exists category_id uuid references shop_category(id),
  add column if not exists price numeric(10, 2) not null default 0,
  add column if not exists stock integer not null default 0,
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'shop_product_price_non_negative'
  ) then
    alter table shop_product
      add constraint shop_product_price_non_negative check (price >= 0);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'shop_product_stock_non_negative'
  ) then
    alter table shop_product
      add constraint shop_product_stock_non_negative check (stock >= 0);
  end if;
end $$;

create table if not exists shop_customer (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists shop_order (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references shop_customer(id),
  status text not null default 'pending' check (status in ('pending', 'paid', 'shipped', 'cancelled')),
  total numeric(12, 2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists shop_order_item (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references shop_order(id) on delete cascade,
  product_id uuid not null references shop_product(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0)
);

-- Production-like indexes
create index if not exists idx_shop_product_category_id
  on shop_product (category_id);

create index if not exists idx_shop_product_name_trgm
  on shop_product using gin (name gin_trgm_ops);

create index if not exists idx_shop_product_created_at
  on shop_product (created_at desc);

create index if not exists idx_shop_order_customer_created
  on shop_order (customer_id, created_at desc);

create index if not exists idx_shop_order_status_created
  on shop_order (status, created_at desc);

create index if not exists idx_shop_order_item_order_id
  on shop_order_item (order_id);

create index if not exists idx_shop_order_item_product_id
  on shop_order_item (product_id);

-- Catalog view for simplified reads
create or replace view shop_product_catalog as
select
  p.id,
  p.name,
  p.price,
  p.stock,
  p.category_id,
  c.name as category_name,
  p.created_at
from shop_product p
left join shop_category c on c.id = p.category_id;

-- Heavy aggregation RPC for /rpc/shop_sales_report
create or replace function shop_sales_report(p_days integer default 30)
returns table (
  category_id uuid,
  category_name text,
  orders_count bigint,
  items_sold bigint,
  gross_revenue numeric(14, 2)
)
language sql
stable
as $$
  select
    c.id as category_id,
    c.name as category_name,
    count(distinct o.id) as orders_count,
    coalesce(sum(oi.quantity), 0)::bigint as items_sold,
    coalesce(sum(oi.quantity * oi.unit_price), 0)::numeric(14, 2) as gross_revenue
  from shop_order o
  join shop_order_item oi on oi.order_id = o.id
  join shop_product p on p.id = oi.product_id
  left join shop_category c on c.id = p.category_id
  where o.created_at >= now() - make_interval(days => greatest(p_days, 1))
    and o.status in ('paid', 'shipped')
  group by c.id, c.name
  order by gross_revenue desc;
$$;

-- Atomic order creation RPC for write + lock contention testing
create or replace function shop_create_order(
  p_customer_id uuid,
  p_product_id uuid,
  p_quantity integer default 1
)
returns table (
  order_id uuid,
  total numeric(12, 2),
  remaining_stock integer
)
language plpgsql
as $$
declare
  v_price numeric(10, 2);
  v_stock integer;
  v_order_id uuid;
  v_total numeric(12, 2);
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be positive';
  end if;

  select price, stock
    into v_price, v_stock
  from shop_product
  where id = p_product_id
  for update;

  if not found then
    raise exception 'Product not found';
  end if;

  if v_stock < p_quantity then
    -- Keep lab writes flowing by restocking when depleted during long stress tests
    update shop_product set stock = stock + 1000 where id = p_product_id
    returning stock into v_stock;
  end if;

  v_total := round(v_price * p_quantity, 2);

  insert into shop_order (customer_id, status, total)
  values (p_customer_id, 'paid', v_total)
  returning id into v_order_id;

  insert into shop_order_item (order_id, product_id, quantity, unit_price)
  values (v_order_id, p_product_id, p_quantity, v_price);

  update shop_product
  set stock = stock - p_quantity
  where id = p_product_id
  returning stock into v_stock;

  return query select v_order_id, v_total, v_stock;
end;
$$;

-- Permissions for PostgREST anon role
grant select, insert, update, delete on all tables in schema public to anon;
grant usage, select on all sequences in schema public to anon;
grant execute on function shop_sales_report(integer) to anon;
grant execute on function shop_create_order(uuid, uuid, integer) to anon;

notify pgrst, 'reload schema';
