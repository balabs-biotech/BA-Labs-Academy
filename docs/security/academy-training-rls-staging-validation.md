# Academy training RLS staging validation

This runbook is a **staging-only** verification plan for the training-data minimization migration and verified-email enrollment migration.

Do not run against production. The Academy Supabase project is currently paused, so these checks have not been executed against PostgreSQL.

## Preconditions

- Apply the branch migrations to an isolated staging Supabase project.
- Provision six test identities: anonymous, confirmed learner, unconfirmed learner, REVIEWER, EDITOR, and OWNER or ADMIN.
- Assign editorial roles through the approved membership-governance RPC, not direct client table writes.
- Seed one active offering, one open session, two enrollments belonging to different learners, one attendance record, one training document, one partner/agreement pair, one billing record, and one assessment with an answer key.
- Use only synthetic names, email addresses, invoices, and partner records.
- Capture the test user ID and JWT for each identity; never put tokens in this document or CI logs.

## Expected access matrix

| Resource / operation | anon | learner | REVIEWER | EDITOR | OWNER / ADMIN |
|---|---|---|---|---|---|
| Active offering and open session catalogue | Read public rows | Read public rows | Read | Read | Read |
| Partner and agreement records | Deny | Deny | Deny | Deny | Read |
| Enrollment rows directly | Deny | Own row only | Deny | Deny | Read |
| Attendance rows directly | Deny | Deny | Deny | Deny | Read |
| Training documents directly | Deny | Own enrollment's documents | Deny | Deny | Read |
| Billing records | Deny | Deny | Deny | Deny | Read |
| Attendance workspace RPC | Deny | Deny | Deny | Sanitized workspace | Full workspace |
| Assessment answer keys | Deny | Deny | Deny | Read | Read |
| Record attendance RPC | Deny | Deny | Deny | Allowed | Allowed |
| Enroll in an open session | Deny | Confirmed email only | Confirmed email only if signed in | Confirmed email only if signed in | Confirmed email only if signed in |

The public catalogue rows must remain limited to ACTIVE offerings and OPEN sessions attached to an ACTIVE offering. Public access must not expose partner, agreement, enrollment, attendance, document, billing, or answer-key records.

## Required assertions

### 1. RLS isolation

For each identity, query the resources in the matrix through the Supabase REST API using that identity's JWT. Verify:
- Unauthorized reads return no rows or a permission error, never another user's data.
- A learner sees only their own enrollment and associated training documents.
- REVIEWER cannot read assessment answer keys.
- EDITOR cannot directly read enrollment, attendance, document, partner, agreement, or billing tables.
- EDITOR attendance workspace JSON contains no `participant_email`, `contract_reference`, `invoice_reference`, `note`, billing, or document fields.
- OWNER/ADMIN access is limited to authenticated active memberships.

### 2. RPC authorization

Call `academy_get_training_attendance_workspace()` as anon, learner, REVIEWER, EDITOR, and OWNER/ADMIN:
- First four unauthorized identities must be rejected.
- EDITOR receives the minimized fields only.
- OWNER/ADMIN receives the manager workspace.

Call `academy_record_training_attendance(...)`:
- anon, learner, and REVIEWER must be rejected.
- EDITOR and OWNER/ADMIN may record attendance only for a valid enrollment and a date inside the session.
- Duplicate date writes must update the same attendance record, not create duplicates.

### 3. Verified-email enrollment

Call `academy_enroll_training_session(session_id, participant_name, participant_category)`:
- An unauthenticated request must fail.
- An authenticated account with `auth.users.email_confirmed_at IS NULL` must fail.
- A confirmed account must register using the email stored in `auth.users`; the browser cannot supply or override it.
- Duplicate active registration must fail.
- Closed sessions and registration windows must be enforced.
- Capacity must be serialized per session; overflow must enter WAITLISTED.

### 4. Regression and evidence

- Run `npm test`, `npm run build`, and the public bundle guard.
- Attach the migration output, per-role API results, and sanitized screenshots to the PR.
- Do not include real participant PII, access tokens, refresh tokens, or private URLs in evidence.
- Only mark this migration production-ready after every assertion passes on staging and the resulting schema/policies are reviewed.

## Current status

- Static regression tests: passing on the PR branch.
- Build and public bundle scan: passing on the PR branch.
- Desktop/mobile WebGL browser smoke test: passing on the PR branch.
- PostgreSQL migration and RLS role-matrix tests: pending; staging backend is unavailable while the Academy project is paused.
