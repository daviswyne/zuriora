// Runs the database security tests when a scratch database is available.
// Skipped (not failed) when TEST_DATABASE_URL or psql is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'db', 'run.sh');
const hasPsql = spawnSync('psql', ['--version']).status === 0;
const url = process.env.TEST_DATABASE_URL;

test(
  'database security policies (RLS, grants, join flow)',
  { skip: !url ? 'set TEST_DATABASE_URL to run' : !hasPsql ? 'psql not installed' : false },
  () => {
    const run = spawnSync('bash', [script], { encoding: 'utf8', env: process.env });
    const output = `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, output);
    const passes = (output.match(/PASS:/g) ?? []).length;
    assert.ok(passes >= 425, `expected at least 425 passing checks, saw ${passes}`);
    assert.match(output, /ALL DATABASE SECURITY CHECKS PASSED/);
    assert.match(output, /ALL PHASE 2 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 3 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 4 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 5 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 6 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 7 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 8 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 10 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 13 DATABASE CHECKS PASSED/);
    assert.match(output, /ALL PHASE 14 DATABASE CHECKS PASSED/);
  },
);
