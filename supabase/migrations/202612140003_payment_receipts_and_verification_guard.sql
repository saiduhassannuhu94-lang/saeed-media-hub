-- Database-issued receipt numbers and insert-column restrictions for payment records.
-- Applied to the shared Supabase project on 2026-12-14.
begin;

alter table public.project_payments
  add column if not exists receipt_number text,
  add column if not exists verification_status text not null default 'staff_recorded';

alter table public.project_payments
  drop constraint if exists project_payments_verification_status_check;
alter table public.project_payments
  add constraint project_payments_verification_status_check
  check (verification_status in ('staff_recorded','gateway_verified'));

update public.project_payments
set receipt_number = 'SMH-' ||
  to_char(received_at at time zone 'Africa/Lagos','YYYYMMDD') || '-' ||
  upper(substr(replace(id::text,'-',''),1,8))
where receipt_number is null;

create unique index if not exists project_payments_receipt_number_uidx
  on public.project_payments(receipt_number);

create or replace function public.assign_project_payment_receipt_number()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.receipt_number is null or btrim(new.receipt_number) = '' then
    new.receipt_number := 'SMH-' ||
      to_char(coalesce(new.received_at, now()) at time zone 'Africa/Lagos','YYYYMMDD') || '-' ||
      upper(substr(replace(new.id::text,'-',''),1,8));
  end if;
  if new.verification_status is null then
    new.verification_status := 'staff_recorded';
  end if;
  return new;
end;
$$;

drop trigger if exists assign_project_payment_receipt_number on public.project_payments;
create trigger assign_project_payment_receipt_number
before insert on public.project_payments
for each row execute function public.assign_project_payment_receipt_number();

revoke all on function public.assign_project_payment_receipt_number() from public, anon, authenticated;
revoke insert on public.project_payments from authenticated;
grant insert (project_id, amount, currency, payment_method, payment_reference, received_at, notes, recorded_by)
  on public.project_payments to authenticated;

commit;
