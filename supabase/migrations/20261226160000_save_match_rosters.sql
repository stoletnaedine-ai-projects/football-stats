do $migration$
declare d text := pg_get_functiondef('public.football_pin_gateway(text,text,jsonb)'::regprocedure);
begin
 if md5((select prosrc from pg_proc where oid='public.football_pin_gateway(text,text,jsonb)'::regprocedure)) <> '277037899b38f7b9d3684297ec511513' then raise exception 'Unexpected gateway'; end if;
 d:=replace(d,'ended_at=fixture.ended_at,events=fixture.events,','ended_at=fixture.ended_at,events=fixture.events,
          teams=fixture.teams,keepers=fixture.keepers,');
 execute d;
end
$migration$;
