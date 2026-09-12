import { db, type Category } from './db';

const DEFAULT_CATEGORIES: Omit<Category, 'id'>[] = [
    { name: 'Salary', type: 'income', color: '#10B981', isDefault: true, order: 0, isHidden: false },
    { name: 'Freelance', type: 'income', color: '#34D399', isDefault: true, order: 1, isHidden: false },
    { name: 'Food', type: 'expense', color: '#F87171', isDefault: true, order: 2, isHidden: false },
    { name: 'Transport', type: 'expense', color: '#60A5FA', isDefault: true, order: 3, isHidden: false },
    { name: 'Housing', type: 'expense', color: '#A78BFA', isDefault: true, order: 4, isHidden: false },
    { name: 'Utilities', type: 'expense', color: '#FBBF24', isDefault: true, order: 5, isHidden: false },
    { name: 'Entertainment', type: 'expense', color: '#EC4899', isDefault: true, order: 6, isHidden: false },
    { name: 'Shopping', type: 'expense', color: '#F472B6', isDefault: true, order: 7, isHidden: false },
    { name: 'Health', type: 'expense', color: '#34D399', isDefault: true, order: 8, isHidden: false },
    { name: 'Education', type: 'expense', color: '#60A5FA', isDefault: true, order: 9, isHidden: false },
];

export async function seedDatabase() {
    try {
        const count = await db.categories.count();
        if (count === 0) {
            await db.categories.bulkAdd(DEFAULT_CATEGORIES as Category[]);
            console.log('Database seeded with default categories');
        }
    } catch (err) {
        console.error('Failed to seed categories:', err);
    }
}
