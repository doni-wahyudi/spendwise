import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { formatCurrency } from '../utils/currency';
import { useStore } from '../store/useStore';
import { t } from '../i18n/translations';

export default function BudgetProgress() {
    const transactions = useLiveQuery(() => db.transactions.toArray());
    const categories = useLiveQuery(() => db.categories.toArray());
    const { dateRange, language } = useStore();

    const budgetData = useMemo(() => {
        if (!transactions || !categories) return [];

        const monthlyExpenses = transactions.filter(
            tx => tx.type === 'expense' && tx.date >= dateRange.startDate && tx.date <= dateRange.endDate
        );

        const categorySpending: Record<number, number> = {};
        monthlyExpenses.forEach(tx => {
            categorySpending[tx.categoryId] = (categorySpending[tx.categoryId] || 0) + tx.amount;
        });

        return categories
            .filter(c => c.budgetLimit && c.budgetLimit > 0)
            .map(cat => {
                const spent = categorySpending[cat.id] || 0;
                const percentage = Math.min((spent / cat.budgetLimit!) * 100, 100);
                const isWarning = percentage >= 80;
                const isOver = spent > cat.budgetLimit!;

                return {
                    id: cat.id,
                    name: cat.name,
                    color: cat.color,
                    budgetLimit: cat.budgetLimit!,
                    spent,
                    percentage,
                    isWarning,
                    isOver
                };
            })
            .sort((a, b) => b.percentage - a.percentage);
    }, [transactions, categories, dateRange]);

    if (budgetData.length === 0) {
        return null;
    }

    return (
        <section className="budget-progress-section">
            <h3>{t(language, 'budgetProgress')}</h3>
            <div className="budget-list">
                {budgetData.map(budget => (
                    <div key={budget.id} className={`budget-item ${budget.isWarning ? 'warning' : ''} ${budget.isOver ? 'over' : ''}`}>
                        <div className="budget-header">
                            <span className="budget-name" style={{ color: budget.color }}>{budget.name}</span>
                            <span className="budget-amount card-value">
                                {formatCurrency(budget.spent)} / {formatCurrency(budget.budgetLimit)}
                            </span>
                        </div>
                        <div
                            className="progress-bar-container"
                            role="progressbar"
                            aria-label={budget.name}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(budget.percentage)}
                        >
                            <div
                                className="progress-bar-fill"
                                style={{
                                    width: `${budget.percentage}%`,
                                    backgroundColor: budget.isOver ? 'var(--danger)' : budget.isWarning ? 'var(--warning)' : budget.color
                                }}
                            />
                        </div>
                        {budget.isOver && (
                            <span className="budget-warning-text">
                                {language === 'id'
                                    ? `Melebihi anggaran ${formatCurrency(budget.spent - budget.budgetLimit)}`
                                    : `Over budget by ${formatCurrency(budget.spent - budget.budgetLimit)}`}
                            </span>
                        )}
                        {budget.isWarning && !budget.isOver && (
                            <span className="budget-warning-text">
                                {language === 'id'
                                    ? `${Math.round(budget.percentage)}% terpakai`
                                    : `${Math.round(budget.percentage)}% used`}
                            </span>
                        )}
                    </div>
                ))}
            </div>
        </section>
    );
}
