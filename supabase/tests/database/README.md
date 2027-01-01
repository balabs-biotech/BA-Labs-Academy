# Academy database integration tests

These pgTAP tests run only against a disposable local Supabase stack.

## Local execution

```sh
supabase start
supabase db reset
supabase test db supabase/tests/database/academy-schema-contract.test.sql
supabase stop --no-backup
```

The schema contract verifies the canonical migration baseline. It does not apply any SQL from `docs/migrations/drafts/`, and it does not establish that learner entitlements, restricted-content RLS, or private asset delivery are correct.

Those draft migrations require a separate fixture-backed integration suite. That suite must use synthetic Auth users and exercise policies as `anon` and `authenticated`, not as the database owner. Keep draft SQL outside `supabase/migrations/` until review and explicit approval.
