-- Prevent one Paystack transaction reference from being recorded twice.
-- Apply only after confirming existing Paystack references contain no duplicates.
create unique index if not exists project_payments_paystack_reference_uidx
on public.project_payments(payment_reference)
where payment_method = 'paystack' and payment_reference is not null;
