import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadPdfReport } from '../js/export.js';

test('creates a PDF using the jsPDF browser namespace and selected report date', () => {
  let savedFilename;
  let tableOptions;
  class MockJsPdf {
    setFontSize() {}
    text() {}
    autoTable(options) {
      tableOptions = options;
    }
    save(filename) {
      savedFilename = filename;
    }
  }

  const originalWindow = globalThis.window;
  globalThis.window = { jspdf: { jsPDF: MockJsPdf } };

  try {
    downloadPdfReport([
      { date: '2026-07-19', customerId: 1, type: 'Give', amount: 25 },
      { date: '2026-07-20', customerId: 1, type: 'Got', amount: 10 },
    ], [{ id: 1, name: 'Customer' }], 'daily', 'daily-report', '2026-07-19');

    assert.equal(savedFilename, 'daily-report.pdf');
    assert.deepEqual(tableOptions.body, [['2026-07-19', 'Customer', 'Give', '₹25', '-']]);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test('reports when the jsPDF library is unavailable', () => {
  const originalWindow = globalThis.window;
  globalThis.window = {};

  try {
    assert.throws(
      () => downloadPdfReport([], [], 'full', 'full-report'),
      /PDF library is unavailable/,
    );
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
