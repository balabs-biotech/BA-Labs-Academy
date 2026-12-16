# Academy entitlement protection — residual table and privilege audit

**Status:** draft review note only. No live database changes.  
**Target branch:** `docs/learner-admission-access-contract-v1`  
**Scope:** reconcile the entitlement proposal with the current live Academy schema before writing pgTAP fixtures.

## Read-only findings

The current live schema contains learner-owned state tables that are not in
`academy-entitlement-content-protection-v1.sql`:

- `academy_member_progress`
- `academy_path_enrollments`
- `academy_path_item_progress`
- `academy_competency_evidence`
- `academy_learner_competency_mastery`

The first four have existing RLS policies intended to scope records to the
authenticated learner or to editorial members. The proposed content-entitlement
migration does not replace those policies. They must be regression-tested,
not casually replaced by content visibility rules.

`academy_learner_competency_mastery` currently has RLS enabled and no policy
listed in `pg_policies`. Although the roles have SELECT table privilege,
RLS with no applicable policy is default-deny for ordinary client roles.
This is not evidence of an active read exposure. Add a negative test proving
that anon and authenticated users cannot read it unless a deliberate owner
policy is designed and approved.

## Direct DML grants requiring a least-privilege decision

The live privilege audit reports anon and authenticated INSERT/UPDATE/DELETE
table privileges on:

- `academy_program_departments`
- `academy_program_domains`
- `academy_program_nodes`
- `academy_programs`

RLS policies are also present, so table grants alone do not prove an exploitable
write path. However, editorial writes appear to be mediated by SECURITY DEFINER
RPCs. Before activation, verify whether browser clients need direct DML at all.
If not, revoke direct client DML and retain the approved RPC surface only.
Do not make this change until every frontend write path has been checked.

## Required isolated-database regression tests

1. Anonymous SELECT on `academy_learner_competency_mastery` returns no rows.
2. Authenticated user A cannot read learner mastery, evidence, progress,
   enrollments, or path-item progress belonging to user B.
3. Authenticated user A can read their own permitted progress/evidence rows.
4. No learner can directly INSERT/UPDATE/DELETE programme structure rows unless
   an explicitly approved direct-write use case is documented.
5. Editorial RPCs continue to create/update programme structures for authorized
   Owner/Admin/Editor roles and reject learners and anonymous callers.
6. Entitlement revocation blocks protected content and asset metadata while
   preserving access to the learner's own historical progress records, subject
   to the product's retention policy.

## Important interpretation

Do not confuse a SQL table privilege with effective row visibility: with RLS
enabled, the applicable policies also determine which rows are accessible.
Conversely, do not rely on RLS alone as the only least-privilege boundary when
direct DML grants are unnecessary.

This note does not authorize migration execution, policy changes, bucket
creation, Edge Function deployment, Supabase secret changes, PR merge, or
GitHub Pages deployment.
