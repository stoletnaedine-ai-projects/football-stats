-- An email editor may return a deleted match to history. Drafts stay separate.
create policy restore_matches on public.football_matches for update to authenticated
 using (deleted_at is not null and draft_manual is null and (select football_internal.can_edit()))
 with check (deleted_at is null and draft_manual is null and (select football_internal.can_edit()));
do $migration$
declare d text:=pg_get_functiondef('public.football_pin_gateway(text,text,jsonb)'::regprocedure);
begin
 if md5((select prosrc from pg_proc where oid='public.football_pin_gateway(text,text,jsonb)'::regprocedure))<>'5e247829ca2eb9ca9c4db5b28bf4782f' then raise exception 'Unexpected gateway';end if;
 d:=replace(d,$a$if action='check' and payload->>'read'='draft'$a$,$b$if action='check' and payload->>'read'='archive' then return jsonb_build_object('archive',(select coalesce(jsonb_agg(to_jsonb(m) order by m.deleted_at desc),'[]'::jsonb) from public.football_matches m where deleted_at is not null and draft_manual is null)); end if;
  if action='check' and payload->>'read'='draft'$b$);
 d:=replace(d,'if fixture.deleted_at is null and (fixture.draft_manual', $b$if payload->'deleted_at'='null'::jsonb and fixture.draft_manual is null then
        update public.football_matches set deleted_at=null,revision=fixture.revision,operation_id=fixture.operation_id
        where id=fixture.id and revision=fixture.revision-1 and deleted_at is not null and draft_manual is null
        returning operation_id into receipt;
      elsif fixture.deleted_at is null and (fixture.draft_manual$b$);
 execute d;
end
$migration$;
