-- Project expense ledger for manager-only cost and profitability reporting.
-- Applied to the connected Supabase project on 2026-12-14.
begin;

create table if not exists public.project_expenses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  category text not null check (category in ('production','transport','software','subcontractor','equipment','marketing','other')),
  description text not null check (length(trim(description)) between 3 and 1000),
  expense_reference text,
  spent_at timestamptz not null default now(),
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists project_expenses_project_id_idx
  on public.project_expenses(project_id);
create index if not exists project_expenses_spent_at_idx
  on public.project_expenses(spent_at desc);

alter table public.project_expenses enable row level security;

drop policy if exists "Managers read project expenses" on public.project_expenses;
drop policy if exists "Managers record project expenses" on public.project_expenses;

create policy "Managers read project expenses"
  on public.project_expenses for select to authenticated
  using (public.is_staff_manager());

create policy "Managers record project expenses"
  on public.project_expenses for insert to authenticated
  with check (
    public.is_staff_manager()
    and recorded_by = (select auth.uid())
  );

revoke all on public.project_expenses from anon, public;
grant select, insert on public.project_expenses to authenticated;

commit;
