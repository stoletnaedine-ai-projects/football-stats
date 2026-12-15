alter table public.football_players alter column initial_rating set default 65;
update public.football_players
set initial_rating = 65, revision = revision + 1, operation_id = gen_random_uuid()
where initial_rating is null;
