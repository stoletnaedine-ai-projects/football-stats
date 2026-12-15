-- Authenticated users can only ask about their own access.
create function public.football_can_edit()
returns boolean language sql stable security invoker set search_path = ''
as $$ select football_internal.can_edit() $$;
revoke all on function public.football_can_edit() from public, anon, authenticated;
grant execute on function public.football_can_edit() to authenticated;
-- Keep the role table private, even if a future grant exposes the schema.
create policy editors_private on football_internal.editors as restrictive
  for all to anon, authenticated using (false) with check (false);
