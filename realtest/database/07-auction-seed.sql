-- Idempotent seed for auction_item and auction_bid
do $$
declare
  v_items int := coalesce(nullif(current_setting('app.seed_auction_items', true), '')::int, 500);
begin
  if (select count(*) from auction_item) < 5 then
    insert into auction_item (title, starting_price, current_price, status, ends_at)
    select
      (array['Vintage Watch', 'Gaming GPU', 'Signed Jersey', 'Rare Vinyl', 'Mechanical Keyboard'])[1 + (g % 5)]
      || ' Lot #' || g,
      round((50 + (g % 20) * 25)::numeric, 2),
      round((50 + (g % 20) * 25)::numeric, 2),
      'open',
      now() + ((1 + (g % 48))::text || ' hours')::interval
    from generate_series(1, v_items) as g;
  end if;
end $$;

analyze auction_item;
analyze auction_bid;
