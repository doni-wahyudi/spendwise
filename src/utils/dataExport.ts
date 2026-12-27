import { db } from '../db/db';
import { formatLocalDate } from './dateUtils';

export interface FullBackupPayload {
    schemaVersion: number;
    exportedAt: string;
    transactions: Awaited<ReturnType<typeof db.transactions.toArray>>;
    categories: Awaited<ReturnType<typeof db.categories.toArray>>;
    accounts: Awaited<ReturnType<typeof db.accounts.toArray>>;
    accountTransfers: Awaited<ReturnType<typeof db.accountTransfers.toArray>>;
    ledger: Awaited<ReturnType<typeof db.ledger.toArray>>;
    savingsGoals: Awaited<ReturnType<typeof db.savingsGoals.toArray>>;
    billReminders: Awaited<ReturnType<typeof db.billReminders.toArray>>;
    recurringTransactions: Awaited<ReturnType<typeof db.recurringTransactions.toArray>>;
    tags: Awaited<ReturnType<typeof db.tags.toArray>>;
    transactionTemplates: Awaited<ReturnType<typeof db.transactionTemplates.toArray>>;
    settings: Awaited<ReturnType<typeof db.settings.toArray>>;
}

/**
 * Escapes a single CSV field per RFC-4180 (quotes fields with commas, quotes, or newlines).
 */
export function escapeCsvField(value: unknown): string {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

/**
 * Parses a single RFC-4180 CSV line supporting quoted values with commas and escaped quotes.
 */
export function parseCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"') {
                if (line[i + 1] === '"') {
                    current += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                current += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === ',') {
            result.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current.trim());
    return result;
}

/**
 * Builds a complete JSON backup of all user tables in IndexedDB.
 */
export async function buildFullBackupPayload(): Promise<FullBackupPayload> {
    const [
        transactions,
        categories,
        accounts,
        accountTransfers,
        ledger,
        savingsGoals,
        billReminders,
        recurringTransactions,
        tags,
        transactionTemplates,
        settings,
    ] = await Promise.all([
        db.transactions.toArray(),
        db.categories.toArray(),
        db.accounts.toArray(),
        db.accountTransfers.toArray(),
        db.ledger.toArray(),
        db.savingsGoals.toArray(),
        db.billReminders.toArray(),
        db.recurringTransactions.toArray(),
        db.tags.toArray(),
        db.transactionTemplates.toArray(),
        db.settings.toArray(),
    ]);

    return {
        schemaVersion: 15,
        exportedAt: new Date().toISOString(),
        transactions,
        categories,
        accounts,
        accountTransfers,
        ledger,
        savingsGoals,
        billReminders,
        recurringTransactions,
        tags,
        transactionTemplates,
        settings,
    };
}

/**
 * Builds a properly escaped CSV export of all transactions including category, account, and tags.
 */
export async function buildTransactionsCsv(): Promise<string> {
    const [transactions, categories, accounts] = await Promise.all([
        db.transactions.toArray(),
        db.categories.toArray(),
        db.accounts.toArray(),
    ]);

    const catMap = new Map(categories.map(c => [c.id, c.name]));
    const accMap = new Map(accounts.map(a => [a.id, a.name]));

    const headers = ['ID', 'Type', 'Amount', 'Category', 'Account', 'Date', 'Note', 'Tags', 'Created At'];
    const rows = transactions.map(tx =>
        [
            tx.id,
            tx.type,
            tx.amount,
            catMap.get(tx.categoryId) || 'Unknown',
            tx.accountId ? accMap.get(tx.accountId) || '' : '',
            tx.date,
            tx.note || '',
            tx.tags?.join(';') || '',
            new Date(tx.createdAt).toISOString(),
        ]
            .map(escapeCsvField)
            .join(',')
    );

    return [headers.join(','), ...rows].join('\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export async function downloadFullJsonBackup(prefix = 'spendwise-backup'): Promise<void> {
    const payload = await buildFullBackupPayload();
    const filename = `${prefix}-${formatLocalDate(new Date())}.json`;
    triggerFileDownload(JSON.stringify(payload, null, 2), filename, 'application/json');
}
