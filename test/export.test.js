import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadPdfReport, serializeCsvRows } from '../js/export.js';

test('neutralizes spreadsheet formulas in exported text fields', () => {
  assert.equal(
    serializeCsvRows([
      ['Name', 'Description', 'Amount'],
      ['=1+1', '\t@SUM(1,2)', -12.5],
      ['  +cmd', '\r-HYPERLINK("https://example.com")', 0],
    ]),
    '"Name","Description","Amount"\n"\'=1+1","\'\t@SUM(1,2)","-12.5"\n"\'  +cmd","\'\r-HYPERLINK(""https://example.com"")","0"',
  );
});

test('creates a PDF using the jsPDF browser namespace and selected report date', () => {
  let savedFilename;
  let tableOptions;
  const textCalls = [];
  class MockJsPdf {
    internal = {
      pageSize: { getWidth: () => 210, getHeight: () => 297 },
      getNumberOfPages: () => 1,
    };
    setFontSize() {}
    text(...args) {
      textCalls.push(args);
    }
    autoTable(options) {
      tableOptions = options;
      options.didDrawPage();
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
    assert.deepEqual(tableOptions.body, [['2026-07-19', 'Customer', 'Give', 'INR 25.00', '-']]);
    assert.equal(tableOptions.theme, 'striped');
    assert.equal(tableOptions.headStyles.fillColor[0], 30);
    assert.ok(textCalls.some(([text]) => text === 'Given (INR)'));
    assert.ok(textCalls.some(([text]) => text === 'Dealer Transaction Tracker  |  Page 1'));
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

test('creates a readable PDF when the table plugin is unavailable', () => {
  const textCalls = [];
  let savedFilename;
  class MockJsPdf {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } };
    setFontSize() {}
    text(text) {
      textCalls.push(Array.isArray(text) ? text.join(' ') : text);
    }
    splitTextToSize(text) {
      return [text];
    }
    save(filename) {
      savedFilename = filename;
    }
  }

  const originalWindow = globalThis.window;
  globalThis.window = { jspdf: { jsPDF: MockJsPdf } };
  try {
    downloadPdfReport([], [], 'full', 'full-report');
    assert.equal(savedFilename, 'full-report.pdf');
    assert.ok(textCalls.includes('Date  |  Customer  |  Type  |  Amount  |  Description'));
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
