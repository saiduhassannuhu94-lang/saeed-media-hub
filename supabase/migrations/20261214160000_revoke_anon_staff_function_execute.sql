-- Mission 12 release hardening: staff role helpers are only for signed-in users.
-- Keep authenticated execution because staff RLS policies call these helpers.
-- Remove direct execution from anonymous clients.
begin;

revoke execute on function public.current_staff_role() from anon, public;
revoke execute on function public.is_staff_manager() from anon, public;

grant execute on function public.current_staff_role() to authenticated;
grant execute on function public.is_staff_manager() to authenticated;

commit;
