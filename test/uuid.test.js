import test from 'node:test';
import assert from 'node:assert/strict';
import { filterTransactions } from '../js/transaction.js';

test('filters transactions by UUID customer IDs without numeric coercion', () => {
  const matchingCustomerId = '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f';
  const transactions = [
    { id: '3de30d7a-f710-4362-8e91-547f6d1dd1d2', customerId: matchingCustomerId, description: 'Matching' },
    { id: '4e4f775c-cc3a-4a18-9b11-f5a0f267389a', customerId: 'ec6a19cb-f57a-49cc-9ddc-b984eb40610b', description: 'Other' },
  ];

  assert.deepEqual(filterTransactions(transactions, '', matchingCustomerId), [transactions[0]]);
});
