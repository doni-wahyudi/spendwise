import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { FileText, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { formatCurrency } from '../utils/currency';
import { t } from '../i18n/translations';
import { useStore } from '../store/useStore';

type ReportPeriod = 'monthly' | 'yearly';

interface MonthData {
    month: string;
    income: number;
    expense: number;
    balance: number;
    categories: Record<number, number>;
}

export default function Reports() {
    const { language } = useStore();
    const { setActiveTab } = useStore();
    const [period, setPeriod] = useState<ReportPeriod>('monthly');
    const [expandedMonth, setExpandedMonth] = useState<string | null>(null);

    const transactions = useLiveQuery(() => db.transactions.toArray());
    const categories = useLiveQuery(() => db.categories.toArray());

    const reportData = useMemo(() => {
        if (!transactions) return [];

        const dataMap: Record<string, MonthData> = {};

        transactions.forEach(tx => {
            const key = period === 'monthly'
                ? tx.date.substring(0, 7)
                : tx.date.substring(0, 4);

            if (!dataMap[key]) {
                dataMap[key] = {
                    month: key,
                    income: 0,
                    expense: 0,
                    balance: 0,
                    categories: {}
                };
            }

            if (tx.type === 'income') {
                dataMap[key].income += tx.amount;
            } else {
                dataMap[key].expense += tx.amount;
                dataMap[key].categories[tx.categoryId] =
                    (dataMap[key].categories[tx.categoryId] || 0) + tx.amount;
            }
            dataMap[key].balance = dataMap[key].income - dataMap[key].expense;
        });

        return Object.values(dataMap).sort((a, b) => b.month.localeCompare(a.month));
    }, [transactions, period]);

    const formatPeriodLabel = (key: string) => {
        if (period === 'yearly') {
            return key;
        }
        const [year, month] = key.split('-');
        const date = new Date(parseInt(year), parseInt(month) - 1);
        return date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    };

    const getCategoryName = (id: number) => {
        return categories?.find(c => c.id === id)?.name || 'Unknown';
    };

    const getCategoryColor = (id: number) => {
        return categories?.find(c => c.id === id)?.color || '#6366f1';
    };

    // Summary totals
    const totals = useMemo(() => {
        return reportData.reduce((acc, item) => ({
            income: acc.income + item.income,
            expense: acc.expense + item.expense,
            balance: acc.balance + item.balance
        }), { income: 0, expense: 0, balance: 0 });
    }, [reportData]);

    if (!transactions || !categories) {
        return (
            <section className="settings-section" aria-busy="true">
                <h3><FileText size={18} aria-hidden="true" /> {t(language, 'reports')}</h3>
                <div className="skeleton" style={{ height: 200 }} />
            </section>
        );
    }

    return (
        <section className="settings-section reports-section">
            <div className="section-header">
                <h3>
                    <FileText size={18} aria-hidden="true" />
                    {t(language, 'reportsSnapshot')}
                </h3>
                <div className="section-header-actions">
                    <div className="period-toggle">
                        <button
                            type="button"
                            className={period === 'monthly' ? 'active' : ''}
                            onClick={() => setPeriod('monthly')}
                        >
                            {t(language, 'monthly')}
                        </button>
                        <button
                            type="button"
                            className={period === 'yearly' ? 'active' : ''}
                            onClick={() => setPeriod('yearly')}
                        >
                            {t(language, 'yearly')}
                        </button>
                    </div>
                    <button
                        type="button"
                        className="open-full-report-action-btn"
                        onClick={() => setActiveTab('reports')}
                    >
                        {t(language, 'fullReport')} <ExternalLink size={13} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {/* Summary Card */}
            <div className="report-summary">
                <div className="summary-item">
                    <span className="label">{t(language, 'totalIncome')}</span>
                    <span className="value income">+{formatCurrency(totals.income)}</span>
                </div>
                <div className="summary-item">
                    <span className="label">{t(language, 'totalExpense')}</span>
                    <span className="value expense">-{formatCurrency(totals.expense)}</span>
                </div>
                <div className="summary-item">
                    <span className="label">{t(language, 'netBalance')}</span>
                    <span className={`value ${totals.balance >= 0 ? 'income' : 'expense'}`}>
                        {formatCurrency(totals.balance)}
                    </span>
                </div>
            </div>

            {/* Period List */}
            {reportData.length === 0 ? (
                <p className="empty-message">{t(language, 'noData')}</p>
            ) : (
                <ul className="report-list">
                    {reportData.map(item => (
                        <li key={item.month} className="report-item">
                            <button
                                type="button"
                                className="report-header"
                                aria-expanded={expandedMonth === item.month}
                                onClick={() => setExpandedMonth(
                                    expandedMonth === item.month ? null : item.month
                                )}
                            >
                                <span className="period-label">{formatPeriodLabel(item.month)}</span>
                                <div className="report-amounts">
                                    <span className="income card-value">+{formatCurrency(item.income)}</span>
                                    <span className="expense card-value">-{formatCurrency(item.expense)}</span>
                                    {expandedMonth === item.month ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
                                </div>
                            </button>

                            {expandedMonth === item.month && (
                                <div className="report-detail">
                                    <h4>{t(language, 'topExpenses')}</h4>
                                    {Object.entries(item.categories)
                                        .sort(([, a], [, b]) => b - a)
                                        .slice(0, 5)
                                        .map(([catId, amount]) => (
                                            <div key={catId} className="category-row">
                                                <span
                                                    className="cat-dot"
                                                    style={{ backgroundColor: getCategoryColor(parseInt(catId)) }}
                                                />
                                                <span className="cat-name">{getCategoryName(parseInt(catId))}</span>
                                                <span className="cat-amount">{formatCurrency(amount)}</span>
                                            </div>
                                        ))
                                    }
                                    {Object.keys(item.categories).length === 0 && (
                                        <p className="empty-message">No expenses this period.</p>
                                    )}
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
