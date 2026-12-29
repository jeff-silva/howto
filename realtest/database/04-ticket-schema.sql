-- Idempotent schema for shared app_customer + ticket_* module
create extension if not exists pg_trgm;

create table if not exists app_customer (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists ticket_event (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  venue text not null,
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists ticket_seat (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references ticket_event(id) on delete cascade,
  code text not null,
  price numeric(10, 2) not null check (price >= 0),
  status text not null default 'available' check (status in ('available', 'reserved', 'sold')),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  unique (event_id, code)
);

create table if not exists ticket_reservation (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references app_customer(id),
  event_id uuid not null references ticket_event(id),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'expired')),
  total numeric(12, 2) not null default 0 check (total >= 0),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists ticket_reservation_seat (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references ticket_reservation(id) on delete cascade,
  seat_id uuid not null references ticket_seat(id),
  price numeric(10, 2) not null check (price >= 0),
  unique (reservation_id, seat_id)
);

create table if not exists ticket_payment (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references ticket_reservation(id),
  idempotency_key text not null unique,
  amount numeric(12, 2) not null check (amount >= 0),
  status text not null default 'processing' check (status in ('processing', 'approved', 'failed')),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_ticket_event_name_trgm
  on ticket_event using gin (name gin_trgm_ops);

create index if not exists idx_ticket_event_starts_at
  on ticket_event (starts_at asc);

create index if not exists idx_ticket_seat_event_status
  on ticket_seat (event_id, status);

create index if not exists idx_ticket_reservation_customer_created
  on ticket_reservation (customer_id, created_at desc);

create index if not exists idx_ticket_reservation_pending_expires
  on ticket_reservation (expires_at)
  where status = 'pending';

create index if not exists idx_ticket_reservation_seat_res
  on ticket_reservation_seat (reservation_id);

create index if not exists idx_ticket_reservation_seat_seat
  on ticket_reservation_seat (seat_id);

create index if not exists idx_ticket_payment_reservation
  on ticket_payment (reservation_id);

grant select, insert, update, delete on all tables in schema public to anon;
grant usage, select on all sequences in schema public to anon;
