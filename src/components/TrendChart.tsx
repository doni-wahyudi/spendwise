import { useMemo } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Title, Tooltip, Legend } from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { t } from '../i18n/translations';
import { getChartTheme } from '../utils/chartTheme';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Title, Tooltip, Legend);

export default function TrendChart() {
    const transactions = useLiveQuery(() => db.transactions.toArray());
    const { dateRange, language, theme } = useStore();
    const chartTheme = getChartTheme(theme);
    const locale = language === 'id' ? 'id-ID' : 'en-US';

    const chartData = useMemo(() => {
        if (!transactions) return null;

        const filtered = transactions.filter(
            tx => tx.date >= dateRange.startDate && tx.date <= dateRange.endDate
        );

        const monthlyData: Record<string, { income: number; expense: number }> = {};

        filtered.forEach(tx => {
            const month = tx.date.substring(0, 7);
            if (!monthlyData[month]) {
                monthlyData[month] = { income: 0, expense: 0 };
            }
            if (tx.type === 'income') {
                monthlyData[month].income += tx.amount;
            } else {
                monthlyData[month].expense += tx.amount;
            }
        });

        const sortedMonths = Object.keys(monthlyData).sort();

        const labels = sortedMonths.map(m => {
            const [year, month] = m.split('-');
            const date = new Date(parseInt(year), parseInt(month) - 1);
            return date.toLocaleDateString(locale, { month: 'short', year: '2-digit' });
        });

        const incomeData = sortedMonths.map(m => monthlyData[m].income);
        const expenseData = sortedMonths.map(m => monthlyData[m].expense);
        const balanceData = sortedMonths.map(m => monthlyData[m].income - monthlyData[m].expense);

        return { labels, incomeData, expenseData, balanceData, sortedMonths };
    }, [transactions, dateRange, locale]);

    if (!chartData || chartData.sortedMonths.length === 0) {
        return null;
    }

    const barData = {
        labels: chartData.labels,
        datasets: [
            {
                label: t(language, 'income'),
                data: chartData.incomeData,
                backgroundColor: chartTheme.incomeSoft,
                borderRadius: 4,
            },
            {
                label: t(language, 'expense'),
                data: chartData.expenseData,
                backgroundColor: chartTheme.expenseSoft,
                borderRadius: 4,
            },
        ],
    };

    const lineData = {
        labels: chartData.labels,
        datasets: [
            {
                label: t(language, 'balanceTrend'),
                data: chartData.balanceData,
                borderColor: chartTheme.accent,
                backgroundColor: chartTheme.accentSoft,
                fill: true,
                tension: 0.35,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'top' as const,
                labels: {
                    color: chartTheme.textColor,
                    boxWidth: 12,
                }
            },
            tooltip: {
                backgroundColor: chartTheme.tooltipBg,
                titleColor: chartTheme.tooltipTitleColor,
                bodyColor: chartTheme.tooltipBodyColor,
            }
        },
        scales: {
            x: {
                ticks: { color: chartTheme.textColor },
                grid: { color: chartTheme.gridColor },
            },
            y: {
                ticks: {
                    color: chartTheme.textColor,
                    callback: function (value: string | number) {
                        const num = typeof value === 'number' ? value : parseFloat(value);
                        if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
                        if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
                        return value;
                    }
                },
                grid: { color: chartTheme.gridColor },
            },
        },
    };

    return (
        <section className="trend-charts">
            <div className="chart-section">
                <h3>{t(language, 'incomeVsExpense')}</h3>
                <div className="chart-wrapper">
                    <Bar data={barData} options={options} />
                </div>
            </div>

            <div className="chart-section">
                <h3>{t(language, 'balanceTrend')}</h3>
                <div className="chart-wrapper">
                    <Line data={lineData} options={options} />
                </div>
            </div>
        </section>
    );
}
