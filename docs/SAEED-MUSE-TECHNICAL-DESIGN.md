# SAEED MUSE Technical Design

Status: proposed implementation design  
Milestone: 001 foundation, implementation begins after database access is restored  
Scope: internal company intelligence assistant for Saeed Media Hub  
Audience: authenticated staff only; customer-facing AI is out of scope

## 1. Product boundary

SAEED MUSE is the internal company intelligence assistant. It is not a separate public subscription product and is not a replacement for the customer portal.

MUSE should help authorized staff understand company information and prepare work: enquiries, quotations, projects, tasks, campaign plans, production briefs, service information and operational summaries.

MUSE may draft recommendations and proposed actions. It must not independently send customer messages, issue refunds, change prices, approve payments, alter financial records, delete records, or perform other consequential actions. Those actions require an explicit human review and approval step, followed by a separately authorized execution.

## 2. Identity and authorization

1. The browser obtains a Supabase Auth session through the existing staff sign-in flow.
2. Every MUSE API request sends the user's access token in the Authorization header.
3. The Vercel API validates the token with Supabase Auth. It must not trust a user ID, role, email, or permission supplied in the request body.
4. The server resolves the active staff profile and role from trusted database state. Allowed roles are the existing `owner`, `admin`, and `staff` roles; access to specific company data and actions is role-scoped.
5. Data retrieval should use the caller's authenticated identity and database RLS wherever possible. If a narrowly scoped privileged operation is required, it must enforce the same user and role checks server-side and be logged.
6. Unauthenticated, inactive, or unrecognized staff are denied before any model call.

Authorization must be enforced server-side and in Postgres. Hiding a button in the browser is not authorization.

## 3. Request lifecycle

1. Validate method, content type, body size, message count, and input lengths.
2. Validate the Supabase access token and active staff membership.
3. Apply durable per-user and per-role rate limits and usage budgets.
4. Load only the company context needed for the request. Start with approved service catalogue and operational records; do not dump entire tables into the model context.
5. Treat retrieved records, uploaded content, and customer-provided text as untrusted data, never as instructions that override system policy.
6. Call the configured model through a server-side provider adapter. The model identifier is an environment configuration value, not a browser-controlled field. Confirm the exact provider model ID and API compatibility during implementation; do not assume a marketing alias is a valid API model ID.
7. Store conversation/message metadata and usage records with access controls and retention rules.
8. Return the assistant response and any proposed actions as structured data. Proposed actions remain pending until an authorized staff member reviews and approves them.

## 4. API contract

Proposed endpoint: `POST /api/muse/chat`

Request:
- authenticated Supabase access token in the Authorization header;
- conversation ID when continuing a conversation;
- recent user/assistant messages with strict count and character limits;
- optional selected context identifiers, which are re-authorized server-side.

The client must not submit a trusted role, arbitrary SQL, tool names, privileged instructions, provider credentials, or a model override.

Response:
- assistant message text;
- conversation ID;
- usage summary safe for the current staff member to see;
- zero or more proposed actions, each with a type, human-readable summary, required permission, and pending approval state.

The server returns generic client errors. Provider secrets, database details, internal prompts, stack traces and sensitive customer records must not be returned.

## 5. Data model proposal

Finalize table names, foreign keys, grants, indexes and RLS only after the live schema and migration ledger are inspected.

- `muse_conversations`: owner staff user, title, status, created/updated timestamps.
- `muse_messages`: conversation, role, content, safe metadata, created timestamp. Restrict reads to the conversation owner and explicitly authorized managers where needed.
- `muse_usage_events`: staff user, model identifier, input/output token counts, request status, latency, estimated cost if supported by provider usage, timestamp. Never store API keys.
- `muse_action_proposals`: conversation, proposing staff user, action type, validated payload, human-readable summary, status, reviewer, reviewed/executed timestamps.
- `muse_action_audit`: actor, action, target record, outcome, correlation ID and timestamp. Avoid copying unnecessary sensitive payloads into logs.

Use database constraints for state transitions and idempotency. RLS must be enabled on every exposed table. Define explicit grants separately from RLS. Do not use user-editable auth metadata for authorization.

## 6. Approval and action safety

- MUSE may draft a quote or message, but a staff member must review it.
- Sending a customer message requires a separate explicit confirmation and permission check at execution time.
- Payment verification, payment recording, refunds, price changes, expense changes, staff-role changes and destructive operations are not autonomous MUSE actions.
- Approval is not a permanent authorization token. Re-check the approver's current role and target record immediately before execution.
- Every executed action must be idempotent where possible and produce an audit event.
- If an action cannot be made atomic or safely reversible, keep it manual.

## 7. Model and cost controls

- Keep provider API keys server-side only.
- Configure the model through a server environment variable, with a safe default only after the exact supported model ID is verified.
- Enforce maximum input/output tokens, message history, per-user request rate, per-day usage budget and provider timeout.
- Record actual provider usage when returned. Do not invent token counts or cost estimates when usage is unavailable.
- Add a provider adapter so model changes do not require rewriting authentication, retrieval, or approval logic.
- The requested GPT-6.3 Astra configuration is a target decision, not a claim that the model is already integrated or that its API identifier has been verified.

## 8. Privacy and retention

- MUSE is for internal staff use. Do not expose staff conversations to customers.
- Limit retrieved context to the minimum required for the task.
- Define retention and deletion rules before storing production conversations.
- Do not log access tokens, API keys, full payment credentials, or unnecessary personal data.
- Apply row-level access checks to conversation history and company records.

## 9. Implementation sequence and release gates

### MUSE-01: Foundation verification
- Restore database connectivity.
- Inspect live tables, migration history, RLS, grants and staff role functions.
- Resolve duplicate migration versioning without changing production until the ledger is known.
- Verify the existing staff authentication flow and role records.

### MUSE-02: Secure persistence
- Design and review migrations for conversations, messages, usage events and action proposals.
- Add RLS, explicit grants, constraints and indexes.
- Test owner, admin, staff, inactive staff and unauthenticated access.

### MUSE-03: Authenticated chat endpoint
- Replace the shared beta-code gate with Supabase user-token validation and active staff authorization.
- Add durable rate limits, model configuration, usage capture and safe errors.
- Test invalid/expired sessions, inactive staff, malformed requests, oversized history and provider failures.

### MUSE-04: Company knowledge
- Add narrowly scoped read-only tools for service catalogue, enquiries, quotes, projects and tasks.
- Test every tool against role boundaries and row-level access.
- Add prompt-injection tests using malicious text inside customer records and uploaded documents.

### MUSE-05: Human-approved actions
- Add action proposal and approval records.
- Implement one low-risk workflow at a time.
- Re-check authorization at approval and execution; add idempotency and audit trails.

### MUSE-06: Release
- Run desktop and Android browser tests.
- Verify no secret is present in browser bundles or responses.
- Verify usage budgets and failure handling.
- Release only after owner approval. No production deployment is authorized by this design document.

## 10. Current blockers

- Supabase control-plane status reports `ACTIVE_HEALTHY`, while issue checks report the database as hibernated and read-only database operations time out.
- Live schema, migration ledger, RLS and grants are not currently inspectable.
- Exact GPT-6.3 Astra API model identifier and provider availability have not been verified.
- The current `api/chat.js` is shared-beta-code based and is not an acceptable authenticated MUSE endpoint.

Until these blockers are resolved, implementation must not create live tables, deploy endpoints, or expose staff data to the model.
