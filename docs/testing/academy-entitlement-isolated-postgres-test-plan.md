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
\n## Current blockers

- Behavioral role-based RLS scenarios 1–25 have not yet been executed.
- Synthetic Auth users and restricted content/path/entitlement fixtures are now created and tested in the disposable database. Enrollment, progress, assessment and certificate fixtures still need to be expanded.
- Positive and negative assertions must run under actual `anon` and `authenticated` JWT claims; database-owner execution is not sufficient.
- Private Storage object delivery and signed-URL expiry/revocation need separate behavioral tests.
- This plan is not proof of RLS correctness; the successful SQL application is only the prerequisite for those tests.


## Progress completion is not proof of competency

A focused review of the canonical progress schema and the pathway-lifecycle draft identified a semantic limitation that must remain explicit:

- `academy_record_path_item_progress(p_path_item_id, p_completed)` accepts a learner-supplied boolean.
- When `p_completed = true`, the RPC records `progress_status = 'COMPLETED'` and `progress_percent = 100` after checking enrollment, publication/access and item prerequisites.
- The RPC does not itself verify an assessment result, submitted work, instructor review, practical observation or other independent evidence.
- The certificate function treats completed required path items as satisfying the learning-step gate. Required assessments are checked separately, but a pathway with no required assessments has no assessment gate to satisfy.

Therefore this mechanism currently records **learner-declared completion**, not demonstrated mastery. The progress percentage is a workflow indicator, not a competency score. A certificate issued under a pathway with no mandatory assessment could currently rely on learner-declared completion alone.

### Required decision before calling certificates evidence of mastery

1. Keep progress tracking and competency validation as separate concepts.
2. Define the evidence type required for each assessable learning outcome: automated assessment, submitted artifact, practical observation, or authorized reviewer validation.
3. Define which required path items need evidence and how that evidence maps to competency codes/levels.
4. Make certificate eligibility depend on verified evidence for the pathway's declared outcomes, not only on the learner-controlled completion flag.
5. Add negative pgTAP tests proving that self-declared completion alone cannot satisfy any outcome that requires independent evidence, and positive tests for each approved evidence route.
6. Preserve a separate participation/completion certificate only if BA Labs explicitly wants to issue one; label it accurately and do not represent it as proof of competence.

No schema or RPC behavior has been changed for this issue yet. It is recorded as a design/security blocker rather than silently redefining existing learner progress semantics.
