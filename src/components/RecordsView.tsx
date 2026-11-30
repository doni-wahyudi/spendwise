import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { formatCurrency } from '../utils/currency';
import { formatLocalDate } from '../utils/dateUtils';
import { Pencil, Copy, ChevronLeft, ChevronRight } from 'lucide-react';
import SearchFilter from './SearchFilter';
import { t } from '../i18n/translations';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

export default function RecordsView() {
    const { deleteTransaction, setEditingTransaction, addTransaction, searchFilter, clearSearchFilter, language } = useStore();
    const locale = language === 'id' ? 'id-ID' : 'en-US';
    const [period, setPeriod] = useState<Period>('daily');
    const [currentDate, setCurrentDate] = useState(new Date());

    const transactions = useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray());
    const categories = useLiveQuery(() => db.categories.toArray());

    const getCategory = (id: number) => categories?.find(c => c.id === id);

    // Calculate date range based on period
    const { startDate, endDate, label } = useMemo(() => {
        const d = new Date(currentDate);
        let start: Date, end: Date, lbl: string;

        switch (period) {
            case 'daily':
                start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                end = new Date(d.getFullYear(), d.getMonth(), d.getDate());
                lbl = d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
                break;
            case 'weekly':
                const dayOfWeek = d.getDay();
                const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
                start = new Date(d.getFullYear(), d.getMonth(), diff);
                end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
                lbl = `${start.toLocaleDateString(locale, { day: 'numeric', month: 'short' })} - ${end.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}`;
                break;
            case 'monthly':
                start = new Date(d.getFullYear(), d.getMonth(), 1);
                end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
                lbl = d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
                break;
            case 'yearly':
                start = new Date(d.getFullYear(), 0, 1);
                end = new Date(d.getFullYear(), 11, 31);
                lbl = d.getFullYear().toString();
                break;
        }

        return {
            startDate: formatLocalDate(start),
            endDate: formatLocalDate(end),
            label: lbl
        };
    }, [currentDate, period]);

    // Filter transactions by period AND search filter
    const filteredTransactions = useMemo(() => {
        if (!transactions) return [];
        let result = transactions.filter(tx => tx.date >= startDate && tx.date <= endDate);

        // Text search
        if (searchFilter.searchText) {
            const searchLower = searchFilter.searchText.toLowerCase().trim();
            result = result.filter(tx => {
                const noteMatch = tx.note?.toLowerCase().includes(searchLower);
                const catName = categories?.find(c => c.id === tx.categoryId)?.name.toLowerCase();
                const catMatch = catName?.includes(searchLower);
                const tagMatch = tx.tags?.some(t => t.toLowerCase().includes(searchLower));
                const amountMatch = tx.amount.toString().includes(searchLower);
                return noteMatch || catMatch || tagMatch || amountMatch;
            });
        }

        // Category filter
        if (searchFilter.categoryId) {
            result = result.filter(tx => tx.categoryId === searchFilter.categoryId);
        }

        // Type filter
        if (searchFilter.type !== 'all') {
            result = result.filter(tx => tx.type === searchFilter.type);
        }

        // Tag filter
        if (searchFilter.tag) {
            result = result.filter(tx => tx.tags?.includes(searchFilter.tag!));
        }

        return result;
    }, [transactions, startDate, endDate, searchFilter, categories]);

    // Calculate totals
    const totals = useMemo(() => {
        return filteredTransactions.reduce((acc, tx) => {
            if (tx.type === 'income') acc.income += tx.amount;
            else acc.expense += tx.amount;
            return acc;
        }, { income: 0, expense: 0 });
    }, [filteredTransactions]);

    // Navigation functions
    const navigate = (direction: number) => {
        const d = new Date(currentDate);
        switch (period) {
            case 'daily':
                d.setDate(d.getDate() + direction);
                break;
            case 'weekly':
                d.setDate(d.getDate() + (direction * 7));
                break;
            case 'monthly':
                d.setMonth(d.getMonth() + direction);
                break;
            case 'yearly':
                d.setFullYear(d.getFullYear() + direction);
                break;
        }
        setCurrentDate(d);
    };

    const goToToday = () => setCurrentDate(new Date());

    const handleEdit = (tx: typeof filteredTransactions[0]) => {
        setEditingTransaction(tx);
        // Modal will open via useEffect in App.tsx, stay on records view
    };

    const handleDuplicate = async (tx: typeof filteredTransactions[0]) => {
        await addTransaction({
            type: tx.type,
            amount: tx.amount,
            categoryId: tx.categoryId,
            accountId: tx.accountId,
            date: formatLocalDate(new Date()),
            note: tx.note,
            tags: tx.tags
        });
    };

    const handleDelete = (id: number) => {
        if (confirm(t(language, 'deleteThisTransaction'))) {
            deleteTransaction(id);
        }
    };

    const hasActiveSearch = Boolean(
        searchFilter.searchText ||
        searchFilter.categoryId ||
        searchFilter.type !== 'all' ||
        searchFilter.tag
    );

    if (!transactions || !categories) {
        return (
            <div className="records-view" aria-busy="true">
                <div className="screen-header">
                    <div className="screen-header-text">
                        <h2 className="screen-title">{t(language, 'records')}</h2>
                        <p className="screen-subtitle">{t(language, 'recordsSubtitle')}</p>
                    </div>
                </div>
                <div className="skeleton" style={{ height: 200 }} />
            </div>
        );
    }

    return (
        <div className="records-view">
            <div className="screen-header">
                <div className="screen-header-text">
                    <h2 className="screen-title">{t(language, 'records')}</h2>
                    <p className="screen-subtitle">{t(language, 'recordsSubtitle')}</p>
                </div>
            </div>

            <div className="period-selector" role="group" aria-label={t(language, 'customPeriod')}>
                {(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map(p => (
                    <button
                        key={p}
                        type="button"
                        className={period === p ? 'active' : ''}
                        aria-pressed={period === p}
                        onClick={() => setPeriod(p)}
                    >
                        {t(language, p as 'daily' | 'weekly' | 'monthly' | 'yearly')}
                    </button>
                ))}
            </div>

            <div className="period-nav">
                <button
                    type="button"
                    onClick={() => navigate(-1)}
                    className="nav-arrow"
                    title={t(language, 'previous')}
                    aria-label={t(language, 'previous')}
                >
                    <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <div className="period-info">
                    <span className="period-label">{label}</span>
                    <button type="button" onClick={goToToday} className="today-btn">{t(language, 'today')}</button>
                </div>
                <button
                    type="button"
                    onClick={() => navigate(1)}
                    className="nav-arrow"
                    title={t(language, 'next')}
                    aria-label={t(language, 'next')}
                >
                    <ChevronRight size={20} aria-hidden="true" />
                </button>
            </div>

            <div className="period-summary">
                <div className="summary-item income">
                    <span className="label">{t(language, 'income')}</span>
                    <span className="value">+{formatCurrency(totals.income)}</span>
                </div>
                <div className="summary-item expense">
                    <span className="label">{t(language, 'expense')}</span>
                    <span className="value">-{formatCurrency(totals.expense)}</span>
                </div>
                <div className="summary-item balance">
                    <span className="label">{t(language, 'balance')}</span>
                    <span className={`value ${totals.income - totals.expense >= 0 ? 'positive' : 'negative'}`}>
                        {formatCurrency(totals.income - totals.expense)}
                    </span>
                </div>
            </div>

            <div className="records-list">
                <h3>{t(language, 'transactions')} ({filteredTransactions.length})</h3>
                <SearchFilter />
                {filteredTransactions.length === 0 ? (
                    <div className="empty-state">
                        <p className="empty-message">
                            {hasActiveSearch
                                ? t(language, 'noFilteredTransactions')
                                : t(language, 'noTransactionsInPeriod')}
                        </p>
                        {hasActiveSearch && (
                            <button type="button" className="empty-state-cta" onClick={clearSearchFilter}>
                                {t(language, 'clearFilters')}
                            </button>
                        )}
                    </div>
                ) : (
                    <div className={`scrollable-records ${(period === 'monthly' || period === 'yearly') && filteredTransactions.length > 8 ? 'scrollable' : ''}`}>
                        <ul>
                            {filteredTransactions.map(tx => {
                                const cat = getCategory(tx.categoryId);
                                return (
                                    <li key={tx.id} className="record-item">
                                        <div className="record-main">
                                            <span
                                                className="cat-dot"
                                                style={{ backgroundColor: cat?.color || '#2563EB' }}
                                            />
                                            <div className="record-details">
                                                <span className="record-category">{cat?.name || t(language, 'unknownCategory')}</span>
                                                <span className="record-date">{tx.date}</span>
                                                {tx.note && <span className="record-note">{tx.note}</span>}
                                                {tx.tags && tx.tags.length > 0 && (
                                                    <div className="record-tags">
                                                        {tx.tags.map(tag => (
                                                            <span key={tag} className="tag-badge">#{tag}</span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <span className={`record-amount ${tx.type}`}>
                                                {tx.type === 'income' ? '+' : '-'}{formatCurrency(tx.amount)}
                                            </span>
                                        </div>
                                        <div className="record-actions">
                                            <button
                                                type="button"
                                                onClick={() => handleDuplicate(tx)}
                                                title={t(language, 'duplicate')}
                                                aria-label={t(language, 'duplicate')}
                                            >
                                                <Copy size={14} aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleEdit(tx)}
                                                title={t(language, 'edit')}
                                                aria-label={t(language, 'edit')}
                                            >
                                                <Pencil size={14} aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(tx.id)}
                                                className="delete-btn"
                                                title={t(language, 'delete')}
                                                aria-label={t(language, 'delete')}
                                            >
                                                ×
                                            </button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                )}
            </div>
        </div>
    );
}
