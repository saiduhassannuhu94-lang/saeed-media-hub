-- Project payment ledger for owner/admin financial tracking.
-- Applied to the connected Supabase project on 2026-12-14.
begin;

create table if not exists public.project_payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  payment_method text not null check (payment_method in ('bank_transfer','cash','paystack','other')),
  payment_reference text,
  received_at timestamptz not null default now(),
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists project_payments_project_id_idx
  on public.project_payments(project_id);
create index if not exists project_payments_received_at_idx
  on public.project_payments(received_at desc);

alter table public.project_payments enable row level security;

drop policy if exists "Managers read project payments" on public.project_payments;
drop policy if exists "Managers record project payments" on public.project_payments;
drop policy if exists "Managers update project payments" on public.project_payments;
drop policy if exists "Managers delete project payments" on public.project_payments;

create policy "Managers read project payments"
  on public.project_payments for select to authenticated
  using (public.is_staff_manager());

create policy "Managers record project payments"
  on public.project_payments for insert to authenticated
  with check (
    public.is_staff_manager()
    and recorded_by = (select auth.uid())
  );

revoke all on public.project_payments from anon, public;
grant select, insert on public.project_payments to authenticated;

commit;
