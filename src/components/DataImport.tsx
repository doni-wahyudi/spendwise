import { useState, useRef } from 'react';
import { db } from '../db/db';
import { formatLocalDate } from '../utils/dateUtils';
import { parseCsvLine } from '../utils/dataExport';
import { Upload, FileJson, FileSpreadsheet, AlertCircle, CheckCircle } from 'lucide-react';

type ImportStatus = 'idle' | 'loading' | 'success' | 'error';

export default function DataImport() {
    const [status, setStatus] = useState<ImportStatus>('idle');
    const [message, setMessage] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setStatus('loading');
        setMessage('');

        try {
            const text = await file.text();
            const ext = file.name.split('.').pop()?.toLowerCase();

            if (ext === 'json') {
                await importJSON(text);
            } else if (ext === 'csv') {
                await importCSV(text);
            } else {
                throw new Error('Unsupported file format. Use JSON or CSV.');
            }
        } catch (err) {
            setStatus('error');
            setMessage(err instanceof Error ? err.message : 'Failed to import data');
        }

        // Reset file input
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const importJSON = async (text: string) => {
        const data = JSON.parse(text);

        if (!data.transactions || !Array.isArray(data.transactions)) {
            throw new Error('Invalid JSON format. Expected "transactions" array.');
        }

        const counts: string[] = [];

        // Map old category IDs -> imported/existing category IDs
        const categoryIdMap = new Map<number, number>();
        let catCount = 0;
        if (Array.isArray(data.categories)) {
            for (const cat of data.categories) {
                if (!cat?.name) continue;
                const existing = await db.categories.where('name').equalsIgnoreCase(cat.name).first();
                if (existing) {
                    if (typeof cat.id === 'number') categoryIdMap.set(cat.id, existing.id);
                } else {
                    const newId = await db.categories.add({
                        name: cat.name,
                        type: cat.type || 'expense',
                        color: cat.color || '#6366f1',
                        isDefault: Boolean(cat.isDefault),
                        budgetLimit: cat.budgetLimit,
                        order: cat.order,
                        isHidden: cat.isHidden,
                    });
                    if (typeof cat.id === 'number' && typeof newId === 'number') {
                        categoryIdMap.set(cat.id, newId);
                    }
                    catCount++;
                }
            }
        }

        // Map old account IDs -> imported/existing account IDs
        const accountIdMap = new Map<number, number>();
        let accCount = 0;
        if (Array.isArray(data.accounts)) {
            for (const acc of data.accounts) {
                if (!acc?.name) continue;
                const existing = await db.accounts.where('name').equalsIgnoreCase(acc.name).first();
                if (existing) {
                    if (typeof acc.id === 'number') accountIdMap.set(acc.id, existing.id);
                } else {
                    const newId = await db.accounts.add({
                        name: acc.name,
                        type: acc.type || 'other',
                        color: acc.color || '#2563EB',
                        icon: acc.icon,
                        isDefault: false,
                        manualBalance: acc.manualBalance,
                        order: acc.order,
                        isFavorite: acc.isFavorite,
                        isHidden: acc.isHidden,
                    });
                    if (typeof acc.id === 'number' && typeof newId === 'number') {
                        accountIdMap.set(acc.id, newId);
                    }
                    accCount++;
                }
            }
        }

        // Import tags
        if (Array.isArray(data.tags)) {
            for (const tag of data.tags) {
                if (!tag?.name) continue;
                const existing = await db.tags.where('name').equals(tag.name).first();
                if (!existing) {
                    await db.tags.add({
                        name: tag.name,
                        color: tag.color,
                        createdAt: tag.createdAt || Date.now(),
                    });
                }
            }
        }

        // Import transactions
        let txCount = 0;
        for (const tx of data.transactions) {
            const mappedCategoryId =
                typeof tx.categoryId === 'number' && categoryIdMap.has(tx.categoryId)
                    ? categoryIdMap.get(tx.categoryId)!
                    : Number(tx.categoryId) || 1;
            const mappedAccountId =
                typeof tx.accountId === 'number' && accountIdMap.has(tx.accountId)
                    ? accountIdMap.get(tx.accountId)
                    : tx.accountId ? Number(tx.accountId) : undefined;

            await db.transactions.add({
                type: tx.type === 'income' ? 'income' : 'expense',
                amount: Number(tx.amount) || 0,
                categoryId: mappedCategoryId,
                accountId: mappedAccountId,
                date: tx.date || formatLocalDate(new Date()),
                note: tx.note || '',
                tags: Array.isArray(tx.tags) ? tx.tags : undefined,
                createdAt: tx.createdAt || Date.now(),
            });
            txCount++;
        }
        counts.push(`${txCount} transactions`);
        if (catCount > 0) counts.push(`${catCount} categories`);
        if (accCount > 0) counts.push(`${accCount} accounts`);

        // Import additional tables if present in full backup
        if (Array.isArray(data.accountTransfers) && data.accountTransfers.length > 0) {
            for (const tf of data.accountTransfers) {
                const fromId = accountIdMap.get(tf.fromAccountId) ?? tf.fromAccountId;
                const toId = accountIdMap.get(tf.toAccountId) ?? tf.toAccountId;
                if (!fromId || !toId) continue;
                await db.accountTransfers.add({
                    fromAccountId: fromId,
                    toAccountId: toId,
                    amount: Number(tf.amount) || 0,
                    date: tf.date || formatLocalDate(new Date()),
                    note: tf.note,
                    createdAt: tf.createdAt || Date.now(),
                });
            }
            counts.push(`${data.accountTransfers.length} transfers`);
        }

        if (Array.isArray(data.ledger) && data.ledger.length > 0) {
            for (const item of data.ledger) {
                await db.ledger.add({
                    type: item.type === 'payable' ? 'payable' : 'receivable',
                    personName: item.personName || 'Unknown',
                    amount: Number(item.amount) || 0,
                    note: item.note,
                    dueDate: item.dueDate,
                    isPaid: Boolean(item.isPaid),
                    paidAt: item.paidAt,
                    createdAt: item.createdAt || Date.now(),
                    accountId: item.accountId ? accountIdMap.get(item.accountId) ?? item.accountId : undefined,
                    payments: Array.isArray(item.payments) ? item.payments : undefined,
                });
            }
            counts.push(`${data.ledger.length} ledger items`);
        }

        if (Array.isArray(data.savingsGoals) && data.savingsGoals.length > 0) {
            for (const goal of data.savingsGoals) {
                await db.savingsGoals.add({
                    name: goal.name || 'Goal',
                    targetAmount: Number(goal.targetAmount) || 0,
                    currentAmount: Number(goal.currentAmount) || 0,
                    deadline: goal.deadline,
                    color: goal.color || '#2563EB',
                    createdAt: goal.createdAt || Date.now(),
                });
            }
            counts.push(`${data.savingsGoals.length} goals`);
        }

        if (Array.isArray(data.billReminders) && data.billReminders.length > 0) {
            for (const bill of data.billReminders) {
                await db.billReminders.add({
                    name: bill.name || 'Bill',
                    amount: Number(bill.amount) || 0,
                    dueDay: Number(bill.dueDay) || 1,
                    categoryId: bill.categoryId ? categoryIdMap.get(bill.categoryId) ?? bill.categoryId : undefined,
                    isActive: bill.isActive !== false,
                    lastNotified: bill.lastNotified,
                    lastPaidMonth: bill.lastPaidMonth,
                });
            }
            counts.push(`${data.billReminders.length} bills`);
        }

        if (Array.isArray(data.recurringTransactions) && data.recurringTransactions.length > 0) {
            for (const rec of data.recurringTransactions) {
                await db.recurringTransactions.add({
                    type: rec.type === 'income' ? 'income' : 'expense',
                    amount: Number(rec.amount) || 0,
                    categoryId: categoryIdMap.get(rec.categoryId) ?? (Number(rec.categoryId) || 1),
                    accountId: rec.accountId ? accountIdMap.get(rec.accountId) ?? rec.accountId : undefined,
                    note: rec.note,
                    frequency: rec.frequency || 'monthly',
                    startDate: rec.startDate || formatLocalDate(new Date()),
                    lastGenerated: rec.lastGenerated,
                    isActive: Boolean(rec.isActive),
                });
            }
            counts.push(`${data.recurringTransactions.length} recurring`);
        }

        if (Array.isArray(data.transactionTemplates) && data.transactionTemplates.length > 0) {
            for (const tpl of data.transactionTemplates) {
                await db.transactionTemplates.add({
                    name: tpl.name || 'Template',
                    type: tpl.type === 'income' ? 'income' : 'expense',
                    amount: Number(tpl.amount) || 0,
                    categoryId: categoryIdMap.get(tpl.categoryId) ?? (Number(tpl.categoryId) || 1),
                    accountId: tpl.accountId ? accountIdMap.get(tpl.accountId) ?? tpl.accountId : undefined,
                    note: tpl.note,
                    usageCount: Number(tpl.usageCount) || 0,
                });
            }
        }

        setStatus('success');
        setMessage(`Imported ${counts.join(', ')}`);
    };

    const importCSV = async (text: string) => {
        const lines = text.trim().split(/\r?\n/).filter(l => l.trim().length > 0);
        if (lines.length < 2) {
            throw new Error('CSV file is empty or missing header row');
        }

        const header = parseCsvLine(lines[0]).map(h => h.toLowerCase());
        const requiredFields = ['type', 'amount', 'date'];

        for (const field of requiredFields) {
            if (!header.includes(field)) {
                throw new Error(`CSV missing required column: ${field}`);
            }
        }

        let txCount = 0;

        for (let i = 1; i < lines.length; i++) {
            const values = parseCsvLine(lines[i]);
            const row: Record<string, string> = {};

            header.forEach((h, idx) => {
                row[h] = values[idx] || '';
            });

            let categoryId = 1;
            if (row.category) {
                const cat = await db.categories.where('name').equalsIgnoreCase(row.category).first();
                if (cat) categoryId = cat.id;
            }

            let accountId: number | undefined;
            if (row.account) {
                const acc = await db.accounts.where('name').equalsIgnoreCase(row.account).first();
                if (acc) accountId = acc.id;
            }

            const tags = row.tags
                ? row.tags.split(';').map(t => t.trim()).filter(Boolean)
                : undefined;

            await db.transactions.add({
                type: row.type === 'income' ? 'income' : 'expense',
                amount: Number(row.amount.replace(/[^0-9.-]/g, '')) || 0,
                categoryId,
                accountId,
                date: row.date || formatLocalDate(new Date()),
                note: row.note || '',
                tags: tags && tags.length > 0 ? tags : undefined,
                createdAt: Date.now()
            });
            txCount++;
        }

        setStatus('success');
        setMessage(`Imported ${txCount} transactions from CSV`);
    };

    return (
        <section className="settings-section">
            <h3>
                <Upload size={18} style={{ marginRight: 8, verticalAlign: 'middle' }} />
                Import Data
            </h3>
            <p className="settings-description">Import full JSON backup or CSV transactions.</p>

            <div className="import-buttons">
                <label className="import-btn">
                    <FileJson size={16} aria-hidden="true" />
                    Import JSON
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json"
                        onChange={handleFileSelect}
                        className="visually-hidden-input"
                    />
                </label>
                <label className="import-btn">
                    <FileSpreadsheet size={16} aria-hidden="true" />
                    Import CSV
                    <input
                        type="file"
                        accept=".csv"
                        onChange={handleFileSelect}
                        className="visually-hidden-input"
                    />
                </label>
            </div>

            {status === 'loading' && (
                <div className="import-status loading">Processing...</div>
            )}

            {status === 'success' && (
                <div className="import-status success">
                    <CheckCircle size={16} />
                    {message}
                </div>
            )}

            {status === 'error' && (
                <div className="import-status error">
                    <AlertCircle size={16} />
                    {message}
                </div>
            )}

            <p className="settings-description" style={{ marginTop: '1rem', fontSize: '0.8rem' }}>
                <strong>JSON format:</strong> Full SpendWise backup or {`{ "transactions": [...], "categories": [...] }`}<br />
                <strong>CSV format:</strong> type,amount,date,note,category,account,tags
            </p>
        </section>
    );
}
