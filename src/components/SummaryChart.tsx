import { useMemo, useState } from 'react';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement } from 'chart.js';
import { Doughnut, Pie, Bar } from 'react-chartjs-2';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { PieChart, BarChart3, Table } from 'lucide-react';
import CategorySpendingTable from './CategorySpendingTable';
import { t } from '../i18n/translations';
import { getChartTheme } from '../utils/chartTheme';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

type ChartType = 'doughnut' | 'pie' | 'bar' | 'table';

export default function SummaryChart() {
    const transactions = useLiveQuery(() => db.transactions.toArray());
    const categories = useLiveQuery(() => db.categories.toArray());
    const { dateRange, language, theme } = useStore();
    const chartTheme = getChartTheme(theme);

    const [chartType, setChartType] = useState<ChartType>('doughnut');

    const data = useMemo(() => {
        if (!transactions || !categories) return null;

        const expenses = transactions.filter(
            tx => tx.type === 'expense' && tx.date >= dateRange.startDate && tx.date <= dateRange.endDate
        );

        const categoryTotals: Record<number, number> = {};
        expenses.forEach(tx => {
            categoryTotals[tx.categoryId] = (categoryTotals[tx.categoryId] || 0) + tx.amount;
        });

        const sortedCatIds = Object.keys(categoryTotals).sort(
            (a, b) => categoryTotals[parseInt(b)] - categoryTotals[parseInt(a)]
        );

        const labels = sortedCatIds.map(id => categories.find(c => c.id === parseInt(id))?.name || t(language, 'unknownCategory'));
        const values = sortedCatIds.map(id => categoryTotals[parseInt(id)]);
        const bgColors = sortedCatIds.map(id => categories.find(c => c.id === parseInt(id))?.color || '#64748B');

        return {
            labels,
            datasets: [
                {
                    data: values,
                    backgroundColor: bgColors,
                    borderWidth: 1,
                    borderRadius: chartType === 'bar' ? 6 : 0,
                },
            ],
        };
    }, [transactions, categories, dateRange, chartType, language]);

    if (!data || data.datasets[0].data.length === 0) {
        return (
            <div className="summary-chart chart-placeholder">
                <h3>{t(language, 'spendingBreakdown')}</h3>
                <p className="empty-message">{t(language, 'noTransactionsInPeriod')}</p>
            </div>
        );
    }

    const barOptions = {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y' as const,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: chartTheme.tooltipBg,
                titleColor: chartTheme.tooltipTitleColor,
                bodyColor: chartTheme.tooltipBodyColor,
            }
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { color: chartTheme.textColor }
            },
            y: {
                grid: { display: false },
                ticks: { color: chartTheme.textColor, font: { size: 11 } }
            }
        }
    };

    const pieOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                labels: { color: chartTheme.textColor }
            },
            tooltip: {
                backgroundColor: chartTheme.tooltipBg,
                titleColor: chartTheme.tooltipTitleColor,
                bodyColor: chartTheme.tooltipBodyColor,
            }
        }
    };

    const totalSum = data.datasets[0].data.reduce((a, b) => a + b, 0);
    const heavyPct = totalSum > 0 ? Math.round((data.datasets[0].data[0] / totalSum) * 100) : 0;

    return (
        <section className="summary-chart">
            <div className="chart-header">
                <h3>{t(language, 'spendingBreakdown')}</h3>
                <div className="chart-type-toggle">
                    <button
                        type="button"
                        className={chartType === 'doughnut' || chartType === 'pie' ? 'active' : ''}
                        onClick={() => setChartType(chartType === 'doughnut' ? 'pie' : 'doughnut')}
                        title={t(language, 'pieChartView')}
                        aria-label={t(language, 'pieChartView')}
                        aria-pressed={chartType === 'doughnut' || chartType === 'pie'}
                    >
                        <PieChart size={16} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className={chartType === 'bar' ? 'active' : ''}
                        onClick={() => setChartType('bar')}
                        title={t(language, 'barChartView')}
                        aria-label={t(language, 'barChartView')}
                        aria-pressed={chartType === 'bar'}
                    >
                        <BarChart3 size={16} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className={chartType === 'table' ? 'active' : ''}
                        onClick={() => setChartType('table')}
                        title={t(language, 'tableView')}
                        aria-label={t(language, 'tableView')}
                        aria-pressed={chartType === 'table'}
                    >
                        <Table size={16} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {chartType === 'table' ? (
                <CategorySpendingTable />
            ) : (
                <>
                    <div className="chart-container" style={{ height: chartType === 'bar' ? 200 : 'auto' }}>
                        {chartType === 'doughnut' && <Doughnut data={data} options={pieOptions} />}
                        {chartType === 'pie' && <Pie data={data} options={pieOptions} />}
                        {chartType === 'bar' && <Bar data={data} options={barOptions} />}
                    </div>
                    <div className="heavy-spot-alert">
                        <strong>{t(language, 'heavySpot')}:</strong> {data.labels[0]} ({heavyPct}%)
                    </div>
                </>
            )}
        </section>
    );
}
