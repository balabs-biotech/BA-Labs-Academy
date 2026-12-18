# Academy entitlement protection — residual table and privilege audit

**Status:** draft review note only. No live database changes.  
**Target branch:** `docs/learner-admission-access-contract-v1`  
**Scope:** reconcile the entitlement proposal with the current live Academy schema before writing pgTAP fixtures.

## Read-only findings

The current live schema contains learner-owned state tables not covered by the proposed content-entitlement policy replacement:

- `academy_member_progress`
- `academy_path_enrollments`
- `academy_path_item_progress`
- `academy_competency_evidence`

These tables have existing learner-scoped policies. The entitlement migration must not replace those policies with content visibility rules. Add regression tests proving that learner A cannot read or mutate learner B's rows, while each learner retains access to their own permitted history.

### Competency mastery view — corrected classification

`academy_learner_competency_mastery` is a **security-invoker view**, not a base table. It aggregates `academy_competency_evidence` and `academy_competencies`. Its view ACL contains broad PostgreSQL privilege labels, but table-only operations such as TRUNCATE do not apply to a view. Do not report it as a TRUNCATE vulnerability.

The view's effective data access depends on caller privileges and the underlying table policies. Verify that anonymous callers cannot query underlying evidence and that authenticated callers only see their own evidence-derived mastery. The live evidence table has a SELECT policy requiring `user_id = auth.uid()`.

## Confirmed privilege issue: programme base tables

The following live objects are ordinary base tables with RLS enabled:

- `academy_programs`
- `academy_program_nodes`
- `academy_program_departments`
- `academy_program_domains`

Read-only ACL inspection shows `anon` and `authenticated` have broad table privileges, including INSERT, UPDATE, DELETE and TRUNCATE. The current RLS policy inventory shows SELECT policies for these tables but no corresponding client INSERT/UPDATE/DELETE policies.

RLS does not protect TRUNCATE. The TRUNCATE grant therefore bypasses row-level policy enforcement and is a genuine privilege defect.

The frontend uses `academy_save_program_draft` as a SECURITY DEFINER RPC for programme writes; the database migration history also revokes direct execution from anon and grants execution to authenticated. The proposed hardening draft revokes all direct client privileges on these four base tables, then restores SELECT only for anon/authenticated. It preserves service_role and owner privileges for the approved server/RPC path.

Draft remediation:
`docs/migrations/drafts/academy-programme-privilege-hardening-v1.sql`

This is not applied. Before activation, verify all programme writes use approved SECURITY DEFINER RPCs and no UI path relies on direct table DML.

## Required isolated-database regression tests

1. Anonymous SELECT sees only published programme rows permitted by RLS.
2. Authenticated learners can read only published programme rows, not editorial drafts.
3. Anonymous and authenticated roles cannot INSERT, UPDATE, DELETE or TRUNCATE the four programme base tables.
4. Authorized editorial RPCs can create/update programme structures; learners and anonymous callers cannot.
5. The competency mastery security-invoker view returns no evidence for anonymous callers and only the caller's own evidence-derived rows for authenticated callers.
6. Authenticated user A cannot read user B's competency evidence, progress, enrollments or path-item progress.
7. Authenticated user A can read and update only their own permitted progress records.
8. Entitlement revocation blocks protected content and asset metadata while preserving the learner's own historical progress, subject to the product's retention policy.

## Important interpretation

Do not confuse a table ACL with effective row visibility: for ordinary SELECT/DML, RLS policies also apply. However, TRUNCATE is not row-filtered by RLS and must be removed at the privilege layer. Views must be classified separately from base tables; a security-invoker view inherits the caller's underlying table permissions and policies.

This note and the SQL draft do not authorize migration execution, bucket creation, Edge Function deployment, Supabase secret changes, PR merge, or GitHub Pages deployment.


## Additional confirmed client TRUNCATE grants

A repository-wide read-only privilege scan of base tables in the `academy_%` namespace found the same broad TRUNCATE grant on these additional tables:

- `academy_assessment_attempts`
- `academy_assessment_options`
- `academy_assessment_questions`
- `academy_assessment_responses`
- `academy_assessments`
- `academy_certificates`
- `academy_path_assessments`

For these tables, anon/authenticated did not have direct INSERT/UPDATE/DELETE in the scan, but both roles did have TRUNCATE. This is still a privilege defect because TRUNCATE is not governed by RLS.

Companion draft:
`docs/migrations/drafts/academy-assessment-competency-privilege-hardening-v1.sql`

It removes direct client DML/TRUNCATE on assessment, attempt, response, certificate, competency-evidence, mastery-view and path-progress objects, while restoring only the SELECT grants needed by the current RLS policies. Certificate verification remains through the dedicated verification RPC, not anonymous table access.

## Preserved learner-write exceptions

The live schema intentionally grants authenticated INSERT/UPDATE on:

- `academy_member_progress`
- `academy_path_enrollments`

These are backed by owner-scoped RLS policies and are used for learner progress/enrollment. They are not included in the blanket revoke drafts. Their existing row ownership and published-resource checks need dedicated negative tests.

## Follow-up read-only verification — learner state and RPC boundaries

Verified directly against the live Academy database:

- `academy_learner_competency_mastery` is a view with `security_invoker=true`. The earlier classification is confirmed: anonymous SELECT on the view is not sufficient to read its rows because the invoker also needs underlying table privileges; `anon` has no SELECT grant on `academy_competency_evidence`. Authenticated SELECT on evidence is constrained by `user_id = auth.uid()`.
- `academy_path_item_progress` has authenticated SELECT only at the table ACL layer, with an owner-scoped SELECT policy. It has no direct client INSERT/UPDATE grants or policies. Writes are intentionally routed through `academy_record_path_item_progress(uuid, boolean)`, a SECURITY DEFINER RPC that checks `auth.uid()`, active enrollment, published path/content, and prerequisites before upserting the caller's row. Its EXECUTE grant is authenticated-only.
- `academy_member_progress` and `academy_path_enrollments` have authenticated INSERT/UPDATE grants and matching owner-scoped `USING` and `WITH CHECK` predicates. Their INSERT/UPDATE checks currently require PUBLIC published content/path. Preserve these policies until paid progress semantics are explicitly redesigned.
- `academy_competency_evidence` is SELECT-only for authenticated users under owner RLS; writes occur inside the authenticated-only `academy_submit_assessment` SECURITY DEFINER RPC. `academy_learner_competency_mastery` must remain a security-invoker view.

## Newly identified functional gap in paid pathway support

The entitlement draft permits an active entitlement to read published `DISCOVERABLE` or `RESTRICTED` pathways. However, the live write/completion RPCs still hard-code `visibility = 'PUBLIC'`:

- `academy_record_path_item_progress` refuses to record progress for a non-PUBLIC path or content item.
- `academy_issue_path_certificate` only finds a PUBLISHED/PUBLIC pathway and checks its public enrollment.

Therefore, a learner could pass the proposed entitlement SELECT checks for a paid pathway but still be unable to record progress or receive its completion certificate. This is a product-flow defect, not a reason to loosen RLS.

Required before enabling paid pathways:
1. Design and review replacement RPC definitions that authorize either PUBLIC access or the appropriate active entitlement for the path and each protected content item.
2. Preserve user ownership, active enrollment, prerequisite validation, attempt ownership, and certificate snapshot semantics.
3. Test that revoked/suspended entitlements cannot make new progress or issue a certificate, while historical progress remains readable by its owner.
4. Decide whether path enrollment itself is created by a dedicated entitlement-aware RPC; the current table INSERT policy permits only PUBLIC paths.

No live database objects or policies were changed by this inspection.

## Draft remediation added — pathway lifecycle

A separate follow-up SQL draft now exists:

`docs/migrations/drafts/academy-entitlement-path-lifecycle-v1.sql`

It is deliberately outside `supabase/migrations/` and has not been executed. It:
- Replaces only the learner INSERT/UPDATE policies on `academy_path_enrollments`, preserving the owner-scoped SELECT policy.
- Allows enrollment on a published PUBLIC path or a published path covered by the caller's active entitlement.
- Replaces `academy_record_path_item_progress` so it checks active enrollment, path entitlement, content entitlement, and prerequisites before recording progress.
- Replaces `academy_issue_path_certificate` so a published paid path requires current entitlement at issuance, while retaining required-step and assessment completion checks.
- Prevents the existing certificate retry path from silently clearing `revoked_at`; a revoked certificate for the same path version now requires administrative review.
- Keeps both learner write RPCs authenticated-only with an empty search path.

A static contract test was added at `tests/entitlement-path-lifecycle-draft.test.js` (five assertions). It is not a PostgreSQL/RLS integration test.

## Remaining verification before activation

- Validate the new lifecycle SQL against the exact live schema in an isolated database; especially verify return types, constraints, unique conflict behavior, and the replacement policies.
- Run positive/negative role tests for PUBLIC, entitled, out-of-scope, suspended, and revoked learners.
- Confirm the frontend calls `academy_record_path_item_progress` and `academy_issue_path_certificate` as expected.
- Decide separately whether an already-issued certificate remains valid after later entitlement revocation. The draft intentionally does not rewrite historical certificates.
- The static test has not yet been run in CI on the latest branch head. The last two green workflow runs were for the previous code commit; the latest documentation/SQL draft commits currently have no reported workflow run.

## Targeted ACL sweep across the full content graph

A second read-only ACL sweep covered the content, path, programme, assessment, competency and asset tables referenced by the entitlement draft.

- No anonymous/authenticated direct INSERT, UPDATE, DELETE or TRUNCATE grants were found on `content_items`, content department/domain links, content assets, learning paths/items, path prerequisites, programme-node relationship tables, competencies, or competency-link tables.
- The known exceptions remain the four programme structure base tables (direct DML and TRUNCATE) and seven assessment/attempt/response/certificate base tables (TRUNCATE). Their companion privilege-hardening drafts cover those grants.
- `academy_member_progress` and `academy_path_enrollments` retain authenticated INSERT/UPDATE by design, with owner and published-resource checks in their RLS policies. The path-enrollment policy replacement is now in the separate entitlement-aware lifecycle draft.
- `academy_learner_competency_mastery` is a security-invoker view. Its ACL displays broad privilege flags in the generic privilege inspection, but it is not a base table and the aggregate view is not directly writable; the companion draft narrows it to authenticated SELECT. Underlying evidence RLS and grants remain decisive.

This sweep found no additional direct client DML/TRUNCATE exceptions in the targeted content graph beyond those already documented.

## Lifecycle draft — schema and frontend contract verification

The pathway lifecycle draft was checked read-only against the live Academy schema:

- The two policy names it replaces match the current live policy names exactly.
- The RPC signatures and return types match the live functions: `academy_record_path_item_progress(uuid, boolean) returns academy_path_item_progress` and `academy_issue_path_certificate(uuid) returns text`.
- The progress upsert key matches the live primary key `(user_id, path_item_id)`; enrollment upsert key matches `(user_id, path_id)`.
- The certificate unique key is `(user_id, path_id, path_version)`; certificate event vocabulary accepts `entity_type='CERTIFICATE'` and `action='CERTIFICATE_ISSUED'`.
- The frontend already calls the same RPC names and argument names, and uses an upsert for `academy_path_enrollments`. No frontend API rename is required for this draft.

A further authorization gap was closed in the draft: certificate issuance now rechecks current access to every required content item and required assessment. Completed historical progress alone cannot bypass a later resource-level entitlement revocation.

A dedicated test specification was added at `docs/testing/academy-entitlement-isolated-postgres-test-plan.md`. It defines 25 positive/negative checks covering anonymous access, active/suspended/revoked entitlement states, path/content/assessment scope, prerequisite handling, certificates, and learner A/B isolation. It is a test plan, not executed PostgreSQL evidence.
