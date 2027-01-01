# SAEED AI — Generator Foundation 001

## Product decision
SAEED AI is a generator-first product within Saeed Media Hub. Initial access is for both public customers and the internal production team. The first release focuses on real AI video generation, not a general-purpose chatbot.

## First-release scope
- Text-to-video and image-to-video.
- Prompt, reference-image upload, aspect-ratio and duration controls, subject to the selected provider.
- Asynchronous generation jobs with queued, submitting, processing, completed, failed and cancelled states.
- Private output storage, authenticated preview/download and job history.
- Server-side usage accounting and provider-cost tracking.

Timeline editing, multi-scene orchestration, voice generation, audio post-production and a multi-provider marketplace are later phases.

## Architecture
1. Existing Saeed Media Hub website remains the product and account entry point.
2. Supabase Auth provides customer identity. Existing staff profiles and roles are reused only after authorization policies are verified.
3. A server-side generation API validates identity, workspace membership, request limits, prompt constraints and available credits.
4. A provider adapter translates internal requests into the selected vendor API format. Provider credentials remain server-side.
5. A durable job record is created before provider submission. Rendering is asynchronous.
6. Provider webhooks or a controlled polling worker update job state.
7. Generated media is stored in private storage and served using short-lived signed URLs.
8. An immutable usage ledger records reservations, actual consumption, refunds and provider cost.

## Proposed data model
Use a dedicated saeed_ai schema or equivalent isolated tables, subject to Supabase exposure and RLS review:
- workspaces: owner, workspace type, display name and lifecycle.
- workspace_members: user, workspace and role.
- generation_jobs: owner/workspace, provider, model, prompt, settings, status, provider job ID, timestamps and safe error code.
- media_assets: workspace, job, storage object key, media type, dimensions, duration and checksum.
- job_events: append-only state transitions and provider event IDs.
- usage_ledger: idempotent credit reservations, debits, refunds and provider cost.

Never store provider secrets in database rows or browser code. Do not use user-editable metadata as an authorization source.

## Proposed API contract
POST /api/saeed-ai/generations
- mode: text_to_video or image_to_video
- prompt: bounded text
- aspectRatio: provider-supported ratio
- durationSeconds: provider-supported duration
- referenceAssetId: required for image-to-video
- idempotencyKey: client-generated unique request key

Return 202 Accepted with jobId, status and a status URL. Acceptance does not mean the video has been generated.

GET /api/saeed-ai/generations/:jobId returns only a job owned by the authenticated workspace.

Cancellation is best-effort and must reconcile provider charges and credit reservations.

## Provider selection gate
Benchmark candidate APIs using identical representative prompts and reference images. Compare commercial-use terms, regional availability, text/image-to-video support, duration/resolution limits, output quality and character consistency, median and tail latency, completion rate, total cost per usable second, webhook reliability and rate limits.

Only implement a provider adapter after one provider has been tested with real credentials in a non-production environment.

## Security and reliability gates
- Verify Supabase Auth sessions server-side on every protected request.
- Check workspace membership and roles server-side; enforce RLS in the database.
- Use private storage buckets and short-lived signed URLs.
- Keep provider secrets out of client bundles, logs and public environment variables.
- Use idempotency for job submission, webhook processing and ledger entries.
- Enforce per-user/workspace rate limits and spend caps.
- Reserve credits before submission; reconcile and refund deterministically on failure.
- Validate file type, size, MIME and image decoding; do not trust filename or client MIME alone.
- Verify webhook signatures and prevent replay.
- Redact prompts and personal data from logs where not needed.
- Test cross-user access, duplicate submissions, duplicate webhooks, provider failures and refund correctness.

## Existing integration audit notes
Production /ai.html is a chatbot. Production ai.js uses browser localStorage for account records and stores plaintext passwords. It must not be extended as the authentication layer for a public generator.

The reconciliation branch contains a shared beta-code gate, not individual customer authentication. It also contains migration files with a duplicate timestamp prefix. Live Supabase migration provenance must be reconciled before applying any integration migration.

The live database reports RLS enabled on the inspected public tables. This is a baseline, not proof that policies are correct. Staff-role security-definer functions and broad permissive policies require review. Supabase advisors also report disabled leaked-password protection and missing foreign-key indexes.

## Release sequence
1. Reconcile integration branch, production baseline and live migration ledger.
2. Verify Supabase Auth configuration and create isolated development/test resources.
3. Benchmark video providers and choose one based on measured evidence.
4. Implement authenticated job creation and provider adapter.
5. Implement asynchronous status handling, private storage and history.
6. Add usage ledger, caps, reconciliation and refunds.
7. Run security, reliability, mobile and cost tests.
8. Release to a controlled public beta and internal team.

## Non-goals for this milestone
No production merge, production migration, production secret change, live customer invitation or payment activation.
