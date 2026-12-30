-- Composite indexes for O(log N) keyset/cursor pagination and index-only deferred joins
create index if not exists idx_shop_product_created_id
  on shop_product (created_at desc, id desc);

create index if not exists idx_shop_category_name_id
  on shop_category (name asc, id asc);

create index if not exists idx_shop_customer_name_id
  on shop_customer (name asc, id asc);

create index if not exists idx_app_customer_name_id
  on app_customer (name asc, id asc);

create index if not exists idx_ticket_event_starts_id
  on ticket_event (starts_at asc, id asc);

create index if not exists idx_ticket_seat_event_code_id
  on ticket_seat (event_id, code asc, id asc);

create index if not exists idx_auction_item_status_ends_id
  on auction_item (status, ends_at asc, id asc);
