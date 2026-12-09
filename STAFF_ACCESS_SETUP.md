# Saeed Media Hub staff access setup

The operations page is `/admin.html`. It is intentionally excluded from search indexing and is not linked from the main customer navigation.

## 1. Create the owner login

1. Open the Supabase project **Saeed Media Hub**.
2. Go to **Authentication → Users**.
3. Add the owner's email address and set a strong password.
4. Confirm the account if the dashboard offers that option.

Do not put the password or any secret key in this repository or in a public message.

## 2. Authorise the owner

In **SQL Editor**, run the following after replacing the two quoted placeholders with the owner's exact email address and display name:

```sql
insert into public.staff_profiles (user_id, full_name, role, is_active)
select id, 'OWNER DISPLAY NAME', 'owner', true
from auth.users
where lower(email) = lower('OWNER EMAIL ADDRESS')
on conflict (user_id) do update
set full_name = excluded.full_name,
    role = 'owner',
    is_active = true;
```

The query should insert or update exactly one staff profile. If it returns no row, check that the Auth user exists and that the email matches.

## 3. Sign in

Open `https://saeed-media-hub.vercel.app/admin.html` after the feature branch is deployed, then sign in using the owner email and password.

## Security notes

- The browser uses the project's **publishable** key. It is designed for client use and is not a secret.
- Never expose a Supabase secret/service-role key in `admin.js`, HTML, or any other browser file.
- All five business tables have Row Level Security enabled. Only authenticated users with an active row in `staff_profiles` can access business records.
- A login without an active staff profile is rejected by the page and receives no business-data access.
- The public customer order form now saves a new enquiry through the protected `submit-customer-enquiry` Edge Function before opening WhatsApp. The customer receives a reference code. Staff can still add enquiries manually when a request arrives by phone or another channel.
- Quotes are saved as drafts. The dashboard does not send quotes, collect payments, or claim that a customer accepted an offer.
- Do not enter bank credentials, passwords, identity documents, or other unnecessary sensitive data into customer notes.
