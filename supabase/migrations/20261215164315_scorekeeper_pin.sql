-- Only the server-side PIN gateway can execute this function.
-- The operator provisions a bcrypt verifier separately. Never commit it.
create table football_internal.pin_access (
  singleton boolean primary key default true check(singleton),
  verifier text not null,
  failures integer not null default 0,
  locked_until timestamptz,
  generation uuid not null default gen_random_uuid()
);
create table football_internal.pin_sessions (
  fingerprint bytea primary key,
  generation uuid not null,
  valid_until timestamptz not null
);
alter table football_internal.pin_access enable row level security;
alter table football_internal.pin_sessions enable row level security;
revoke all on football_internal.pin_access, football_internal.pin_sessions from public, anon, authenticated;
create policy never_direct_pin on football_internal.pin_access as restrictive for all to anon,authenticated using(false) with check(false);
create policy never_direct_sessions on football_internal.pin_sessions as restrictive for all to anon,authenticated using(false) with check(false);
grant usage on schema football_internal to service_role;
grant select,update on football_internal.pin_access to service_role;
grant select,insert,delete on football_internal.pin_sessions to service_role;
grant select,insert,update on public.football_players,public.football_matches to service_role;

create function public.football_pin_gateway(action text, credential text, payload jsonb default null)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  config football_internal.pin_access%rowtype;
  secret text;
  expiry timestamptz;
  hash bytea;
  person public.football_players%rowtype;
  fixture public.football_matches%rowtype;
  receipt uuid;
begin
  if current_user <> 'service_role' or credential is null then
    return '{"error":"denied"}';
  end if;
  if action='login' then
    if credential !~ '^[0-9]{4}$' then return '{"error":"invalid"}'; end if;
    select * into config from football_internal.pin_access where singleton for update;
    if not found then return '{"error":"inactive"}'; end if;
    if config.locked_until>clock_timestamp() then return '{"error":"limited"}'; end if;
    if extensions.crypt(credential,config.verifier) is distinct from config.verifier then
      update football_internal.pin_access set
        failures=case when failures>=4 then 0 else failures+1 end,
        locked_until=case when failures>=4 then clock_timestamp()+interval '15 minutes' end
      where singleton;
      return '{"error":"invalid"}';
    end if;
    update football_internal.pin_access set failures=0,locked_until=null where singleton;
    delete from football_internal.pin_sessions where valid_until<=now() or generation<>config.generation;
    secret:=encode(extensions.gen_random_bytes(32),'hex');
    expiry:=clock_timestamp()+interval '12 hours';
    insert into football_internal.pin_sessions values(sha256(convert_to(secret,'UTF8')),config.generation,expiry);
    return jsonb_build_object('token',secret,'expires',expiry);
  end if;
  if credential !~ '^[0-9a-f]{64}$' then return '{"error":"denied"}'; end if;
  hash:=sha256(convert_to(credential,'UTF8'));
  if action='logout' then
    delete from football_internal.pin_sessions where fingerprint=hash;
    return '{"ok":true}';
  end if;
  if not exists(
    select 1 from football_internal.pin_sessions s join football_internal.pin_access a using(generation)
    where s.fingerprint=hash and valid_until>clock_timestamp()
  ) then return '{"error":"denied"}'; end if;
  if action='check' then return '{"ok":true}'; end if;
  if action='football_players' then
    person:=jsonb_populate_record(null::public.football_players,payload);
    if person.revision=1 then
      insert into public.football_players(id,display_name,position_code,initial_rating,revision,operation_id)
      values(person.id,person.display_name,person.position_code,coalesce(person.initial_rating,65),1,person.operation_id)
      on conflict do nothing returning operation_id into receipt;
    else
      update public.football_players set position_code=person.position_code,revision=person.revision,operation_id=person.operation_id
      where id=person.id and revision=person.revision-1 returning operation_id into receipt;
    end if;
    if receipt is null then select operation_id into receipt from public.football_players where id=person.id; end if;
  elsif action='football_matches' then
    fixture:=jsonb_populate_record(null::public.football_matches,payload);
    if fixture.revision=1 then
      insert into public.football_matches(id,venue,started_at,ended_at,teams,keepers,events,operation_id)
      values(fixture.id,fixture.venue,fixture.started_at,fixture.ended_at,fixture.teams,fixture.keepers,fixture.events,fixture.operation_id)
      on conflict do nothing returning operation_id into receipt;
    else
      update public.football_matches set ended_at=fixture.ended_at,events=fixture.events,revision=fixture.revision,operation_id=fixture.operation_id
      where id=fixture.id and revision=fixture.revision-1 returning operation_id into receipt;
    end if;
    if receipt is null then select operation_id into receipt from public.football_matches where id=fixture.id; end if;
  else return '{"error":"denied"}';
  end if;
  if receipt is null or receipt::text is distinct from (payload->>'operation_id') then return '{"error":"conflict"}'; end if;
  return jsonb_build_object('operation_id',receipt);
end;
$$;
revoke all on function public.football_pin_gateway(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.football_pin_gateway(text,text,jsonb) to service_role;
