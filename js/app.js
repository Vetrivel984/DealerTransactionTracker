import { addCustomer, updateCustomer, deleteCustomer, searchCustomers, getCustomerBalance } from './customer.js';
import { addTransaction, updateTransaction, deleteTransaction, getTransactionSummary, filterTransactions } from './transaction.js';
import { buildReport, filterTransactionsByPeriod } from './report.js';
import { loadFromSupabase, saveToSupabase } from './storage.js';
import { downloadCsvReport, downloadTextReport, downloadPdfReport } from './export.js';
import { getSession, signIn, signOut, signUp, validateSupabaseConfig } from './supabase.js';

let customers = [];
let transactions = [];
let activeView = 'dashboard';
let customerPage = 1;
let transactionPage = 1;
let currentReportText = '';
let currentReportType = 'full';
let currentReportDate = '';
let saveQueue = Promise.resolve();
let pendingSaves = 0;
let appEventsBound = false;
let authMode = 'sign-in';
const customerPageSize = 10;
const transactionPageSize = 10;

const views = {
  dashboard: document.getElementById('dashboard'),
  customers: document.getElementById('customers'),
  transactions: document.getElementById('transactions'),
  reports: document.getElementById('reports'),
};

async function init() {
  document.getElementById('authForm').addEventListener('submit', handleAuthSubmit);
  document.getElementById('authModeToggle').addEventListener('click', toggleAuthMode);
  document.getElementById('authRetry').addEventListener('click', retryDataLoad);
  let session;
  try {
    validateSupabaseConfig();
    session = await getSession();
  } catch (error) {
    showAuthPanel(error.message);
    return;
  }
  if (session) await startApp(session);
  else showAuthPanel();
}

async function startApp(session) {
  document.getElementById('authMessage').textContent = 'Loading your Supabase data…';
  try {
    const data = await loadFromSupabase();
    customers = data.customers;
    transactions = data.transactions;
    document.getElementById('accountEmail').textContent = session.user?.email || '';
    setStatus('connected', 'Connected');
    document.getElementById('authPanel').hidden = true;
    document.querySelector('.app-shell').hidden = false;
    if (!appEventsBound) {
      bindEvents();
      appEventsBound = true;
    }
    render();
    setThemeFromPreference();
  } catch (error) {
    showAuthPanel(`Could not load your Supabase data: ${error.message}`, true);
  }
}

function showAuthPanel(message = '', authenticated = false) {
  document.querySelector('.app-shell').hidden = true;
  document.getElementById('authPanel').hidden = false;
  document.getElementById('authForm').hidden = authenticated;
  document.getElementById('authModeToggle').hidden = authenticated;
  document.getElementById('authRetry').hidden = !authenticated;
  document.getElementById('authMessage').textContent = message;
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const submit = document.getElementById('authSubmit');
  submit.disabled = true;
  document.getElementById('authMessage').textContent = '';
  try {
    if (authMode === 'sign-up') {
      const result = await signUp(email, password);
      if (!result.session) {
        authMode = 'sign-in';
        updateAuthMode();
        document.getElementById('authMessage').textContent = 'Account created. Check your email to confirm it, then sign in.';
        return;
      }
      await startApp(result.session);
    } else {
      await startApp(await signIn(email, password));
    }
  } catch (error) {
    document.getElementById('authMessage').textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}

function toggleAuthMode() {
  authMode = authMode === 'sign-in' ? 'sign-up' : 'sign-in';
  updateAuthMode();
}

function updateAuthMode() {
  const signUpMode = authMode === 'sign-up';
  document.getElementById('authTitle').textContent = signUpMode ? 'Create your account' : 'Welcome back';
  document.getElementById('authDescription').textContent = signUpMode
    ? 'Create a secure account for your customer and transaction records.'
    : 'Sign in to securely access your customers and transactions.';
  document.getElementById('authPassword').autocomplete = signUpMode ? 'new-password' : 'current-password';
  document.getElementById('authSubmit').textContent = signUpMode ? 'Create Account' : 'Sign In';
  document.getElementById('authModeToggle').textContent = signUpMode ? 'Already have an account? Sign in' : 'New here? Create an account';
  document.getElementById('authMessage').textContent = '';
}

async function retryDataLoad() {
  try {
    const session = await getSession();
    if (!session) {
      showAuthPanel('Your session has expired. Please sign in again.');
      return;
    }
    await startApp(session);
  } catch (error) {
    showAuthPanel(error.message);
  }
}

async function handleSignOut() {
  try {
    await signOut();
  } catch (error) {
    console.warn('Supabase sign-out request failed:', error);
  }
  customers = [];
  transactions = [];
  showAuthPanel();
}

function persistData() {
  pendingSaves += 1;
  setDataControlsDisabled(true);
  saveQueue = saveQueue.then(async () => {
    setStatus('saving', 'Saving');
    try {
      await saveToSupabase(customers, transactions);
      setStatus('connected', 'All changes saved');
      return { saved: true };
    } catch (error) {
      setStatus('error', 'Save failed');
      console.warn(error);
      return { saved: false, error };
    } finally {
      pendingSaves -= 1;
      if (!pendingSaves) setDataControlsDisabled(false);
    }
  });
  return saveQueue;
}

function setDataControlsDisabled(disabled) {
  document.querySelectorAll('#customerForm button, #transactionForm button, .action-btn').forEach((button) => {
    button.disabled = disabled;
  });
}

function showSaveResult(result, item) {
  if (result.saved) {
    showToast(`${item} saved`);
  } else {
    showToast(`${item} was not saved: ${result.error.message}`);
  }
}

function setStatus(state, text) {
  const badge = document.getElementById('statusBadge');
  badge.dataset.state = state;
  document.getElementById('statusText').textContent = text;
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
    document.getElementById('themeToggle').textContent = '☼';
  }
  if (!document.getElementById('transactionDate').value) {
    document.getElementById('transactionDate').value = new Date().toISOString().slice(0, 10);
  }
}

function bindEvents() {
  document.querySelectorAll('.nav-btn').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.view)));
  document.querySelectorAll('[data-view-link]').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.viewLink)));
  document.getElementById('signOutBtn').addEventListener('click', handleSignOut);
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
  document.getElementById('pageSubtitle').textContent = {
    dashboard: 'A clear view of what’s given, received, and outstanding.',
    customers: 'Manage the people and businesses you work with.',
    transactions: 'Keep every payment and credit in your records.',
    reports: 'Review and export your business activity.',
  }[view];
}

function toggleTheme() {
  document.body.classList.toggle('dark');
  localStorage.setItem('dealer-theme', document.body.classList.contains('dark') ? 'dark' : 'light');
  const toggle = document.getElementById('themeToggle');
  toggle.textContent = document.body.classList.contains('dark') ? '☼' : '◐';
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
  document.getElementById('recentTransactionsEmpty').hidden = recent.length > 0;
  body.innerHTML = recent.map((tx) => {
    const customer = customers.find((item) => item.id === tx.customerId);
    return `<tr><td>${escapeHtml(tx.date)}</td><td>${escapeHtml(customer?.name || 'Unknown')}</td><td><span class="type-pill ${tx.type === 'Give' ? 'give' : 'got'}">${escapeHtml(tx.type)}</span></td><td>₹${Number(tx.amount).toLocaleString('en-IN')}</td><td>${escapeHtml(tx.description)}</td></tr>`;
  }).join('');
}

function renderCustomerFormOptions() {
  const select = document.getElementById('transactionCustomerId');
  select.innerHTML = customers.map((customer) => `<option value="${customer.id}">${escapeHtml(customer.name)}</option>`).join('');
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

  const previousCustomers = customers;
  customers = id
    ? updateCustomer(customers, { id, ...payload })
    : addCustomer(customers, payload);
  const result = await persistData();
  if (!result.saved) customers = previousCustomers;
  render();
  if (result.saved) resetCustomerForm();
  showSaveResult(result, 'Customer');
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

  const previousTransactions = transactions;
  transactions = id
    ? updateTransaction(transactions, { id, ...payload })
    : addTransaction(transactions, payload);
  const result = await persistData();
  if (!result.saved) transactions = previousTransactions;
  render();
  if (result.saved) resetTransactionForm();
  showSaveResult(result, 'Transaction');
}

async function handleCustomerAction(button) {
  const id = Number(button.dataset.id);
  if (button.dataset.action === 'delete-customer') {
    if (!window.confirm('Delete this customer and all of their transactions?')) return;
    const previousCustomers = customers;
    const previousTransactions = transactions;
    customers = deleteCustomer(customers, id);
    transactions = transactions.filter((tx) => tx.customerId !== id);
    const result = await persistData();
    if (!result.saved) {
      customers = previousCustomers;
      transactions = previousTransactions;
    }
    render();
    showSaveResult(result, 'Customer deleted');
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
    const previousTransactions = transactions;
    transactions = deleteTransaction(transactions, id);
    const result = await persistData();
    if (!result.saved) transactions = previousTransactions;
    render();
    showSaveResult(result, 'Transaction deleted');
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
  setStatus('connected', 'Connected');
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
    setStatus('error', 'Connection issue');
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
    if (error.message.includes('PDF library is unavailable')) {
      window.print();
      showToast('Choose “Save as PDF” in the print dialog to download this report.');
      return;
    }
    console.error('PDF export error:', error);
    showToast('Error exporting PDF: ' + error.message);
  }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  clearTimeout(showToast.timeout);
  toast.textContent = message;
  toast.classList.add('show');
  showToast.timeout = setTimeout(() => toast.classList.remove('show'), 6000);
}

init();
