import assert from 'node:assert/strict';
import { readdir, stat, readFile } from 'node:fs/promises';

const manifest = JSON.parse(await readFile('supabase/migration-journal-manifest.json', 'utf8'));
assert.equal(manifest.schema_version, 1);
assert.equal(manifest.migrations.length, 63, 'journal manifest must contain 63 migrations');

const expected = manifest.migrations.map((migration) => migration.filename);
const expectedVersions = manifest.migrations.map((migration) => migration.version);
assert.equal(new Set(expectedVersions).size, expectedVersions.length, 'manifest versions must be unique');
assert.equal(new Set(expected).size, expected.length, 'manifest filenames must be unique');

const activeEntries = await readdir('supabase/migrations', { withFileTypes: true });
const activeFiles = activeEntries.filter((entry) => entry.isFile() && entry.name.endsWith('.sql')).map((entry) => entry.name).sort();
assert.deepEqual(activeFiles, [...expected].sort(), 'active migration directory must exactly match the Supabase journal manifest');

for (const migration of manifest.migrations) {
  assert.equal(migration.version.length, 14, `invalid migration version: ${migration.version}`);
  assert.ok([...migration.version].every((character) => character >= '0' && character <= '9'), `non-numeric migration version: ${migration.version}`);
  assert.equal(migration.filename.slice(14, 15), '_', `missing version separator: ${migration.filename}`);
  assert.ok(migration.filename.endsWith('.sql'), `invalid SQL extension: ${migration.filename}`);
  assert.equal(migration.filename.slice(0, 14), migration.version, `filename version mismatch: ${migration.filename}`);
  const fileStat = await stat(`supabase/migrations/${migration.filename}`);
  assert.ok(fileStat.size > 0, `empty migration: ${migration.filename}`);
}

const archiveEntries = await readdir('supabase/migrations-archive/pre-canonicalization', { withFileTypes: true });
const archivedFiles = archiveEntries.filter((entry) => entry.isFile() && entry.name.endsWith('.sql'));
assert.equal(archivedFiles.length, 63, 'all 63 pre-canonicalization files must remain archived');

console.log('Migration snapshot valid: 63 active journal-aligned files; 63 archived originals; no duplicate versions.');
