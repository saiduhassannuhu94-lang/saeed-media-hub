# Milestone 001 Engineering Audit

Audit date: 2026-12-28
Scope: original Saeed Media Hub repository and linked Vercel/Supabase project.
Branch: `integration/milestone-001-reconciliation`
Production safety: no production branch, production deployment, live database schema, or live records were changed during this audit. The Vercel production deployment was independently checked and remains READY on `main` at commit `3ea37eb567de4e6933736d07cc96989596abd2bf`, aliased to `saeed-media-hub.vercel.app`.

## 1. Source integration

- Integration branch is based on `feature/revenue-ready-service-packages`.
- The branch comparison found only two required storefront reconciliations in shared source: `index.html` and `script.js`.
- Existing package, portfolio, privacy, terms, order, CSS and portfolio asset files were already present in the revenue-ready foundation; they were not recopied.
- Homepage changes preserve the existing Staff Portal link.
- The currently deployed `submit-customer-enquiry` Edge Function source was retrieved from Supabase and added to source control at `supabase/functions/submit-customer-enquiry/index.ts`.
- Draft review: https://github.com/saiduhassannuhu94-lang/saeed-media-hub/pull/4

## 2. Preview and static checks

- Vercel Preview deployment for commit `adff04352a3d55637410929dfaabfb96935ba15b` reached `READY`.
- Vercel build events show source clone, `vercel build`, output completion and deployment completion.
- `script.js` JavaScript parse check: PASS.
- `showcase.js` JavaScript parse check: PASS.
- `admin.js` JavaScript parse check: PASS.
- Staff dashboard DOM audit: 142 static ID references checked against 111 HTML IDs; zero missing IDs and zero duplicate IDs.
- Order form inline JavaScript parse check: PASS; five direct DOM ID references resolve, and the form payload field names match the deployed enquiry function's accepted input contract.
- Frontend secret-pattern scan: no service-role key, OpenAI secret key, or shared AI beta-code reference found in the public homepage/staff-dashboard assets; the Supabase publishable key is present as expected.
- Homepage local references checked: 39; missing local references: 0.
- Local references checked on `packages.html`, `portfolio.html`, `order.html`, `privacy.html` and `terms.html`; missing local references: 0.
- GitHub Actions workflow runs for the reviewed commit: none returned.
- Browser-level interaction, form submission, authenticated staff access, mobile viewport and payment workflows have NOT been verified by these static checks.

Preview URL (may require Vercel SSO): https://saeed-media-4tr0kce58-saiduhassannuhu94-langs-projects.vercel.app

## 3. Supabase infrastructure findings

- Supabase project reports `ACTIVE_HEALTHY`.
- Edge Function `submit-customer-enquiry` is listed as `ACTIVE`, version 6, with JWT verification disabled because it is a public customer form endpoint. The function performs its own input checks and uses server-side service credentials.
- Database table listing and migration-history reads repeatedly failed with connection timeouts. Therefore live schema, RLS policies, migration history and function dependencies remain UNVERIFIED.
- The checked-in migrations `202612140003_payment_receipts_and_verification_guard.sql` and `202612140003_project_expense_ledger.sql` share the same version prefix. Do not rename, reorder or apply migrations until the live migration ledger is read and reconciled.
- The deployed enquiry function calls `public.consume_public_enquiry_limit`, but no checked-in migration defining that RPC was found. Its live existence and implementation are unverified. Enquiry submissions may fail closed if the RPC is absent.
- Supabase currently lists `submit-customer-enquiry` as the only deployed Edge Function. `verify-paystack-payment` exists in the repository but is not listed as deployed.
- Do not deploy the Paystack function until schema, RPC permissions, Paystack secrets, CORS, duplicate-reference handling and end-to-end verification have been reviewed.

## 4. Existing AI endpoint assessment

`api/chat.js` currently:
- authenticates with one shared `SAEED_AI_BETA_CODE`, not an authenticated staff identity;
- uses an in-memory rate-limit map, which is not durable across serverless instances;
- defaults to the legacy model setting `gpt-6-luna`;
- accepts up to 12 user/assistant messages and sends them to the Responses API.

This is not suitable as the final SAEED MUSE company assistant. Replace the shared-code gate with Supabase staff authentication and role checks, durable usage controls, model routing, audit logging and explicit human approval for consequential company actions.

## 5. Release blockers

1. Restore reliable read-only Supabase inspection and capture the live table/column/constraint/RLS inventory.
2. Read the applied migration ledger and resolve the duplicate migration version safely.
3. Verify the deployed enquiry rate-limit RPC and add its canonical source/migration to the repository if missing.
4. Verify all RLS policies and grants for staff profiles, enquiries, quotes, projects, communication logs, payments and expenses.
5. Review Paystack verification against the live schema and test duplicate, invalid, mismatched and over-balance transactions in test mode. Replace the current read-then-insert balance check with an atomic database operation/locking strategy before enabling gateway payments; concurrent verified payments could otherwise both pass the same remaining-balance check.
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
