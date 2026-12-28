# Milestone 001 Engineering Audit

Audit date: 2026-12-28
Scope: original Saeed Media Hub repository and linked Vercel/Supabase project.
Branch: `integration/milestone-001-reconciliation`
PR: https://github.com/saiduhassannuhu94-lang/saeed-media-hub/pull/4
Production safety: no production branch, production deployment, live database schema, or live records were changed during this audit. Production remains READY on `main` at the previously verified commit `3ea37eb567de4e6933736d07cc96989596abd2bf`.

## 1. Source integration

- Integration branch is based on `feature/revenue-ready-service-packages`.
- The branch comparison found two required storefront reconciliations in shared source: `index.html` and `script.js`.
- Existing package, portfolio, privacy, terms, order, CSS and portfolio asset files were already present in the revenue-ready foundation; they were not recopied.
- Homepage changes preserve the existing Staff Portal link.
- The deployed `submit-customer-enquiry` Edge Function source is checked into `supabase/functions/submit-customer-enquiry/index.ts`.
- Exact source comparison was repeated against the currently deployed function: repository content and deployed `index.ts` match byte-for-byte (7,670 characters). The deployed function reports version 6 and SHA-256 `ed592cc8fd79d9a21464c2d88ff616ef651be04d71634953bd08830254694af1`.

## 2. Preview and validation

- The app-source revision `092991ad8ec8b4160c1457c4f603c4db5ec1cfa2` has a Vercel Preview deployment in READY state. Subsequent commits on this PR only update this audit document.
- Deployment ID: `dpl_37ygu4hTjEwwrE26vm9BPVeSaEpa`.
- Preview URL: https://saeed-media-5br3ym5hm-saiduhassannuhu94-langs-projects.vercel.app
- The protected preview was successfully fetched through Vercel's authenticated preview-fetch path. HTTP 200 was confirmed for `/`, `/packages.html`, `/order.html`, `/admin.html`, `/privacy.html` and `/terms.html`.
- The homepage HTML returned the expected integrated tagline, customer quote CTA, services, portfolio, contact section and Staff Portal link.
- JavaScript parse checks previously passed for `script.js`, `showcase.js`, `admin.js` and the inline order-form script.
- Staff dashboard DOM audit: 142 static ID references checked against 111 HTML IDs; zero missing IDs and zero duplicate IDs.
- Order form inline JavaScript parse check: five direct DOM ID references resolve, and the form payload field names match the deployed enquiry function's accepted input contract.
- Frontend secret-pattern scan found no service-role key, OpenAI secret key or shared AI beta-code reference in public homepage/dashboard assets; the Supabase publishable key is expected.
- Homepage local references checked: 39; missing local references: 0.
- Local references checked on `packages.html`, `portfolio.html`, `order.html`, `privacy.html` and `terms.html`; missing local references: 0.
- GitHub Actions workflow runs for the reviewed commit were not returned.
- These are HTTP/static checks, not a real browser interaction test. Form submission, authenticated staff access, mobile viewport behavior and payment workflows remain unverified. No customer data or payment was submitted.

## 3. Supabase infrastructure findings

- Supabase control-plane project details report `ACTIVE_HEALTHY` for project `xzdpeejdgeiqgptvchlh`.
- Database-backed reads remain unavailable: `list_tables`, `list_migrations` and a read-only `execute_sql` probe all failed with connection timeouts.
- The project issue/check endpoint reports security, performance and health checks as `unavailable`, with the reason that the project is currently hibernated and should wake on a supported request. Therefore an `ACTIVE_HEALTHY` control-plane status is not sufficient evidence that database inspection is working.
- Supabase branch listing returned no development branches.
- The deployed `submit-customer-enquiry` Edge Function is ACTIVE, version 6, with JWT verification disabled for its public customer-form use case. It validates inputs and uses server-side service credentials.
- The deployed function calls `public.consume_public_enquiry_limit`. No checked-in migration defining that RPC has been identified. Its live definition, existence and permissions remain unverified. Enquiry submissions may fail closed if it is absent.
- The only deployed Edge Function returned by Supabase is `submit-customer-enquiry`. `verify-paystack-payment` exists in the repository but is not listed as deployed.
- The checked-in migrations `202612140003_payment_receipts_and_verification_guard.sql` and `202612140003_project_expense_ledger.sql` share the same version prefix. Do not rename, reorder or apply migrations until the live migration ledger is available and reconciled.
- The unified log query returned no available log sources/results during this inspection; this does not establish that the application has no errors.
- Do not deploy the Paystack function until schema, RPC permissions, Paystack secrets, CORS, duplicate-reference handling and end-to-end verification have been reviewed.


### Additional authorization and origin review

- The staff dashboard loads records using the authenticated Supabase client. Its `owner/admin` checks mostly hide or disable management controls in the browser; several delegated update handlers do not repeat the role check before issuing database writes. Browser controls are not an authorization boundary. Database RLS and grants must independently restrict manager-only changes, payment records, expenses and other protected data. This cannot be signed off until the live policies and grants are inspected and tested with staff accounts of each role.
- The deployed public enquiry function's CORS helper accepts any HTTPS hostname matching the team's Vercel preview naming pattern, not only one fixed preview deployment. This is not a substitute for authorization on a public endpoint, but the preview-origin rule should be narrowed to approved preview origins or deliberately documented before release.

## 4. Existing AI endpoint assessment

`api/chat.js` currently:
- authenticates with one shared `SAEED_AI_BETA_CODE`, not an authenticated staff identity;
- uses an in-memory rate-limit map, which is not durable across serverless instances;
- defaults to the legacy model setting `gpt-6-luna`;
- accepts up to 12 user/assistant messages and sends them to the Responses API.

This is not suitable as the final SAEED MUSE company assistant. Replace the shared-code gate with Supabase staff authentication and role checks, durable usage controls, model routing, audit logging and explicit human approval for consequential company actions.

## 5. Release blockers

1. Restore reliable database connectivity and capture the live table/column/constraint/RLS/grant inventory.
2. Read the applied migration ledger and resolve the duplicate migration version safely.
3. Verify the deployed enquiry rate-limit RPC and add its canonical source/migration to the repository if missing.
4. Verify RLS policies and grants for staff profiles, enquiries, quotes, projects, communication logs, payments and expenses.
5. Review Paystack verification against the live schema and test duplicate, invalid, mismatched and over-balance transactions in test mode. The current function performs duplicate-reference lookup, remaining-balance calculation and insert as separate requests, so concurrent calls can race on project balance. A separate checked-in migration, `202612140004_unique_paystack_payment_reference.sql`, creates a partial unique index on `project_payments(payment_reference)` for Paystack rows; this is a database-level duplicate-reference safeguard if that migration has been applied successfully. Its presence in Git does not prove it is present in the live database, because the applied migration ledger is unavailable. The function also does not currently translate a unique-violation insert response into a clear duplicate-reference response. Before enabling gateway payments, verify the index exists in the live database, handle unique violations safely, and move remaining-balance validation plus insertion into one atomic database operation/transaction.
6. Replace the beta-code AI endpoint design with authenticated staff-only SAEED MUSE architecture.
7. Complete browser-level smoke tests on Android and desktop.

## 6. Explicit non-actions

- No merge to `main`.
- No production deployment.
- No Supabase migration applied.
- No Edge Function deployed or changed.
- No Paystack transaction performed.
- No production secrets read or changed.

## 7. Acceptance gate

Milestone 001 is not complete until the release blockers above are resolved, browser-level workflow tests pass, security/RLS checks are evidenced, and the owner explicitly approves any production release.
