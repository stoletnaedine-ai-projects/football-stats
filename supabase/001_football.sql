-- Run once in Supabase SQL Editor. No data or credentials in this migration.
begin;

create schema football_internal;
revoke all on schema football_internal from public, anon, authenticated;

-- Only the project administrator grants scorekeeper access.
create table football_internal.editors (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table football_internal.editors enable row level security;
revoke all on table football_internal.editors from public, anon, authenticated;

create function football_internal.can_edit()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from football_internal.editors where user_id = (select auth.uid())
  );
$$;
revoke all on function football_internal.can_edit() from public, anon, authenticated;
grant usage on schema football_internal to authenticated;
grant execute on function football_internal.can_edit() to authenticated;

-- Client-generated UUIDs remain stable before and after the first sync.
create table public.football_players (
  id uuid primary key,
  display_name text not null check (length(btrim(display_name)) between 1 and 60),
  position_code smallint not null default 0 check (position_code between 0 and 5),
  initial_rating smallint check (initial_rating between 1 and 99),
  revision integer not null default 1 check (revision > 0),
  operation_id uuid not null unique,
  updated_at timestamptz not null default now()
);

-- Keep a whole match together. Score and ratings are derived from events.
create table public.football_matches (
  id uuid primary key,
  venue text not null check (length(btrim(venue)) between 1 and 100),
  started_at timestamptz not null,
  ended_at timestamptz check (ended_at is null or ended_at >= started_at),
  teams jsonb not null check (jsonb_typeof(teams) = 'array' and jsonb_array_length(teams) = 2
    and jsonb_typeof(teams->0) = 'array' and jsonb_typeof(teams->1) = 'array'),
  keepers jsonb not null check (jsonb_typeof(keepers) = 'array' and jsonb_array_length(keepers) = 2),
  events jsonb not null default '[]'::jsonb check (jsonb_typeof(events) = 'array'),
  revision integer not null default 1 check (revision > 0),
  operation_id uuid not null unique,
  updated_at timestamptz not null default now()
);
create index football_matches_start on public.football_matches (started_at desc);

-- A stale retry must not overwrite a later edit. The client also filters
-- PATCH by id and previous revision, then verifies operation_id on retry.
create function football_internal.guard_revision()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.revision <> 1 then raise exception 'Expected initial revision 1'; end if;
  else
    if new.id <> old.id or new.revision <> old.revision + 1
        or new.operation_id = old.operation_id then
      raise exception 'Conflicting football revision' using errcode = '40001';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function football_internal.guard_revision() from public, anon, authenticated;
create trigger check_player_revision before insert or update on public.football_players
  for each row execute function football_internal.guard_revision();
create trigger check_match_revision before insert or update on public.football_matches
  for each row execute function football_internal.guard_revision();

alter table public.football_players enable row level security;
alter table public.football_matches enable row level security;
revoke all on table public.football_players, public.football_matches from public, anon, authenticated;
grant select on table public.football_players, public.football_matches to anon, authenticated;
grant insert, update on table public.football_players, public.football_matches to authenticated;

create policy read_players on public.football_players for select to anon, authenticated using (true);
create policy read_matches on public.football_matches for select to anon, authenticated using (true);
create policy add_players on public.football_players for insert to authenticated
  with check ((select football_internal.can_edit()));
create policy edit_players on public.football_players for update to authenticated
  using ((select football_internal.can_edit())) with check ((select football_internal.can_edit()));
create policy add_matches on public.football_matches for insert to authenticated
  with check ((select football_internal.can_edit()));
create policy edit_matches on public.football_matches for update to authenticated
  using ((select football_internal.can_edit())) with check ((select football_internal.can_edit()));

commit;
