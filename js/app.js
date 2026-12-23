import { addCustomer, updateCustomer, deleteCustomer, searchCustomers, getCustomerBalance } from './customer.js';
import { addTransaction, updateTransaction, deleteTransaction, getTransactionSummary, filterTransactions } from './transaction.js';
import { buildReport, filterTransactionsByPeriod } from './report.js';
import { loadFromSupabase, saveToSupabase } from './storage.js';
import { downloadCsvReport, downloadTextReport, downloadPdfReport } from './export.js';

let customers = [];
let transactions = [];
let activeView = 'dashboard';
let customerPage = 1;
let transactionPage = 1;
let currentReportText = '';
let currentReportType = 'full';
let currentReportDate = '';
let saveQueue = Promise.resolve();
const customerPageSize = 10;
const transactionPageSize = 10;

const views = {
  dashboard: document.getElementById('dashboard'),
  customers: document.getElementById('customers'),
  transactions: document.getElementById('transactions'),
  reports: document.getElementById('reports'),
};

async function init() {
  try {
    const data = await loadFromSupabase();
    customers = data.customers;
    transactions = data.transactions;
    document.getElementById('statusBadge').textContent = 'Supabase';
  } catch (error) {
    document.getElementById('statusBadge').textContent = 'Supabase unavailable';
    showToast(error.message);
  }
  bindEvents();
  render();
  setThemeFromPreference();
}

function persistData() {
  saveQueue = saveQueue.then(async () => {
    document.getElementById('statusBadge').textContent = 'Saving…';
    try {
      await saveToSupabase(customers, transactions);
      document.getElementById('statusBadge').textContent = 'Saved to Supabase';
      return true;
    } catch (error) {
      document.getElementById('statusBadge').textContent = 'Save failed';
      console.warn(error);
      return false;
    }
  });
  return saveQueue;
}

function showSaveResult(saved, item) {
  if (saved) {
    showToast(`${item} saved`);
  } else {
    showToast(`${item}: Supabase update failed; check the server connection`);
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[character]);
}

function setThemeFromPreference() {
  if (localStorage.getItem('dealer-theme') === 'dark') {
    document.body.classList.add('dark');
    document.getElementById('themeToggle').textContent = '☀️ Light Mode';
  }
  if (!document.getElementById('transactionDate').value) {
    document.getElementById('transactionDate').value = new Date().toISOString().slice(0, 10);
  }
}

function bindEvents() {
  document.querySelectorAll('.nav-btn').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.view)));
  document.getElementById('customerForm').addEventListener('submit', handleCustomerSubmit);
  document.getElementById('transactionForm').addEventListener('submit', handleTransactionSubmit);
  document.getElementById('resetCustomerBtn').addEventListener('click', resetCustomerForm);
  document.getElementById('resetTransactionBtn').addEventListener('click', resetTransactionForm);
  document.getElementById('customerSearch').addEventListener('input', (event) => {
    customerPage = 1;
    renderCustomers(event.target.value);
  });
  document.getElementById('transactionSearch').addEventListener('input', (event) => {
    transactionPage = 1;
    renderTransactions(event.target.value);
  });
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
  document.getElementById('dailyReportDate').addEventListener('change', (event) => {
    currentReportDate = event.target.value;
  });
  document.querySelectorAll('[data-report]').forEach((button) => button.addEventListener('click', () => {
    if (button.dataset.exportPdf) {
      exportPdf(button.dataset.exportPdf);
    } else if (button.dataset.download) {
      exportReport(button.dataset.download, button.dataset.report);
    } else {
      generateReport(button.dataset.report);
    }
  }));
  document.querySelectorAll('[data-export]').forEach((button) => button.addEventListener('click', () => exportReport(button.dataset.export)));
}

function setView(view) {
  activeView = view;
  document.querySelectorAll('.nav-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === view));
  Object.entries(views).forEach(([name, el]) => el.classList.toggle('active', name === view));
  document.getElementById('pageTitle').textContent = view.charAt(0).toUpperCase() + view.slice(1);
  document.getElementById('pageSubtitle').textContent = view === 'dashboard' ? 'Overview of your business transactions' : `Manage ${view}`;
}

function toggleTheme() {
  document.body.classList.toggle('dark');
  localStorage.setItem('dealer-theme', document.body.classList.contains('dark') ? 'dark' : 'light');
  const toggle = document.getElementById('themeToggle');
  toggle.textContent = document.body.classList.contains('dark') ? '☀️ Light Mode' : '🌙 Dark Mode';
}

function render() {
  renderDashboard();
  renderCustomerFormOptions();
  renderCustomers();
  renderTransactions();
}

function renderDashboard() {
  const summary = getTransactionSummary(transactions);
  document.getElementById('totalCustomers').textContent = customers.length;
  document.getElementById('totalGiven').textContent = `₹${summary.totalGiven}`;
  document.getElementById('totalReceived').textContent = `₹${summary.totalReceived}`;
  document.getElementById('netBalance').textContent = `₹${summary.netBalance}`;

  const recent = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  const body = document.getElementById('recentTransactionsBody');
  body.innerHTML = recent.map((tx) => {
    const customer = customers.find((item) => item.id === tx.customerId);
    return `<tr><td>${escapeHtml(tx.date)}</td><td>${escapeHtml(customer?.name || 'Unknown')}</td><td><span class="type-pill ${tx.type === 'Give' ? 'give' : 'got'}">${escapeHtml(tx.type)}</span></td><td>₹${Number(tx.amount).toLocaleString('en-IN')}</td><td>${escapeHtml(tx.description)}</td></tr>`;
  }).join('');
}

function renderCustomerFormOptions() {
  const select = document.getElementById('transactionCustomerId');
  select.innerHTML = customers.map((customer) => `<option value="${customer.id}">${customer.name}</option>`).join('');
}

function renderCustomers(query = '') {
  const filtered = searchCustomers(customers, query);
  const totalPages = Math.max(1, Math.ceil(filtered.length / customerPageSize));
  customerPage = Math.min(customerPage, totalPages);
  const start = (customerPage - 1) * customerPageSize;
  const pageItems = filtered.slice(start, start + customerPageSize);
  const body = document.getElementById('customerTableBody');
  body.innerHTML = pageItems.map((customer) => {
    const balance = getCustomerBalance(customer, transactions);
    return `<tr><td>${escapeHtml(customer.name)}</td><td>${escapeHtml(customer.mobile)}</td><td>${escapeHtml(customer.address)}</td><td>₹${Number(balance).toLocaleString('en-IN')}</td><td><button class="action-btn edit-btn" data-action="edit-customer" data-id="${customer.id}">Edit</button><button class="action-btn delete-btn" data-action="delete-customer" data-id="${customer.id}">Delete</button></td></tr>`;
  }).join('');

  document.getElementById('customerPagination').innerHTML = [
    `<button data-page="prev">Prev</button>`,
    `<span>${customerPage}/${totalPages}</span>`,
    `<button data-page="next">Next</button>`,
  ].join('');

  document.querySelectorAll('#customerPagination button').forEach((button) => button.addEventListener('click', () => {
    if (button.dataset.page === 'prev' && customerPage > 1) customerPage -= 1;
    if (button.dataset.page === 'next' && customerPage < totalPages) customerPage += 1;
    renderCustomers(query);
  }));

  body.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => handleCustomerAction(button)));
}

function renderTransactions(query = '') {
  const filtered = filterTransactions(transactions, query, '');
  const totalPages = Math.max(1, Math.ceil(filtered.length / transactionPageSize));
  transactionPage = Math.min(transactionPage, totalPages);
  const start = (transactionPage - 1) * transactionPageSize;
  const pageItems = filtered.slice(start, start + transactionPageSize).sort((a, b) => new Date(b.date) - new Date(a.date));
  const body = document.getElementById('transactionTableBody');
  body.innerHTML = pageItems.map((tx) => {
    const customer = customers.find((item) => item.id === tx.customerId);
    return `<tr><td>${escapeHtml(tx.date)}</td><td>${escapeHtml(customer?.name || 'Unknown')}</td><td><span class="type-pill ${tx.type === 'Give' ? 'give' : 'got'}">${escapeHtml(tx.type)}</span></td><td>₹${Number(tx.amount).toLocaleString('en-IN')}</td><td>${escapeHtml(tx.description)}</td><td><button class="action-btn edit-btn" data-action="edit-transaction" data-id="${tx.id}">Edit</button><button class="action-btn delete-btn" data-action="delete-transaction" data-id="${tx.id}">Delete</button></td></tr>`;
  }).join('');

  document.getElementById('transactionPagination').innerHTML = [
    `<button data-page="prev">Prev</button>`,
    `<span>${transactionPage}/${totalPages}</span>`,
    `<button data-page="next">Next</button>`,
  ].join('');

  document.querySelectorAll('#transactionPagination button').forEach((button) => button.addEventListener('click', () => {
    if (button.dataset.page === 'prev' && transactionPage > 1) transactionPage -= 1;
    if (button.dataset.page === 'next' && transactionPage < totalPages) transactionPage += 1;
    renderTransactions(query);
  }));

  body.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => handleTransactionAction(button)));
}

async function handleCustomerSubmit(event) {
  event.preventDefault();
  const id = Number(document.getElementById('customerId').value);
  const payload = {
    name: document.getElementById('customerName').value.trim(),
    mobile: document.getElementById('customerMobile').value.trim(),
    address: document.getElementById('customerAddress').value.trim(),
    notes: document.getElementById('customerNotes').value.trim(),
  };

  if (!payload.name) {
    showToast('Customer name is required');
    return;
  }
  if (payload.mobile && !/^\d{10}$/.test(payload.mobile)) {
    showToast('Mobile number must be exactly 10 digits');
    return;
  }

  customers = id
    ? updateCustomer(customers, { id, ...payload })
    : addCustomer(customers, payload);
  const saved = await persistData();
  render();
  resetCustomerForm();
  showSaveResult(saved, 'Customer');
}

async function handleTransactionSubmit(event) {
  event.preventDefault();
  const id = Number(document.getElementById('transactionId').value);
  const payload = {
    customerId: Number(document.getElementById('transactionCustomerId').value),
    date: document.getElementById('transactionDate').value,
    type: document.getElementById('transactionType').value,
    amount: document.getElementById('transactionAmount').value,
    description: document.getElementById('transactionDescription').value.trim(),
  };

  if (!payload.customerId || !payload.date || !payload.amount) {
    showToast('Customer, date, and amount are required');
    return;
  }
  if (!Number.isFinite(Number(payload.amount)) || Number(payload.amount) <= 0) {
    showToast('Amount must be greater than zero');
    return;
  }

  transactions = id
    ? updateTransaction(transactions, { id, ...payload })
    : addTransaction(transactions, payload);
  const saved = await persistData();
  render();
  resetTransactionForm();
  showSaveResult(saved, 'Transaction');
}

async function handleCustomerAction(button) {
  const id = Number(button.dataset.id);
  if (button.dataset.action === 'delete-customer') {
    if (!window.confirm('Delete this customer and all of their transactions?')) return;
    customers = deleteCustomer(customers, id);
    transactions = transactions.filter((tx) => tx.customerId !== id);
    const saved = await persistData();
    render();
    showSaveResult(saved, 'Customer deleted');
    return;
  }

  const customer = customers.find((item) => item.id === id);
  if (customer) {
    document.getElementById('customerId').value = customer.id;
    document.getElementById('customerName').value = customer.name;
    document.getElementById('customerMobile').value = customer.mobile;
    document.getElementById('customerAddress').value = customer.address;
    document.getElementById('customerNotes').value = customer.notes;
    setView('customers');
  }
}

async function handleTransactionAction(button) {
  const id = Number(button.dataset.id);
  if (button.dataset.action === 'delete-transaction') {
    if (!window.confirm('Delete this transaction?')) return;
    transactions = deleteTransaction(transactions, id);
    const saved = await persistData();
    render();
    showSaveResult(saved, 'Transaction deleted');
    return;
  }

  const tx = transactions.find((item) => item.id === id);
  if (tx) {
    document.getElementById('transactionId').value = tx.id;
    document.getElementById('transactionCustomerId').value = tx.customerId;
    document.getElementById('transactionDate').value = tx.date;
    document.getElementById('transactionType').value = tx.type;
    document.getElementById('transactionAmount').value = tx.amount;
    document.getElementById('transactionDescription').value = tx.description;
    setView('transactions');
  }
}

function resetCustomerForm() {
  document.getElementById('customerForm').reset();
  document.getElementById('customerId').value = '';
}

function resetTransactionForm() {
  document.getElementById('transactionForm').reset();
  document.getElementById('transactionId').value = '';
  document.getElementById('transactionDate').value = new Date().toISOString().slice(0, 10);
}

async function refreshReportData() {
  await saveQueue;
  const data = await loadFromSupabase();
  customers = data.customers;
  transactions = data.transactions;
  document.getElementById('statusBadge').textContent = 'Supabase';
  render();
}

async function generateReport(type) {
  currentReportType = type;
  currentReportDate = type === 'daily' ? currentReportDate || document.getElementById('dailyReportDate').value : '';
  try {
    await refreshReportData();
    currentReportText = buildReport(transactions, customers, type, currentReportDate);
    document.getElementById('reportOutput').textContent = currentReportText;
    showToast(`${type} report generated`);
    return true;
  } catch (error) {
    document.getElementById('statusBadge').textContent = 'Supabase unavailable';
    showToast(`Could not retrieve report data: ${error.message}`);
    return false;
  }
}

async function exportReport(format, type = currentReportType || 'full') {
  const reportType = type || currentReportType || 'full';
  const selectedDate = reportType === 'daily' ? currentReportDate || document.getElementById('dailyReportDate').value : '';
  currentReportDate = selectedDate;
  if (!await generateReport(reportType)) return;

  const reportName = `${reportType}-report`;
  const reportTransactions = filterTransactionsByPeriod(transactions, reportType, new Date(), selectedDate);

  if (format === 'csv') {
    const rows = [
      ['Date', 'Customer', 'Type', 'Amount', 'Description'],
      ...reportTransactions.map((tx) => {
        const customer = customers.find((item) => item.id === tx.customerId);
        return [tx.date, customer?.name || 'Unknown', tx.type, tx.amount, tx.description];
      }),
    ];
    downloadCsvReport(rows, `${reportName}.csv`);
    showToast(`${reportType} Excel exported`);
    return;
  }

  downloadTextReport(currentReportText, `${reportName}.txt`);
  window.print();
  showToast(`${reportType} PDF exported`);
}

async function exportPdf(type) {
  const reportType = type || currentReportType || 'full';
  const selectedDate = reportType === 'daily' ? currentReportDate || document.getElementById('dailyReportDate').value : '';
  currentReportDate = selectedDate;
  if (!await generateReport(reportType)) return;

  try {
    const reportName = `${reportType}-report`;
    downloadPdfReport(transactions, customers, reportType, reportName, selectedDate);
    showToast(`${reportType} PDF exported successfully`);
  } catch (error) {
    console.error('PDF export error:', error);
    showToast('Error exporting PDF: ' + error.message);
  }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

init();
