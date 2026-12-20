alter table public.football_matches add column draft_manual jsonb
 check (draft_manual is null or (jsonb_typeof(draft_manual)='array' and jsonb_array_length(draft_manual)=2 and ended_at is null and events='[]'::jsonb));
create unique index football_one_draft on public.football_matches ((true)) where draft_manual is not null and deleted_at is null;
alter policy read_matches on public.football_matches using (deleted_at is null and draft_manual is null);
-- Only authenticated editors and the already validated PIN session can read a draft.
do $migration$
declare
 d text := pg_get_functiondef('public.football_pin_gateway(text,text,jsonb)'::regprocedure);
begin
 if md5((select prosrc from pg_proc where oid='public.football_pin_gateway(text,text,jsonb)'::regprocedure))<>'bbd0b755ebccb726b362ed404ff00c02' then raise exception 'Unexpected gateway'; end if;
 d:=replace(d, $a$if action='check' then return$a$, $b$if action='check' and payload->>'read'='draft' then
    return jsonb_build_object('draft',(select to_jsonb(m) from public.football_matches m where draft_manual is not null and deleted_at is null));
  end if;
  if action='check' then return$b$);
 d:=replace(d,'teams,keepers,events,operation_id)','teams,keepers,events,operation_id,draft_manual)');
 d:=replace(d,'fixture.events,fixture.operation_id)','fixture.events,fixture.operation_id,fixture.draft_manual)');
 d:=replace(d,'if fixture.deleted_at is not null then', $b$if fixture.deleted_at is null and (fixture.draft_manual is not null or exists(select 1 from public.football_matches where id=fixture.id and draft_manual is not null)) then
        update public.football_matches set venue=fixture.venue,started_at=fixture.started_at,
          teams=fixture.teams,keepers=fixture.keepers,draft_manual=fixture.draft_manual,
          revision=fixture.revision,operation_id=fixture.operation_id
        where id=fixture.id and revision=fixture.revision-1 and deleted_at is null and draft_manual is not null
        returning operation_id into receipt;
      elsif fixture.deleted_at is not null then$b$);
 execute d;
end
$migration$;
