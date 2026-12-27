import { db, type RecurringTransaction } from './db';
import { formatLocalDate } from '../utils/dateUtils';

// Calculate next occurrence date based on frequency
export function getNextOccurrence(lastDate: string, frequency: RecurringTransaction['frequency']): string {
    const [year, month, day] = lastDate.split('-').map(Number);
    const date = new Date(year, month - 1, day);

    switch (frequency) {
        case 'daily':
            date.setDate(date.getDate() + 1);
            break;
        case 'weekly':
            date.setDate(date.getDate() + 7);
            break;
        case 'monthly':
            date.setMonth(date.getMonth() + 1);
            break;
        case 'yearly':
            date.setFullYear(date.getFullYear() + 1);
            break;
    }

    return formatLocalDate(date);
}

let activeRecurringRun: Promise<number> | null = null;

// Check and generate due recurring transactions (idempotent under concurrent calls)
export function processRecurringTransactions(): Promise<number> {
    if (activeRecurringRun) return activeRecurringRun;

    activeRecurringRun = (async () => {
        const today = formatLocalDate(new Date());
        const activeRecurring = await db.recurringTransactions.filter(r => Boolean(r.isActive)).toArray();

        let generatedCount = 0;

        for (const recurring of activeRecurring) {
            // Determine the next occurrence date
            let nextDate = recurring.lastGenerated
                ? getNextOccurrence(recurring.lastGenerated, recurring.frequency)
                : recurring.startDate;

            // Generate all due transactions up to today
            while (nextDate <= today) {
                // Create the transaction
                await db.transactions.add({
                    type: recurring.type,
                    amount: recurring.amount,
                    categoryId: recurring.categoryId,
                    accountId: recurring.accountId,
                    date: nextDate,
                    note: recurring.note ? `[Auto] ${recurring.note}` : '[Auto] Recurring',
                    createdAt: Date.now()
                });

                // Update lastGenerated
                await db.recurringTransactions.update(recurring.id, {
                    lastGenerated: nextDate
                });

                generatedCount++;

                // Calculate next occurrence
                nextDate = getNextOccurrence(nextDate, recurring.frequency);
            }
        }

        return generatedCount;
    })().finally(() => {
        activeRecurringRun = null;
    });

    return activeRecurringRun;
}

// Get next occurrence preview for a recurring transaction
export function getNextOccurrencePreview(recurring: RecurringTransaction): string {
    if (!recurring.isActive) return 'Inactive';

    const nextDate = recurring.lastGenerated
        ? getNextOccurrence(recurring.lastGenerated, recurring.frequency)
        : recurring.startDate;

    const today = formatLocalDate(new Date());

    if (nextDate <= today) {
        return 'Due now';
    }

    return nextDate;
}
