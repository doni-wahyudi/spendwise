import { db } from './db';

const defaultAccounts = [
    { name: 'Cash', type: 'cash' as const, color: '#10b981', isDefault: true, order: 0, isHidden: false },
    { name: 'Bank', type: 'bank' as const, color: '#6366f1', isDefault: false, order: 1, isHidden: false },
    { name: 'E-Wallet', type: 'ewallet' as const, color: '#f59e0b', isDefault: false, order: 2, isHidden: false },
];

export async function seedAccounts() {
    try {
        const count = await db.accounts.count();
        if (count === 0) {
            await db.accounts.bulkAdd(defaultAccounts);
        }
    } catch (err) {
        console.error('Failed to seed accounts:', err);
    }
}
