create role anon nologin;
create role authenticator login password 'app' noinherit;
grant anon to authenticator;
grant usage on schema public to anon;
grant select, insert, update, delete on all tables in schema public to anon;
grant usage, select on all sequences in schema public to anon;
alter default privileges in schema public grant select, insert, update, delete on tables to anon;
alter default privileges in schema public grant usage, select on sequences to anon;

create or replace function pgrst_watch() returns event_trigger
language plpgsql as $$
begin
  notify pgrst, 'reload schema';
end;
$$;

create event trigger pgrst_watch
  on ddl_command_end
  execute procedure pgrst_watch();