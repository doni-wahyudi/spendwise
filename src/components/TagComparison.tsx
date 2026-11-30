import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { formatCurrency } from '../utils/currency';
import { t } from '../i18n/translations';
import { getChartTheme } from '../utils/chartTheme';
import { Tag, ChevronLeft, ChevronRight } from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Title,
    Tooltip,
    Legend
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

export default function TagComparison() {
    const { language, theme } = useStore();
    const chartTheme = getChartTheme(theme);
    const locale = language === 'id' ? 'id-ID' : 'en-US';
    const transactions = useLiveQuery(() => db.transactions.toArray());
    const [monthOffset, setMonthOffset] = useState(0);

    const { chartData, months, tagTotals } = useMemo(() => {
        if (!transactions) {
            return { chartData: null, months: [], tagTotals: [] };
        }

        const now = new Date();
        const currentMonth = new Date(now.getFullYear(), now.getMonth() - monthOffset, 1);
        const prevMonth = new Date(now.getFullYear(), now.getMonth() - monthOffset - 1, 1);

        const formatMonth = (d: Date) => d.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
        const getMonthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

        const currentKey = getMonthKey(currentMonth);
        const prevKey = getMonthKey(prevMonth);

        const totals: Record<string, { current: number; prev: number; count: number }> = {};

        transactions
            .filter(tx => tx.type === 'expense' && tx.tags && tx.tags.length > 0)
            .forEach(tx => {
                tx.tags!.forEach(tag => {
                    if (!totals[tag]) {
                        totals[tag] = { current: 0, prev: 0, count: 0 };
                    }
                    if (tx.date.startsWith(currentKey)) {
                        totals[tag].current += tx.amount;
                        totals[tag].count++;
                    } else if (tx.date.startsWith(prevKey)) {
                        totals[tag].prev += tx.amount;
                    }
                });
            });

        const sortedTags = Object.entries(totals)
            .filter(([_, data]) => data.current > 0 || data.prev > 0)
            .sort((a, b) => b[1].current - a[1].current)
            .slice(0, 6);

        const labels = sortedTags.map(([tag]) => `#${tag}`);
        const currentData = sortedTags.map(([_, data]) => data.current);
        const prevData = sortedTags.map(([_, data]) => data.prev);
        const colors = chartTheme.series;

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
            tagTotals: sortedTags.map(([tag, data]) => ({
                tag,
                current: data.current,
                prev: data.prev,
                count: data.count,
                change: data.prev > 0 ? ((data.current - data.prev) / data.prev) * 100 : 0
            }))
        };
    }, [transactions, monthOffset, locale, chartTheme.series]);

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
        <section className="card tag-comparison">
            <div className="comparison-header">
                <h3><Tag size={16} aria-hidden="true" /> {t(language, 'tagComparison')}</h3>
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

            {tagTotals.length === 0 ? (
                <p className="empty-message">{t(language, 'noTaggedExpenses')}</p>
            ) : (
                <>
                    <div className="chart-container" style={{ height: 200 }}>
                        <Bar data={chartData} options={options} />
                    </div>

                    <div className="comparison-details">
                        {tagTotals.map((tag, i) => (
                            <div key={i} className="comparison-row">
                                <span className="cat-name">#{tag.tag}</span>
                                <span className={`change card-value ${tag.change > 0 ? 'up' : tag.change < 0 ? 'down' : ''}`}>
                                    {tag.change > 0 ? '+' : tag.change < 0 ? '-' : ''}
                                    {Math.abs(tag.change).toFixed(0)}%
                                </span>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}
