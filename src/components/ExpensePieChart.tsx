import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { formatCurrency } from '../utils/currency';
import { t } from '../i18n/translations';
import { PieChart, Table } from 'lucide-react';
import CategorySpendingTable from './CategorySpendingTable';

export default function ExpensePieChart() {
    const { dateRange, language } = useStore();
    const transactions = useLiveQuery(() => db.transactions.toArray());
    const categories = useLiveQuery(() => db.categories.toArray());
    const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');

    const chartData = useMemo(() => {
        if (!transactions || !categories) return [];

        const expenses = transactions.filter(
            tx => tx.type === 'expense' &&
                tx.date >= dateRange.startDate &&
                tx.date <= dateRange.endDate
        );

        const categoryTotals: Record<number, number> = {};
        expenses.forEach(tx => {
            categoryTotals[tx.categoryId] = (categoryTotals[tx.categoryId] || 0) + tx.amount;
        });

        const data = Object.entries(categoryTotals)
            .map(([catId, amount]) => {
                const category = categories.find(c => c.id === Number(catId));
                return {
                    id: Number(catId),
                    name: category?.name || t(language, 'unknownCategory'),
                    color: category?.color || '#64748B',
                    amount,
                    percentage: 0
                };
            })
            .sort((a, b) => b.amount - a.amount);

        const total = data.reduce((sum, d) => sum + d.amount, 0);
        data.forEach(d => {
            d.percentage = total > 0 ? (d.amount / total) * 100 : 0;
        });

        return data;
    }, [transactions, categories, dateRange, language]);

    const total = chartData.reduce((sum, d) => sum + d.amount, 0);

    const generatePieSlices = () => {
        if (chartData.length === 0) return null;

        if (chartData.length === 1 || chartData[0].percentage >= 99.9) {
            return (
                <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill={chartData[0].color}
                    className="pie-slice"
                />
            );
        }

        let cumulativePercentage = 0;
        return chartData.map((segment, index) => {
            const startAngle = (cumulativePercentage / 100) * 360;
            cumulativePercentage += segment.percentage;
            const endAngle = (cumulativePercentage / 100) * 360;

            const startRad = (startAngle - 90) * (Math.PI / 180);
            const endRad = (endAngle - 90) * (Math.PI / 180);

            const x1 = 50 + 40 * Math.cos(startRad);
            const y1 = 50 + 40 * Math.sin(startRad);
            const x2 = 50 + 40 * Math.cos(endRad);
            const y2 = 50 + 40 * Math.sin(endRad);

            const largeArc = segment.percentage > 50 ? 1 : 0;
            const pathD = `M 50 50 L ${x1} ${y1} A 40 40 0 ${largeArc} 1 ${x2} ${y2} Z`;

            return (
                <path
                    key={index}
                    d={pathD}
                    fill={segment.color}
                    className="pie-slice"
                />
            );
        });
    };

    if (!transactions || !categories) {
        return <div className="skeleton" style={{ height: 200 }} aria-busy="true" />;
    }

    if (chartData.length === 0) {
        return (
            <section className="expense-pie-chart card">
                <h3><PieChart size={18} aria-hidden="true" /> {t(language, 'expenseBreakdown')}</h3>
                <p className="empty-message">{t(language, 'noExpensesInPeriod')}</p>
            </section>
        );
    }

    return (
        <section className="expense-pie-chart card">
            <div className="chart-header">
                <h3><PieChart size={18} aria-hidden="true" /> {t(language, 'expenseBreakdown')}</h3>
                <div className="chart-type-toggle">
                    <button
                        type="button"
                        className={viewMode === 'chart' ? 'active' : ''}
                        onClick={() => setViewMode('chart')}
                        title={t(language, 'pieChartView')}
                        aria-label={t(language, 'pieChartView')}
                        aria-pressed={viewMode === 'chart'}
                    >
                        <PieChart size={16} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className={viewMode === 'table' ? 'active' : ''}
                        onClick={() => setViewMode('table')}
                        title={t(language, 'tableView')}
                        aria-label={t(language, 'tableView')}
                        aria-pressed={viewMode === 'table'}
                    >
                        <Table size={16} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {viewMode === 'table' ? (
                <CategorySpendingTable />
            ) : (
                <>
                    <div className="pie-container">
                        <svg viewBox="0 0 100 100" className="pie-svg" role="img" aria-label={t(language, 'expenseBreakdown')}>
                            {generatePieSlices()}
                        </svg>
                        <div className="pie-center">
                            <span className="pie-total card-value">{formatCurrency(total)}</span>
                            <span className="pie-label">{t(language, 'total')}</span>
                        </div>
                    </div>

                    <ul className="pie-legend">
                        {chartData.slice(0, 6).map(item => (
                            <li key={item.id} className="legend-item">
                                <span className="legend-color" style={{ backgroundColor: item.color }} />
                                <span className="legend-name">{item.name}</span>
                                <span className="legend-value card-value">{item.percentage.toFixed(1)}%</span>
                            </li>
                        ))}
                        {chartData.length > 6 && (
                            <li className="legend-item">
                                <span className="legend-color" style={{ backgroundColor: '#64748B' }} />
                                <span className="legend-name">
                                    + {chartData.length - 6} {t(language, 'more').toLowerCase()}
                                </span>
                            </li>
                        )}
                    </ul>
                </>
            )}
        </section>
    );
}
