-- Saeed Media Hub: role-based staff permissions
-- Roles already supported by staff_profiles: owner, admin, staff.
-- "admin" is the manager role in the staff UI.
-- Apply only after reviewing the preview and backing up the current policies.

create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select sp.role
  from public.staff_profiles sp
  where sp.user_id = (select auth.uid())
    and sp.is_active = true
  limit 1;
$$;

create or replace function public.is_staff_manager()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.current_staff_role() in ('owner', 'admin'), false);
$$;

revoke all on function public.current_staff_role() from public;
revoke all on function public.is_staff_manager() from public;
grant execute on function public.current_staff_role() to authenticated;
grant execute on function public.is_staff_manager() to authenticated;

alter table public.staff_profiles enable row level security;
alter table public.customer_enquiries enable row level security;
alter table public.quotes enable row level security;
alter table public.projects enable row level security;
alter table public.communication_logs enable row level security;

-- Remove the broad active-staff policies before adding least-privilege policies.
drop policy if exists "Staff can read own profile" on public.staff_profiles;
drop policy if exists "Active staff can create enquiries" on public.customer_enquiries;
drop policy if exists "Active staff can delete enquiries" on public.customer_enquiries;
drop policy if exists "Active staff can read enquiries" on public.customer_enquiries;
drop policy if exists "Active staff can update enquiries" on public.customer_enquiries;
drop policy if exists "Active staff manage projects" on public.projects;
drop policy if exists "Active staff manage quotes" on public.quotes;
drop policy if exists "Active staff manage communication logs" on public.communication_logs;

-- Staff directory: staff may read their own profile; owner/admin may manage the directory.
create policy "Staff read own profile or managers read all"
on public.staff_profiles for select to authenticated
using (user_id = (select auth.uid()) or public.is_staff_manager());

create policy "Managers insert staff profiles"
on public.staff_profiles for insert to authenticated
with check (public.is_staff_manager());

create policy "Managers update staff profiles"
on public.staff_profiles for update to authenticated
using (public.is_staff_manager())
with check (public.is_staff_manager());

create policy "Managers delete staff profiles"
on public.staff_profiles for delete to authenticated
using (public.is_staff_manager());

-- Enquiries: managers manage all; staff create and read only enquiries assigned to themselves.
create policy "Managers manage all enquiries"
on public.customer_enquiries for all to authenticated
using (public.is_staff_manager())
with check (public.is_staff_manager());

create policy "Staff read assigned enquiries"
on public.customer_enquiries for select to authenticated
using (
  public.current_staff_role() = 'staff'
  and assigned_to = (select auth.uid())
);

create policy "Staff create assigned enquiries"
on public.customer_enquiries for insert to authenticated
with check (
  public.current_staff_role() = 'staff'
  and assigned_to = (select auth.uid())
  and created_by = (select auth.uid())
);

-- Quotes: staff may view quotes only for their assigned enquiries. Managers manage all.
create policy "Managers manage all quotes"
on public.quotes for all to authenticated
using (public.is_staff_manager())
with check (public.is_staff_manager());

create policy "Staff read quotes for assigned enquiries"
on public.quotes for select to authenticated
using (
  public.current_staff_role() = 'staff'
  and exists (
    select 1 from public.customer_enquiries e
    where e.id = quotes.enquiry_id
      and e.assigned_to = (select auth.uid())
  )
);

-- Projects: staff may view projects only for their assigned enquiries. Managers manage all.
create policy "Managers manage all projects"
on public.projects for all to authenticated
using (public.is_staff_manager())
with check (public.is_staff_manager());

create policy "Staff read projects for assigned enquiries"
on public.projects for select to authenticated
using (
  public.current_staff_role() = 'staff'
  and exists (
    select 1 from public.customer_enquiries e
    where e.id = projects.enquiry_id
      and e.assigned_to = (select auth.uid())
  )
);

-- Communication: staff may read and log interactions for assigned enquiries.
-- Only managers can edit/delete logs or complete follow-ups.
create policy "Managers manage all communication logs"
on public.communication_logs for all to authenticated
using (public.is_staff_manager())
with check (public.is_staff_manager());

create policy "Staff read logs for assigned enquiries"
on public.communication_logs for select to authenticated
using (
  public.current_staff_role() = 'staff'
  and exists (
    select 1 from public.customer_enquiries e
    where e.id = communication_logs.enquiry_id
      and e.assigned_to = (select auth.uid())
  )
);

create policy "Staff add logs for assigned enquiries"
on public.communication_logs for insert to authenticated
with check (
  public.current_staff_role() = 'staff'
  and logged_by = (select auth.uid())
  and exists (
    select 1 from public.customer_enquiries e
    where e.id = communication_logs.enquiry_id
      and e.assigned_to = (select auth.uid())
  )
);
