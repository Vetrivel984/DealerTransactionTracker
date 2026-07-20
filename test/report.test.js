import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, filterTransactionsByPeriod } from '../js/report.js';

test('filters transactions by report period', () => {
  const referenceDate = new Date('2026-07-20T12:00:00');
  const transactions = [
    { id: 1, date: '2026-07-20', type: 'Give', amount: 100, description: 'Today' },
    { id: 2, date: '2026-07-19', type: 'Got', amount: 50, description: 'Yesterday' },
    { id: 3, date: '2026-07-10', type: 'Give', amount: 200, description: 'Earlier this month' },
    { id: 4, date: '2026-06-30', type: 'Give', amount: 300, description: 'Last month' },
  ];

  assert.deepEqual(filterTransactionsByPeriod(transactions, 'daily', referenceDate).map((tx) => tx.id), [1]);
  assert.deepEqual(filterTransactionsByPeriod(transactions, 'weekly', referenceDate).map((tx) => tx.id), [1, 2]);
  assert.deepEqual(filterTransactionsByPeriod(transactions, 'monthly', referenceDate).map((tx) => tx.id), [1, 2, 3]);
  assert.deepEqual(filterTransactionsByPeriod(transactions, 'full', referenceDate).map((tx) => tx.id), [1, 2, 3, 4]);
});

test('filters daily reports by an explicit selected date', () => {
  const referenceDate = new Date('2026-07-20T12:00:00');
  const transactions = [
    { id: 1, date: '2026-07-20', type: 'Give', amount: 100, description: 'Today' },
    { id: 2, date: '2026-07-19', type: 'Got', amount: 50, description: 'Yesterday' },
    { id: 3, date: '2026-07-20', type: 'Give', amount: 200, description: 'Also today' },
  ];

  const result = filterTransactionsByPeriod(transactions, 'daily', referenceDate, '2026-07-19');

  assert.deepEqual(result.map((tx) => tx.id), [2]);
  assert.match(buildReport(transactions, [], 'daily', '2026-07-19'), /Report: daily/);
});
