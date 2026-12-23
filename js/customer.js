import { createId } from './ids.js';

export function getCustomerBalance(customer, transactions) {
  return transactions
    .filter((tx) => tx.customerId === customer.id)
    .reduce((sum, tx) => sum + (tx.type === 'Give' ? -tx.amount : tx.amount), 0);
}

export function addCustomer(customers, customerData) {
  const newCustomer = {
    id: createId(),
    name: customerData.name,
    mobile: customerData.mobile,
    address: customerData.address,
    notes: customerData.notes,
    createdDate: new Date().toISOString(),
  };
  return [...customers, newCustomer];
}

export function updateCustomer(customers, customerData) {
  return customers.map((customer) => (customer.id === customerData.id ? { ...customer, ...customerData } : customer));
}

export function deleteCustomer(customers, customerId) {
  return customers.filter((customer) => customer.id !== customerId);
}

export function searchCustomers(customers, query) {
  const text = query.toLowerCase();
  return customers.filter((customer) => [customer.name, customer.mobile, customer.address].some((value) => (value || '').toLowerCase().includes(text)));
}
