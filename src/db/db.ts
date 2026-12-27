import Dexie, { type EntityTable } from 'dexie';

// Define Interface for Transaction
export interface Transaction {
  id: number;
  type: 'income' | 'expense';
  amount: number;
  categoryId: number;
  accountId?: number;
  date: string;
  note?: string;
  tags?: string[]; // Array of tag names
  createdAt: number;
}

// Define Interface for Category
export interface Category {
  id: number;
  name: string;
  type: 'income' | 'expense' | 'both';
  color: string;
  isDefault?: boolean;
  budgetLimit?: number;
  order?: number;
  isHidden?: boolean;
}

// Define Interface for Recurring Transaction
export interface RecurringTransaction {
  id: number;
  type: 'income' | 'expense';
  amount: number;
  categoryId: number;
  accountId?: number;
  note?: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  startDate: string;
  lastGenerated?: string;
  isActive: boolean;
}

// Define Interface for Account
export interface Account {
  id: number;
  name: string;
  type: 'cash' | 'bank' | 'ewallet' | 'other';
  color: string;
  icon?: string;
  isDefault?: boolean;
  isFavorite?: boolean;
  isHidden?: boolean;
  order?: number;
  manualBalance?: number; // Manual balance adjustment (for corrections without transactions)
}

// Define Interface for Savings Goal
export interface SavingsGoal {
  id: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string;
  color: string;
  createdAt: number;
}

// Define Interface for Bill Reminder
export interface BillReminder {
  id: number;
  name: string;
  amount: number;
  dueDay: number; // Day of month (1-31)
  categoryId?: number;
  isActive: boolean;
  lastNotified?: string;
  lastPaidMonth?: string; // YYYY-MM when paid
}

// Define Interface for Transaction Template
export interface TransactionTemplate {
  id: number;
  name: string;
  type: 'income' | 'expense';
  amount: number;
  categoryId: number;
  accountId?: number;
  note?: string;
  usageCount: number;
}

// Define Interface for App Settings
export interface SettingItem {
  id: string; // e.g. 'salaryDay'
  value: any;
  updatedAt: number;
}

// Define Interface for Sync Queue
export interface SyncQueueItem {
  id?: number;
  tableName: string;
  action: 'upsert' | 'delete';
  entityId: number | string;
  payload?: any;
  createdAt: number;
}

// Database Declaration
const db = new Dexie('SpendWiseDB') as Dexie & {
  transactions: EntityTable<Transaction, 'id'>,
  categories: EntityTable<Category, 'id'>,
  recurringTransactions: EntityTable<RecurringTransaction, 'id'>,
  accounts: EntityTable<Account, 'id'>,
  savingsGoals: EntityTable<SavingsGoal, 'id'>,
  billReminders: EntityTable<BillReminder, 'id'>,
  transactionTemplates: EntityTable<TransactionTemplate, 'id'>,
  tags: EntityTable<TagDefinition, 'id'>,
  accountTransfers: EntityTable<AccountTransfer, 'id'>,
  ledger: EntityTable<LedgerItem, 'id'>,
  settings: EntityTable<SettingItem, 'id'>,
  syncQueue: EntityTable<SyncQueueItem, 'id'>,
  chatMessages: EntityTable<ChatMessage, 'id'>
};

// Schema versions
db.version(1).stores({
  transactions: '++id, type, categoryId, date',
  categories: '++id, name, type'
});

db.version(2).stores({
  transactions: '++id, type, categoryId, date',
  categories: '++id, name, type'
});

db.version(3).stores({
  transactions: '++id, type, categoryId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive'
});

db.version(4).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault'
});

// Version 5: Added tags (stored as JSON, no index needed)
db.version(5).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault'
});

// Version 6: Added Savings Goals and Bill Reminders
db.version(6).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive'
});

// Version 7: Added Transaction Templates
db.version(7).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount'
});

// Version 8: Added Tags table (separate from transactions)
export interface TagDefinition {
  id?: number;
  name: string;
  color?: string;
  createdAt: number;
}

db.version(8).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name'
});

// Version 9: Added Account Transfers (separate from transactions)
export interface AccountTransfer {
  id?: number;
  fromAccountId: number;
  toAccountId: number;
  amount: number;
  date: string;
  note?: string;
  createdAt: number;
}

db.version(9).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name',
  accountTransfers: '++id, fromAccountId, toAccountId, date'
});

// Version 10 & 12: Added Ledger for loans/debts tracking with partial payments and account integration
export interface LedgerPayment {
  id: string; // unique ID
  amount: number;
  date: string;
  accountId?: number;
  transactionId?: number; // linked ID in transactions table
  note?: string;
  createdAt: number;
}

export interface LedgerItem {
  id?: number;
  type: 'receivable' | 'payable';  // receivable = someone owes you, payable = you owe someone
  personName: string;
  amount: number;
  note?: string;
  dueDate?: string;
  isPaid: boolean;
  paidAt?: number;
  createdAt: number;
  accountId?: number; // Initial account linked for disbursement/receipt
  initialTransactionId?: number; // Transaction created upon loan issuance/borrowing
  payments?: LedgerPayment[]; // Partial/full payments list
}

db.version(10).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name',
  accountTransfers: '++id, fromAccountId, toAccountId, date',
  ledger: '++id, type, personName, isPaid, dueDate, createdAt'
});

// Version 11: Added Settings table for cross-device sync of user preferences (salaryDay, etc.)
db.version(11).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name',
  accountTransfers: '++id, fromAccountId, toAccountId, date',
  ledger: '++id, type, personName, isPaid, dueDate, createdAt',
  settings: '&id'
});

// Version 12: Enhanced Ledger with accounts, records, and partial payments
db.version(12).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name',
  accountTransfers: '++id, fromAccountId, toAccountId, date',
  ledger: '++id, type, personName, isPaid, dueDate, createdAt, accountId',
  settings: '&id'
});

// Version 13: Added syncQueue for tracking offline unsynced records
db.version(13).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name',
  accountTransfers: '++id, fromAccountId, toAccountId, date',
  ledger: '++id, type, personName, isPaid, dueDate, createdAt, accountId',
  settings: '&id',
  syncQueue: '++id, tableName, action, entityId, createdAt'
});

// Version 14: Added order, isFavorite, isHidden to accounts and categories
db.version(14).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type, order, isHidden',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault, isFavorite, isHidden, order',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name',
  accountTransfers: '++id, fromAccountId, toAccountId, date',
  ledger: '++id, type, personName, isPaid, dueDate, createdAt, accountId',
  settings: '&id',
  syncQueue: '++id, tableName, action, entityId, createdAt'
});

// Version 15: Added AI Assistant Chat History (persists conversation, never caches AI responses)
export interface ChatActionItem {
  id: string;
  kind: 'transaction' | 'transfer' | 'ledger';
  // Transaction fields
  type?: 'income' | 'expense';
  amount: number;
  categoryId?: number;
  categoryName?: string;
  accountId?: number;
  accountName?: string;
  date?: string; // YYYY-MM-DD
  note?: string;
  tags?: string[];
  // Transfer fields
  fromAccountId?: number;
  fromAccountName?: string;
  toAccountId?: number;
  toAccountName?: string;
  // Ledger fields
  ledgerType?: 'receivable' | 'payable';
  personName?: string;
  dueDate?: string;
  // Action persistence state
  status: 'pending' | 'saved' | 'discarded';
  savedRecordId?: number;
}

export interface ChatMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
  intent?: 'input' | 'recap' | 'qa' | 'error';
  actions?: ChatActionItem[];
  createdAt: number;
}

db.version(15).stores({
  transactions: '++id, type, categoryId, accountId, date',
  categories: '++id, name, type, order, isHidden',
  recurringTransactions: '++id, type, categoryId, frequency, isActive',
  accounts: '++id, name, type, isDefault, isFavorite, isHidden, order',
  savingsGoals: '++id, name',
  billReminders: '++id, name, dueDay, isActive',
  transactionTemplates: '++id, name, usageCount',
  tags: '++id, &name',
  accountTransfers: '++id, fromAccountId, toAccountId, date',
  ledger: '++id, type, personName, isPaid, dueDate, createdAt, accountId',
  settings: '&id',
  syncQueue: '++id, tableName, action, entityId, createdAt',
  chatMessages: '++id, role, createdAt'
});

export { db };

