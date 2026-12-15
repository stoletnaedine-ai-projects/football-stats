-- Run after 001_football.sql. These checks do not modify match data.
begin;
do $$
declare t text;
begin
  foreach t in array array['public.football_players', 'public.football_matches']
  loop
    if not (select relrowsecurity from pg_class where oid = t::regclass)
       or not has_table_privilege('anon', t, 'SELECT')
       or has_table_privilege('anon', t, 'INSERT,UPDATE,DELETE,TRUNCATE')
       or has_table_privilege('authenticated', t, 'DELETE,TRUNCATE') then
      raise exception 'Check grants and RLS on %', t;
    end if;
  end loop;
  if has_table_privilege('anon', 'football_internal.editors', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('authenticated', 'football_internal.editors', 'SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'Unexpected access to scorekeeper list';
  end if;
end;
$$;
set local role anon;
select count(*) as players from public.football_players;
select count(*) as matches from public.football_matches;
rollback;
