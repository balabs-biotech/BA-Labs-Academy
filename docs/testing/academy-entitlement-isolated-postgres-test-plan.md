# Academy — isolated PostgreSQL entitlement test plan

Status: specification plus initial isolated SQL validation. No live database writes have been performed.

## Validation completed (2026-12-17)

- Commit tested: `d2e29d065b0b9e4e28d434cb9b292fdc24b1a66c`.
- GitHub Actions run `50183056804` completed successfully.
- The disposable Supabase stack started, and all 63 canonical migrations were replayed successfully.
- The 32-assertion pgTAP schema contract passed.
- The four draft SQL files were applied successfully, in dependency order: learner admission, entitlement/content protection, pathway lifecycle, private Storage.
- The local stack was stopped with `supabase stop --no-backup`.
- This validates migration replay, schema contract, and SQL application compatibility only. It does not yet validate role-specific RLS outcomes or the 25 behavioral scenarios.

## Why this must run in isolation

The 63-entry migration journal and the 63-file canonical repository snapshot have been reconciled. The disposable CI rebuild now confirms that all 63 migrations replay successfully. Do not use the live Academy project as a test target, and do not run `supabase db push`, `migration repair`, or `apply_migration` to make a test pass.

The entitlement and pathway lifecycle SQL files under `docs/migrations/drafts/` remain inactive drafts. The test database must be disposable and created from the reconciled schema snapshot before applying these drafts. The four drafts have now passed one isolated application run.

## Required fixture identities

Create two confirmed Auth users, learner A and learner B, plus one active editorial Owner/Admin only if the test needs to exercise editorial workflows. Use synthetic emails and generated UUIDs. Never copy production user IDs or learner data.

Create the following published resources with distinct stable business identifiers:

- One PUBLIC content item and one PUBLIC path.
- One RESTRICTED content item and one RESTRICTED path, each with a distinct path code.
- One RESTRICTED assessment attached to the restricted path.
- One required path item referencing the restricted content, plus a second item whose prerequisite is the first.
- One active entitlement for learner A scoped only to the restricted path code.
- One suspended entitlement and one revoked entitlement for separate synthetic users or separate isolated test cases.
- An unrelated RESTRICTED path/content/assessment outside all granted scopes.

The fixture builder must use actual required columns and constraints from the reconciled schema, not assumptions copied from this document.

## Test matrix

### Anonymous and unentitled access

1. Anonymous cannot SELECT restricted path, content, assessment, questions, options, answer keys, or private assets.
2. Anonymous can SELECT only rows explicitly published PUBLIC under the safe public catalogue contract.
3. Authenticated learner without entitlement cannot SELECT restricted path, content, assessment, or associated protected assets.
4. Authenticated learner without entitlement cannot enroll in a restricted path, record progress, start a restricted assessment, or issue a certificate.

### Active entitlement

5. Learner A with an exact active path entitlement can read the restricted path and its associated restricted content through the path mapping.
6. Learner A can enroll through the existing `enrollInPath` upsert path; verify both initial INSERT and repeat/upsert behavior.
7. Learner A can record progress only for a path item in an active enrollment and only when both path and content access are valid.
8. An item with an incomplete prerequisite cannot be marked complete.
9. Completing the prerequisite allows the next item to be recorded.
10. Learner A can start and submit the restricted assessment attached to the entitled path.
11. Learner A can issue a certificate only after all required items and assessments are complete and all required resources remain currently accessible.
12. Certificate issuance writes exactly one `CERTIFICATE_ISSUED` editorial event and preserves the result snapshot.

### Scope and entitlement state

13. Learner A cannot read or act on an unrelated restricted path, content, assessment, or asset.
14. Suspended entitlement does not authorize new reads, enrollment, progress, assessment activity, or certificate issuance.
15. Revoked entitlement does not authorize new reads, enrollment, progress, assessment activity, or certificate issuance.
16. Removing access to a required content item or assessment after completion blocks certificate issuance.
17. A revoked certificate for the same path version is not silently reactivated by a retry.
18. Decide and test separately whether an already-issued certificate remains verifiable after later entitlement revocation; historical certificate records must not be silently rewritten.

### Learner isolation

19. Learner A cannot SELECT, INSERT, UPDATE, or DELETE learner B's progress, enrollment, assessment attempts, responses, evidence, or certificates.
20. Learner B cannot use learner A's path enrollment or progress to satisfy prerequisites or certificate completion.
21. `academy_learner_competency_mastery` remains a security-invoker view and exposes only the caller's permitted evidence-derived rows.

### Privilege and RPC boundaries

22. Anonymous and authenticated roles cannot read answer keys directly.
23. Only authenticated callers can execute learner progress and certificate RPCs; unauthenticated calls fail closed.
24. Direct browser-role DML on editorial programme structure remains denied unless an explicit, tested editor RPC is the approved write path.
25. All SECURITY DEFINER functions have an empty or otherwise explicitly hardened search_path and validate `auth.uid()` internally.

## Acceptance criteria

- Run against a clean disposable PostgreSQL/Supabase instance built from the reconciled schema.
- Apply draft SQL only in that disposable instance and in documented dependency order.
- Run under actual `anon` and `authenticated` roles with JWT claim settings; do not simulate RLS by running every assertion as the database owner.
- Positive and negative assertions must both pass.
- Capture the schema commit, migration snapshot hash, test command, and full test output.
- Tear down the disposable database after the run.
- No production project ID, secret, real email, or learner data appears in fixtures or logs.

## Additional invariant discovered during fixture review

The canonical `content_items` table initially constrains every PUBLISHED row to visibility PUBLIC. That conflicts with the entitlement draft, whose access resolver requires published DISCOVERABLE/RESTRICTED content. The entitlement draft now replaces the legacy publication check with a named constraint that permits PUBLIC, DISCOVERABLE, and RESTRICTED published content while still requiring `editorial_status = 'PUBLISHED'` and a non-null `published_at`.

A focused pgTAP regression file, `supabase/tests/database/academy-entitlement-publication-contract.test.sql`, checks both allowed non-public visibility states and rejects a PUBLISHED row whose editorial status is not PUBLISHED. The CI workflow now runs this test after applying the drafts to the disposable database. This is a publication-constraint regression test, not a substitute for behavioral RLS scenarios 1–25.

## Initial role-based RLS smoke test verified (2026-12-18)

The repository now contains `supabase/tests/database/academy-entitlement-rls-contract.test.sql`. It creates two synthetic confirmed Auth users, one restricted content item, one restricted learning path, and one exact-scope active entitlement for learner A. It switches into actual PostgreSQL `anon` and `authenticated` roles and sets the Supabase JWT claim settings.

The original smoke-test version defined 10 pgTAP assertions:
- anonymous cannot read restricted content or path;
- entitled learner A can read the exact scoped content and path;
- authenticated learner B without an entitlement cannot read either;
- suspending learner A's entitlement removes both reads;
- revoking learner A's entitlement also removes both reads.

The CI workflow was extended to execute this test after the four draft SQL files and the publication-visibility regression test. GitHub Actions run `50185697602` completed successfully on PR head `23d5c01322013737141e566d4087df2928baf1d7`. The disposable database replayed all 63 canonical migrations, applied the four draft SQL files, passed the 3-assertion publication test, and passed all 10 role-based RLS assertions. The engine workflow `50185697641` also passed its full suite and browser/WebGL checks. These 10 assertions are **verified**; this does not validate the remaining behavioral scenarios.

## Enrollment RLS extension verified (2026-12-18)

On PR head `40328051f7bff7ddfd7d9c944f3be028f0623098`, GitHub Actions run `50187348581` completed successfully. The disposable Supabase database replayed all 63 canonical migrations, passed the PostgreSQL integration contract, applied all four draft SQL files, passed the publication-visibility regression (3/3), and passed the expanded role-based RLS smoke test (14/14). The four added enrollment assertions verified that entitled learner A can enroll in the exact restricted path, unentitled learner B cannot enroll, B cannot read A's enrollment, and B cannot forge an enrollment for A. The local stack was stopped after testing. The shared engine workflow `50187348448` also passed tests, benchmark, bundle, real WebGL and Atlas desktop/mobile checks.

This verifies only the current 14-assertion smoke-test surface. It does not validate the remaining behavioral scenarios 1–25, progress RPC, prerequisites, assessment attempts, certificate evidence, or private Storage delivery.

## Latest isolated RLS validation (2026-12-18)

On PR head `f96893dba5df063efb52be2ececa09d072a55f2f`, GitHub Actions run `50359621714` completed successfully:

- Content-contract job: passed, including repository tests and pedagogical module validation.
- Disposable Supabase job: started successfully; all 63 canonical migrations replayed; PostgreSQL integration contract passed; all four draft SQL files applied; publication-visibility regression passed; RLS smoke test passed; disposable stack stopped successfully.
- RLS smoke test now contains **15 assertions**. The added assertion proves that an authenticated learner receives SQLSTATE `42501` when attempting to set their own enrollment to `COMPLETED` or alter `completed_at` directly.
- Shared 2D engine workflow `50359621575` also passed on the same PR head.

This confirms the learner cannot directly alter server-managed enrollment lifecycle state under the authenticated database role. Certificate issuance remains the only validated server-side transition in the current draft. These results apply to this exact commit and the disposable CI database only; no production migration or deployment occurred.

## Remaining behavioral scope

- The 15-assertion RLS smoke test does not validate all behavioral scenarios 1–25.
- Progress RPC behavior, prerequisite enforcement, assessment attempts, certificate issuance and its evidence requirements still need dedicated role-based PostgreSQL tests.
- Private Storage object delivery, signed-URL expiry and revocation still need separate behavioral tests.
- Learner isolation across progress, assessment attempts, responses, evidence and certificates needs expanded fixtures and assertions.
- The pedagogical evidence decision below remains open: learner-declared completion must not be represented as demonstrated competency.


## Progress and prerequisite RLS coverage — validation pending (2026-12-18)

The RLS contract test was expanded from 15 to 24 assertions on PR head `f48f2b359112a1da9b22424da95b6151d26dbf8d`. The new cases exercise the authenticated progress RPC, prerequisite ordering, persisted `IN_PROGRESS`/`COMPLETED` states, 100% progress persistence, denial for an unentitled learner, and denial after entitlement suspension. Existing checks for anonymous access, exact entitlement scope, enrollment ownership, direct lifecycle-update denial, and revocation remain in the same transaction-scoped test.

The first isolated run, GitHub Actions `50360612025`, rebuilt the database from all 63 canonical migrations, passed the PostgreSQL integration contract, applied all four draft SQL files, and passed the 3-assertion publication visibility regression. The RLS test then stopped at SQL parsing because seven pgTAP SQL arguments used a single-dollar delimiter instead of the required paired `$$` delimiter. This was a test-file syntax defect; the 24 behavioral assertions were not executed in that run. The disposable Supabase stack was stopped successfully.

The delimiter defect was corrected in commit `5718b014d6884b6f4d93d87b4c80f3683b3c9bf2`. A direct read-back confirmed the corrected paired delimiters in all affected SQL arguments. **The 24-assertion PostgreSQL test remains pending execution on this corrected commit**; no passing result is claimed. The shared engine workflow `50360611733` passed its complete suite, benchmark, bundle, real WebGL smoke test, and Atlas desktop/mobile checks on the preceding test commit.

The test still verifies learner-declared item completion, not demonstrated competency. Certificate issuance must not be described as proof of mastery unless the required assessment/evidence model is explicitly enforced and separately tested. No production database was changed, no production migration was applied, and no deployment or merge occurred.

## Progress and prerequisite RLS coverage — verified (2026-12-18)

The corrected 24-assertion RLS contract has now passed on the current PR validation merge commit `23493d4ce123fd4dafb38cd3c8ed336eb9ba0cc7`, which includes PR head `bc5bfdaf8af4881d0d89d038ec76e172f9719afc). GitHub Actions run `50392458253` completed with both jobs successful:

- `content-contract`: repository tests, migration snapshot validation, all pedagogical modules, canonical modules, fixture registry and canonical module registry passed.
- `Rebuild Supabase locally and run pgTAP`: all 63 canonical migrations replayed; PostgreSQL integration contract passed; all four draft SQL files applied to the disposable database; publication visibility test passed (3/3); expanded RLS test passed (**24/24**); disposable Supabase stack stopped successfully.

The RLS assertions now verify exact-scope entitlement reads, anonymous and unentitled denials, enrollment ownership and direct lifecycle-update denial, authenticated progress RPC behavior, prerequisite ordering, persisted `IN_PROGRESS` and `COMPLETED` states, 100% completion persistence, and denial for unentitled or suspended learners. This is the first verified run of the expanded 24-assertion suite; it does not imply that the remaining certificate, assessment, learner-isolation or private Storage scenarios are covered.

The shared engine workflow `50392458265` also completed successfully: complete test suite, geometry benchmark, source/bundle checks, Chromium/WebGL smoke test, production Academy browser verification, and shared Atlas desktop/mobile checks all passed.

The test plan and PR description should continue to distinguish learner-declared progress from demonstrated competency. Certificate evidence requirements, assessment lifecycle, private Storage delivery, signed-URL expiry/revocation, and cross-learner isolation remain open test areas. All four SQL files remain inactive drafts under `docs/migrations/drafts/`; no production migration, production database change, merge, or deployment occurred.


## Assessment-version certification regression — defect reproduced and draft corrected (2026-12-18)

The RLS contract was extended to 25 assertions on commit `f24bc5c132d4ccfe28328d874faefbd4ee7a8d64`. The new fixture creates a required published assessment at version `2.0` and a synthetic learner attempt marked SUBMITTED/PASSED at version `1.0` with score 100. The certificate RPC was expected to reject that stale result.

GitHub Actions run `50393336061` completed the isolated rebuild successfully: all 63 canonical migrations replayed, PostgreSQL integration passed, all four drafts applied, publication visibility passed 3/3, and the disposable stack was stopped. The RLS suite executed all 25 assertions but failed exactly at assertion 14: the stale version-1.0 attempt was accepted for the version-2.0 requirement (no exception was raised; expected SQLSTATE `23514`). This reproduces a real certificate-validation defect in the pathway lifecycle draft.

The draft function `academy_issue_path_certificate` was corrected on commit `d78148d2251a5044eee7bd925d290fd472c3c330`: a passing attempt now counts only when `assessment_version` equals the currently published assessment's `version_label`. The certificate result snapshot's `best_score` query uses the same version filter, preventing stale attempts from appearing as evidence. This correction is still a draft under `docs/migrations/drafts/`; it has not been applied to production.

Validation of the corrected draft is pending in GitHub Actions runs `50400732552` (Academy/PostgreSQL) and `50400732599` (shared engine). Do not mark the 25-assertion test as passing until the disposable PostgreSQL run completes successfully. The stale-attempt regression must fail closed, and a matching current-version passing attempt should also be covered before considering the certificate path complete.
