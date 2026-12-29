-- Idempotent seed for app_customer, ticket_event, and ticket_seat.
-- Override via PGOPTIONS="-c app.seed_ticket_events=50 -c app.seed_seats_per_event=200"

do $$
declare
  v_customers int := coalesce(nullif(current_setting('app.seed_app_customers', true), '')::int, 10000);
  v_events    int := coalesce(nullif(current_setting('app.seed_ticket_events', true), '')::int, 100);
  v_seats     int := coalesce(nullif(current_setting('app.seed_seats_per_event', true), '')::int, 500);
begin
  -- 1. Base customers (copy from shop_customer if empty, then top up)
  if (select count(*) from app_customer) < 10 then
    insert into app_customer (name, email, created_at)
    select
      'Customer ' || g,
      'customer' || g || '@lab.local',
      now() - ((random() * 365)::text || ' days')::interval
    from generate_series(1, v_customers) as g
    on conflict (email) do nothing;
  end if;

  -- 2. Events
  if (select count(*) from ticket_event) < 5 then
    insert into ticket_event (name, venue, starts_at)
    select
      (array['Rock Fest', 'Tech Summit', 'Comedy Night', 'Symphony Live', 'Indie Tour'])[1 + (g % 5)]
      || ' #' || g,
      (array['Arena Sul', 'Teatro Central', 'Estádio Norte', 'Auditório Lab'])[1 + (g % 4)],
      now() + ((1 + (g % 90))::text || ' days')::interval
    from generate_series(1, v_events) as g;
  end if;

  -- 3. Seats per event
  if (select count(*) from ticket_seat) = 0 then
    insert into ticket_seat (event_id, code, price, status)
    select
      e.id,
      chr(65 + ((s - 1) / 25)) || lpad((1 + ((s - 1) % 25))::text, 2, '0'),
      round((50 + ((s % 5) * 35))::numeric, 2),
      'available'
    from ticket_event e
    cross join generate_series(1, v_seats) as s;
  end if;
end $$;

analyze app_customer;
analyze ticket_event;
analyze ticket_seat;
