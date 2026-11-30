import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar } from 'react-chartjs-2';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { formatCurrency } from '../utils/currency';
import { t } from '../i18n/translations';
import { getChartTheme } from '../utils/chartTheme';
import { ChevronLeft, ChevronRight, BarChart3 } from 'lucide-react';

export default function CategoryComparison() {
    const { language, theme } = useStore();
    const chartTheme = getChartTheme(theme);
    const locale = language === 'id' ? 'id-ID' : 'en-US';
    const transactions = useLiveQuery(() => db.transactions.toArray());
    const categories = useLiveQuery(() => db.categories.toArray());

    const [monthOffset, setMonthOffset] = useState(0);

    const { chartData, months, categoryTotals } = useMemo(() => {
        if (!transactions || !categories) {
            return { chartData: null, months: [], categoryTotals: [] };
        }

        const now = new Date();
        const currentMonth = new Date(now.getFullYear(), now.getMonth() - monthOffset, 1);
        const prevMonth = new Date(now.getFullYear(), now.getMonth() - monthOffset - 1, 1);

        const formatMonth = (d: Date) => d.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
        const getMonthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

        const currentKey = getMonthKey(currentMonth);
        const prevKey = getMonthKey(prevMonth);

        const expenseCategories = categories.filter(c => c.type === 'expense' || c.type === 'both');
        const totals: Record<number, { current: number; prev: number }> = {};

        expenseCategories.forEach(cat => {
            totals[cat.id] = { current: 0, prev: 0 };
        });

        transactions
            .filter(tx => tx.type === 'expense')
            .forEach(tx => {
                if (tx.date.startsWith(currentKey)) {
                    if (totals[tx.categoryId]) totals[tx.categoryId].current += tx.amount;
                } else if (tx.date.startsWith(prevKey)) {
                    if (totals[tx.categoryId]) totals[tx.categoryId].prev += tx.amount;
                }
            });

        const sortedCategories = expenseCategories
            .filter(c => totals[c.id].current > 0 || totals[c.id].prev > 0)
            .sort((a, b) => totals[b.id].current - totals[a.id].current)
            .slice(0, 6);

        const labels = sortedCategories.map(c => c.name);
        const currentData = sortedCategories.map(c => totals[c.id].current);
        const prevData = sortedCategories.map(c => totals[c.id].prev);
        const colors = sortedCategories.map(c => c.color);

        return {
            chartData: {
                labels,
                datasets: [
                    {
                        label: formatMonth(currentMonth),
                        data: currentData,
                        backgroundColor: colors.map(c => c + 'dd'),
                        borderRadius: 6
                    },
                    {
                        label: formatMonth(prevMonth),
                        data: prevData,
                        backgroundColor: colors.map(c => c + '66'),
                        borderRadius: 6
                    }
                ]
            },
            months: [formatMonth(currentMonth), formatMonth(prevMonth)],
            categoryTotals: sortedCategories.map((c, i) => ({
                name: c.name,
                current: currentData[i],
                prev: prevData[i],
                change: prevData[i] > 0 ? ((currentData[i] - prevData[i]) / prevData[i]) * 100 : 0
            }))
        };
    }, [transactions, categories, monthOffset, locale]);

    if (!chartData) {
        return <div className="skeleton" style={{ height: 200 }} aria-busy="true" />;
    }

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'top' as const,
                labels: { color: chartTheme.textColor, font: { size: 11 } }
            },
            tooltip: {
                backgroundColor: chartTheme.tooltipBg,
                titleColor: chartTheme.tooltipTitleColor,
                bodyColor: chartTheme.tooltipBodyColor,
            }
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { color: chartTheme.textColor, font: { size: 10 } }
            },
            y: {
                grid: { color: chartTheme.gridColor },
                ticks: {
                    color: chartTheme.textColor,
                    callback: (value: string | number) => formatCurrency(Number(value))
                }
            }
        }
    };

    return (
        <section className="category-comparison">
            <div className="comparison-header">
                <h3><BarChart3 size={16} aria-hidden="true" /> {t(language, 'categoryComparison')}</h3>
                <div className="month-nav">
                    <button
                        type="button"
                        onClick={() => setMonthOffset(o => o + 1)}
                        title={t(language, 'previous')}
                        aria-label={t(language, 'previous')}
                    >
                        <ChevronLeft size={16} aria-hidden="true" />
                    </button>
                    <span>{months[0]} vs {months[1]}</span>
                    <button
                        type="button"
                        onClick={() => setMonthOffset(o => Math.max(0, o - 1))}
                        disabled={monthOffset === 0}
                        title={t(language, 'next')}
                        aria-label={t(language, 'next')}
                    >
                        <ChevronRight size={16} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {categoryTotals.length === 0 ? (
                <p className="empty-message">{t(language, 'noExpensesInPeriod')}</p>
            ) : (
                <>
                    <div className="chart-container" style={{ height: 200 }}>
                        <Bar data={chartData} options={options} />
                    </div>

                    <div className="comparison-details">
                        {categoryTotals.map((cat, i) => (
                            <div key={i} className="comparison-row">
                                <span className="cat-name">{cat.name}</span>
                                <span className={`change card-value ${cat.change > 0 ? 'up' : cat.change < 0 ? 'down' : ''}`}>
                                    {cat.change > 0 ? '+' : cat.change < 0 ? '-' : ''}
                                    {Math.abs(cat.change).toFixed(0)}%
                                </span>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}
