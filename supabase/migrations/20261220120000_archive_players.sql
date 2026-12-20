alter table public.football_players add column archived boolean not null default false;
do $migration$
declare
  definition text := pg_get_functiondef('public.football_pin_gateway(text,text,jsonb)'::regprocedure);
  original text := 'position_code=person.position_code,revision=person.revision';
begin
  if strpos(definition,original)=0 then raise exception 'Unexpected player update'; end if;
  execute replace(definition,original,'archived=coalesce(person.archived,archived),' || original);
end
$migration$;
