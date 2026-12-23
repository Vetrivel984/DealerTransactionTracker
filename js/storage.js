import { supabaseRequest } from './supabase.js';

export async function loadFromSupabase() {
  const [customerRows, transactionRows] = await Promise.all([
    supabaseRequest('customers?select=*&order=id.asc'),
    supabaseRequest('transactions?select=*&order=id.asc'),
  ]);
  return {
    customers: customerRows.map((row) => ({
      id: row.id,
      name: row.name,
      mobile: row.mobile || '',
      address: row.address || '',
      notes: row.notes || '',
      createdDate: row.created_date,
    })),
    transactions: transactionRows.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      date: row.date,
      type: row.type,
      amount: Number(row.amount),
      description: row.description || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    source: 'supabase',
  };
}

export async function saveToSupabase(customers, transactions) {
  return supabaseRequest('rpc/save_tracker_data', {
    method: 'POST',
    body: JSON.stringify({
      p_customers: customers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        mobile: customer.mobile || '',
        address: customer.address || '',
        notes: customer.notes || '',
        created_date: customer.createdDate || null,
      })),
      p_transactions: transactions.map((transaction) => ({
        id: transaction.id,
        customer_id: transaction.customerId,
        date: transaction.date,
        type: transaction.type,
        amount: Number(transaction.amount),
        description: transaction.description || '',
        created_at: transaction.createdAt || null,
        updated_at: transaction.updatedAt || null,
      })),
    }),
  });
}
