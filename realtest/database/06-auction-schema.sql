-- Idempotent schema for auction_* module (uses shared app_customer)
create table if not exists auction_item (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starting_price numeric(12, 2) not null check (starting_price >= 0),
  current_price numeric(12, 2) not null check (current_price >= 0),
  highest_bidder_id uuid references app_customer(id),
  status text not null default 'open' check (status in ('open', 'closed')),
  version integer not null default 1,
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists auction_bid (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references auction_item(id) on delete cascade,
  customer_id uuid not null references app_customer(id),
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_auction_item_status_ends
  on auction_item (status, ends_at asc);

create index if not exists idx_auction_item_title_trgm
  on auction_item using gin (title gin_trgm_ops);

create index if not exists idx_auction_bid_item_created
  on auction_bid (item_id, created_at desc);

create index if not exists idx_auction_bid_customer_created
  on auction_bid (customer_id, created_at desc);

grant select, insert, update, delete on all tables in schema public to anon;
grant usage, select on all sequences in schema public to anon;
