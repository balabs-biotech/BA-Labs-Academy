import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(new URL("../docs/migrations/drafts/academy-content-asset-lineage-hardening-v1.sql", import.meta.url), "utf8");

test("asset lineage correction remains draft-only and transactional", () => {
  assert.match(sql, /DRAFT ONLY/);
  assert.match(sql, /begin;[\s\S]*commit;/i);
  assert.doesNotMatch(sql, /supabase\/migrations\//);
});

test("asset payload rejects SQL NULL and non-array JSON values", () => {
  assert.match(sql, /p_assets is null/i);
  assert.match(sql, /jsonb_typeof\(p_assets\) is distinct from 'array'/i);
});

test("asset version allocation is serialized and links the prior version", () => {
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /select a\.id into v_previous[\s\S]*order by a\.asset_version desc[\s\S]*limit 1/i);
  assert.match(sql, /asset_version,previous_version_id,sort_order,created_by/);
  assert.match(sql, /v_version,v_previous/);
});

test("asset function preserves role guard, private bucket check, and authenticated-only execution", () => {
  assert.match(sql, /academy_assert_role\(array\['OWNER','ADMIN','EDITOR'\]\)/);
  assert.match(sql, /storage\.buckets b where b\.id=v_bucket and b\.public=false/);
  assert.match(sql, /revoke all on function public\.academy_save_content_assets\(uuid,jsonb\) from public,anon/i);
  assert.match(sql, /grant execute on function public\.academy_save_content_assets\(uuid,jsonb\) to authenticated/i);
});

test("asset audit event uses the verified live event-table columns", () => {
  assert.match(sql, /academy_editorial_events\(actor_user_id,entity_type,entity_id,action,new_data,note\)/i);
  assert.doesNotMatch(sql, /actor_user_id,event_type,entity_type,entity_id,note,metadata/i);
});
