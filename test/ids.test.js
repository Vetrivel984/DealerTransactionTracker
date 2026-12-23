import test from 'node:test';
import assert from 'node:assert/strict';
import { createId } from '../js/ids.js';

test('creates a positive safe integer ID for Supabase bigint columns', () => {
  const id = createId();
  assert.ok(Number.isSafeInteger(id));
  assert.ok(id > 0);
});
