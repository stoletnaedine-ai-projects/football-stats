-- Preserve the existing PIN validation, permissions, and revision/receipt checks.
do $migration$
declare
  gateway regprocedure := 'public.football_pin_gateway(text,text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(gateway);
  original text := 'update public.football_players set position_code=person.position_code,revision=person.revision,operation_id=person.operation_id';
  replacement text := 'update public.football_players set display_name=coalesce(person.display_name,display_name),
        position_code=person.position_code,revision=person.revision,operation_id=person.operation_id';
begin
  if strpos(definition,original)=0 then
    raise exception 'Unexpected player update in football_pin_gateway';
  end if;
  execute replace(definition,original,replacement);
end
$migration$;
