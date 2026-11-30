import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { formatCurrency } from '../utils/currency';
import { t } from '../i18n/translations';
import { TrendingUp, TrendingDown, AlertCircle, Lightbulb, ArrowUp, ArrowDown } from 'lucide-react';

interface Insight {
    type: 'positive' | 'negative' | 'neutral';
    icon: React.ReactNode;
    message: string;
}

export default function SpendingInsights() {
    const { language } = useStore();
    const transactions = useLiveQuery(() => db.transactions.toArray());
    const categories = useLiveQuery(() => db.categories.toArray());

    const insights = useMemo<Insight[]>(() => {
        if (!transactions || !categories || transactions.length < 2) return [];

        const now = new Date();
        const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const lastMonth = now.getMonth() === 0
            ? `${now.getFullYear() - 1}-12`
            : `${now.getFullYear()}-${String(now.getMonth()).padStart(2, '0')}`;

        const thisMonthTxs = transactions.filter(tx => tx.date.startsWith(thisMonth));
        const lastMonthTxs = transactions.filter(tx => tx.date.startsWith(lastMonth));

        const thisMonthExpense = thisMonthTxs.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);
        const lastMonthExpense = lastMonthTxs.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);
        const thisMonthIncome = thisMonthTxs.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);

        const result: Insight[] = [];

        if (lastMonthExpense > 0) {
            const expenseChange = ((thisMonthExpense - lastMonthExpense) / lastMonthExpense) * 100;
            if (Math.abs(expenseChange) >= 10) {
                if (expenseChange > 0) {
                    result.push({
                        type: 'negative',
                        icon: <ArrowUp size={16} aria-hidden="true" />,
                        message: language === 'id'
                            ? `Pengeluaran naik ${expenseChange.toFixed(0)}% dibanding bulan lalu`
                            : `Spending up ${expenseChange.toFixed(0)}% vs last month`
                    });
                } else {
                    result.push({
                        type: 'positive',
                        icon: <ArrowDown size={16} aria-hidden="true" />,
                        message: language === 'id'
                            ? `Pengeluaran turun ${Math.abs(expenseChange).toFixed(0)}% dibanding bulan lalu`
                            : `Spending down ${Math.abs(expenseChange).toFixed(0)}% vs last month`
                    });
                }
            }
        }

        const categorySpending: Record<number, number> = {};
        thisMonthTxs.filter(tx => tx.type === 'expense').forEach(tx => {
            categorySpending[tx.categoryId] = (categorySpending[tx.categoryId] || 0) + tx.amount;
        });

        const topCategoryId = Object.entries(categorySpending)
            .sort(([, a], [, b]) => b - a)[0]?.[0];

        if (topCategoryId) {
            const category = categories.find(c => c.id === parseInt(topCategoryId));
            const amount = categorySpending[parseInt(topCategoryId)];
            if (category) {
                result.push({
                    type: 'neutral',
                    icon: <AlertCircle size={16} aria-hidden="true" />,
                    message: language === 'id'
                        ? `Pengeluaran terbesar: ${category.name} (${formatCurrency(amount)})`
                        : `Biggest spend: ${category.name} (${formatCurrency(amount)})`
                });
            }
        }

        if (thisMonthIncome > 0) {
            const savingsRate = ((thisMonthIncome - thisMonthExpense) / thisMonthIncome) * 100;
            if (savingsRate >= 20) {
                result.push({
                    type: 'positive',
                    icon: <TrendingUp size={16} aria-hidden="true" />,
                    message: language === 'id'
                        ? `Menabung ${savingsRate.toFixed(0)}% dari pemasukan bulan ini`
                        : `Saving ${savingsRate.toFixed(0)}% of income this month`
                });
            } else if (savingsRate < 0) {
                result.push({
                    type: 'negative',
                    icon: <TrendingDown size={16} aria-hidden="true" />,
                    message: language === 'id'
                        ? `Pengeluaran melebihi pemasukan sebesar ${formatCurrency(Math.abs(thisMonthIncome - thisMonthExpense))}`
                        : `Spending exceeds income by ${formatCurrency(Math.abs(thisMonthIncome - thisMonthExpense))}`
                });
            }
        }

        const avgDailySpend = lastMonthExpense / 30;
        const daysInMonth = now.getDate();
        const projectedSpend = (thisMonthExpense / daysInMonth) * 30;

        if (avgDailySpend > 0 && projectedSpend > lastMonthExpense * 1.3) {
            result.push({
                type: 'negative',
                icon: <AlertCircle size={16} aria-hidden="true" />,
                message: language === 'id'
                    ? `Proyeksi bulan ini ${((projectedSpend / lastMonthExpense - 1) * 100).toFixed(0)}% lebih tinggi dari bulan lalu`
                    : `On track to exceed last month by ${((projectedSpend / lastMonthExpense - 1) * 100).toFixed(0)}%`
            });
        }

        return result.slice(0, 3);
    }, [transactions, categories, language]);

    if (!transactions || !categories || transactions.length < 5 || insights.length === 0) {
        return null;
    }

    return (
        <section className="spending-insights" aria-label={t(language, 'insights')}>
            <h3>
                <Lightbulb size={16} aria-hidden="true" />
                {t(language, 'insights')}
            </h3>
            <ul className="insights-list">
                {insights.map((insight, i) => (
                    <li key={i} className={`insight-item ${insight.type}`}>
                        <span className="insight-icon">{insight.icon}</span>
                        <span className="insight-message">{insight.message}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
