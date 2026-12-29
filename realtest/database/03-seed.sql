-- Idempotent configurable seed using generate_series.
-- Override volumes before running via session GUCs, e.g.:
--   PGOPTIONS="-c app.seed_products=10000 -c app.seed_orders=30000" psql ...
-- Defaults: 50 categories, 100,000 products, 20,000 customers, 300,000 orders (+ items).

do $$
declare
  v_categories int := coalesce(nullif(current_setting('app.seed_categories', true), '')::int, 50);
  v_products   int := coalesce(nullif(current_setting('app.seed_products', true), '')::int, 100000);
  v_customers  int := coalesce(nullif(current_setting('app.seed_customers', true), '')::int, 20000);
  v_orders     int := coalesce(nullif(current_setting('app.seed_orders', true), '')::int, 300000);

  v_existing_products int;
  v_existing_orders   int;
  v_cat_ids  uuid[];
  v_cust_ids uuid[];
  v_prod_ids uuid[];
  v_cat_len  int;
  v_cust_len int;
  v_prod_len int;
begin
  -- 1. Categories
  insert into shop_category (name)
  select 'Category ' || lpad(g::text, 3, '0')
  from generate_series(1, v_categories) as g
  on conflict (name) do nothing;

  select array_agg(id) into v_cat_ids from shop_category;
  v_cat_len := coalesce(array_length(v_cat_ids, 1), 0);

  -- 2. Products (preserve any manually created rows; seed if < 10 rows)
  select count(*) into v_existing_products from shop_product;
  if v_existing_products < 10 then
    insert into shop_product (name, category_id, price, stock, created_at)
    select
      (array['Pro', 'Ultra', 'Mini', 'Eco', 'Smart', 'Turbo', 'Classic', 'Lite'])[1 + (g % 8)]
      || ' '
      || (array['Keyboard', 'Mouse', 'Monitor', 'Headset', 'Chair', 'Desk', 'Laptop', 'Webcam', 'Hub', 'SSD'])[1 + ((g / 8) % 10)]
      || ' #' || g,
      v_cat_ids[1 + (g % v_cat_len)],
      round((15 + (random() * 1985))::numeric, 2),
      10 + floor(random() * 500)::int,
      now() - ((random() * 365)::text || ' days')::interval
    from generate_series(1, v_products) as g;
  end if;

  -- Backfill category_id / price / stock on any legacy rows with null category_id
  update shop_product
  set
    category_id = coalesce(category_id, v_cat_ids[1]),
    price = case when price = 0 then 99.90 else price end,
    stock = case when stock = 0 then 100 else stock end
  where category_id is null;

  -- 3. Customers
  if (select count(*) from shop_customer) < 10 then
    insert into shop_customer (name, email, created_at)
    select
      'Customer ' || g,
      'customer' || g || '@lab.local',
      now() - ((random() * 365)::text || ' days')::interval
    from generate_series(1, v_customers) as g
    on conflict (email) do nothing;
  end if;

  -- 4. Orders & Order Items
  select count(*) into v_existing_orders from shop_order;
  if v_existing_orders = 0 and v_orders > 0 then
    select array_agg(id) into v_cust_ids from shop_customer;
    select array_agg(id) into v_prod_ids from (
      select id from shop_product limit 20000
    ) s;
    v_cust_len := array_length(v_cust_ids, 1);
    v_prod_len := array_length(v_prod_ids, 1);

    insert into shop_order (customer_id, status, total, created_at)
    select
      v_cust_ids[1 + floor(random() * v_cust_len)::int],
      (array['pending', 'paid', 'paid', 'shipped', 'cancelled'])[1 + (g % 5)],
      round((20 + random() * 1500)::numeric, 2),
      now() - ((random() * 90)::text || ' days')::interval
    from generate_series(1, v_orders) as g;

    insert into shop_order_item (order_id, product_id, quantity, unit_price)
    select
      o.id,
      v_prod_ids[1 + floor(random() * v_prod_len)::int],
      1 + floor(random() * 3)::int,
      round((15 + random() * 500)::numeric, 2)
    from shop_order o;
  end if;
end $$;

analyze shop_category;
analyze shop_product;
analyze shop_customer;
analyze shop_order;
analyze shop_order_item;
