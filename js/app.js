import { addCustomer, updateCustomer, deleteCustomer, searchCustomers, getCustomerBalance } from './customer.js';
import { addTransaction, updateTransaction, deleteTransaction, getTransactionSummary, filterTransactions } from './transaction.js';
import { buildReport, filterTransactionsByPeriod } from './report.js';
import { loadFromStorage, saveToStorage, saveGitCommit } from './storage.js';
import { downloadCsvReport, downloadTextReport, downloadPdfReport } from './export.js';

let customers = [];
let transactions = [];
let activeView = 'dashboard';
let customerPage = 1;
let transactionPage = 1;
let currentReportText = '';
let currentReportType = 'full';
let currentReportDate = '';
const customerPageSize = 10;
const transactionPageSize = 10;

const views = {
  dashboard: document.getElementById('dashboard'),
  customers: document.getElementById('customers'),
  transactions: document.getElementById('transactions'),
  reports: document.getElementById('reports'),
};

function init() {
  const data = loadFromStorage();
  customers = data.customers;
  transactions = data.transactions;
  bindEvents();
  render();
  seedDemoDataIfNeeded();
}

function seedDemoDataIfNeeded() {
  if (customers.length === 0 && transactions.length === 0) {
    customers = [
      { id: 1, name: 'Ravi Kumar', mobile: '9876543210', address: 'Chennai', notes: 'Preferred cash', createdDate: '2025-01-01' },
      { id: 2, name: 'Anita Sharma', mobile: '9988776655', address: 'Bengaluru', notes: 'Pays weekly', createdDate: '2025-01-03' },
    ];
    transactions = [
      { id: 11, customerId: 1, date: '2026-07-10', type: 'Give', amount: 1500, description: 'Stock advance', createdAt: '2026-07-10T10:00:00Z', updatedAt: '2026-07-10T10:00:00Z' },
      { id: 12, customerId: 1, date: '2026-07-12', type: 'Got', amount: 500, description: 'Partial payment', createdAt: '2026-07-12T10:00:00Z', updatedAt: '2026-07-12T10:00:00Z' },
      { id: 13, customerId: 2, date: '2026-07-13', type: 'Give', amount: 800, description: 'Delivery payment', createdAt: '2026-07-13T10:00:00Z', updatedAt: '2026-07-13T10:00:00Z' },
    ];
    saveToStorage(customers, transactions);
    render();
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
  document.getElementById('saveDataBtn').addEventListener('click', saveAll);
  document.getElementById('dailyReportDate').addEventListener('change', (event) => {
    currentReportDate = event.target.value;
  });
  document.querySelectorAll('[data-report]').forEach((button) => button.addEventListener('click', () => generateReport(button.dataset.report)));
  document.querySelectorAll('[data-download]').forEach((button) => button.addEventListener('click', () => exportReport(button.dataset.download, button.dataset.report)));
  document.querySelectorAll('[data-export-pdf]').forEach((button) => button.addEventListener('click', () => exportPdf(button.dataset.exportPdf)));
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
    return `<tr><td>${tx.date}</td><td>${customer?.name || 'Unknown'}</td><td>${tx.type}</td><td>₹${tx.amount}</td><td>${tx.description}</td></tr>`;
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
    return `<tr><td>${customer.name}</td><td>${customer.mobile}</td><td>${customer.address}</td><td>₹${balance}</td><td><button class="action-btn edit-btn" data-action="edit-customer" data-id="${customer.id}">Edit</button><button class="action-btn delete-btn" data-action="delete-customer" data-id="${customer.id}">Delete</button></td></tr>`;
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
    return `<tr><td>${tx.date}</td><td>${customer?.name || 'Unknown'}</td><td>${tx.type}</td><td>₹${tx.amount}</td><td>${tx.description}</td><td><button class="action-btn edit-btn" data-action="edit-transaction" data-id="${tx.id}">Edit</button><button class="action-btn delete-btn" data-action="delete-transaction" data-id="${tx.id}">Delete</button></td></tr>`;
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

function handleCustomerSubmit(event) {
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

  if (id) {
    customers = updateCustomer(customers, { id, ...payload });
  } else {
    customers = addCustomer(customers, payload);
  }
  saveToStorage(customers, transactions);
  render();
  resetCustomerForm();
  showToast('Customer saved');
}

function handleTransactionSubmit(event) {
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

  if (id) {
    transactions = updateTransaction(transactions, { id, ...payload });
  } else {
    transactions = addTransaction(transactions, payload);
  }
  saveToStorage(customers, transactions);
  render();
  resetTransactionForm();
  showToast('Transaction saved');
}

function handleCustomerAction(button) {
  const id = Number(button.dataset.id);
  if (button.dataset.action === 'delete-customer') {
    customers = deleteCustomer(customers, id);
    saveToStorage(customers, transactions);
    render();
    showToast('Customer deleted');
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

function handleTransactionAction(button) {
  const id = Number(button.dataset.id);
  if (button.dataset.action === 'delete-transaction') {
    transactions = deleteTransaction(transactions, id);
    saveToStorage(customers, transactions);
    render();
    showToast('Transaction deleted');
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
}

function generateReport(type) {
  currentReportType = type;
  currentReportDate = type === 'daily' ? currentReportDate || document.getElementById('dailyReportDate').value : '';
  currentReportText = buildReport(transactions, customers, type, currentReportDate);
  document.getElementById('reportOutput').textContent = currentReportText;
  showToast(`${type} report generated`);
}

function exportReport(format, type = currentReportType || 'full') {
  const reportType = type || currentReportType || 'full';
  const selectedDate = reportType === 'daily' ? currentReportDate || document.getElementById('dailyReportDate').value : '';
  if (!currentReportText || currentReportType !== reportType || (reportType === 'daily' && currentReportDate !== selectedDate)) {
    generateReport(reportType);
  }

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

function exportPdf(type) {
  const reportType = type || currentReportType || 'full';
  const selectedDate = reportType === 'daily' ? currentReportDate || document.getElementById('dailyReportDate').value : '';
  
  try {
    const reportName = `${reportType}-report`;
    downloadPdfReport(transactions, customers, reportType, reportName, selectedDate);
    showToast(`${reportType} PDF exported successfully`);
  } catch (error) {
    console.error('PDF export error:', error);
    showToast('Error exporting PDF: ' + error.message);
  }
}

async function saveAll() {
  saveToStorage(customers, transactions);
  try {
    const result = await saveGitCommit();
    showToast(result);
    document.getElementById('statusBadge').textContent = 'Committed';
  } catch (error) {
    showToast(error.message);
    document.getElementById('statusBadge').textContent = 'Commit failed';
  }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

init();
