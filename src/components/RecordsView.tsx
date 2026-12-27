import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { formatCurrency } from '../utils/currency';
import { formatLocalDate } from '../utils/dateUtils';
import { Pencil, Copy, ChevronLeft, ChevronRight, CheckSquare, Square, Trash2, Tag, FolderEdit, X } from 'lucide-react';
import SearchFilter from './SearchFilter';
import { t } from '../i18n/translations';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

export default function RecordsView() {
    const { deleteTransaction, setEditingTransaction, addTransaction, searchFilter, clearSearchFilter, language } = useStore();
    const { addToast } = useToast();
    const isId = language === 'id';
    const locale = isId ? 'id-ID' : 'en-US';
    const [period, setPeriod] = useState<Period>('daily');
    const [currentDate, setCurrentDate] = useState(new Date());

    // Bulk action state
    const [selectMode, setSelectMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [bulkAction, setBulkAction] = useState<'none' | 'category' | 'tag'>('none');
    const [bulkCategoryId, setBulkCategoryId] = useState('');
    const [bulkTagInput, setBulkTagInput] = useState('');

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
            case 'weekly': {
                const dayOfWeek = d.getDay();
                const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
                start = new Date(d.getFullYear(), d.getMonth(), diff);
                end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
                lbl = `${start.toLocaleDateString(locale, { day: 'numeric', month: 'short' })} - ${end.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}`;
                break;
            }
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
    }, [currentDate, period, locale]);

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
                <div className="records-list-header">
                    <h3>{t(language, 'transactions')} ({filteredTransactions.length})</h3>
                    {filteredTransactions.length > 0 && (
                        <button
                            type="button"
                            className={`bulk-mode-toggle ${selectMode ? 'active' : ''}`}
                            onClick={() => {
                                setSelectMode(prev => !prev);
                                setSelectedIds(new Set());
                                setBulkAction('none');
                            }}
                        >
                            {selectMode ? <X size={14} aria-hidden="true" /> : <CheckSquare size={14} aria-hidden="true" />}
                            <span>{selectMode ? (isId ? 'Selesai' : 'Done') : (isId ? 'Pilih' : 'Select')}</span>
                        </button>
                    )}
                </div>

                {selectMode && filteredTransactions.length > 0 && (
                    <div className="bulk-toolbar">
                        <div className="bulk-toolbar-top">
                            <button
                                type="button"
                                className="bulk-select-all-btn"
                                onClick={() => {
                                    if (selectedIds.size === filteredTransactions.length) {
                                        setSelectedIds(new Set());
                                    } else {
                                        setSelectedIds(new Set(filteredTransactions.map(tx => tx.id)));
                                    }
                                }}
                            >
                                {selectedIds.size === filteredTransactions.length
                                    ? (isId ? 'Batal Pilih Semua' : 'Deselect All')
                                    : (isId ? `Pilih Semua (${filteredTransactions.length})` : `Select All (${filteredTransactions.length})`)}
                            </button>
                            <span className="bulk-selected-count">
                                {selectedIds.size} {isId ? 'dipilih' : 'selected'}
                            </span>
                        </div>

                        {selectedIds.size > 0 && (
                            <div className="bulk-toolbar-actions">
                                <button
                                    type="button"
                                    className={`bulk-act-btn ${bulkAction === 'category' ? 'active' : ''}`}
                                    onClick={() => setBulkAction(prev => prev === 'category' ? 'none' : 'category')}
                                >
                                    <FolderEdit size={14} aria-hidden="true" />
                                    <span>{isId ? 'Kategori' : 'Category'}</span>
                                </button>
                                <button
                                    type="button"
                                    className={`bulk-act-btn ${bulkAction === 'tag' ? 'active' : ''}`}
                                    onClick={() => setBulkAction(prev => prev === 'tag' ? 'none' : 'tag')}
                                >
                                    <Tag size={14} aria-hidden="true" />
                                    <span>{isId ? '+ Tag' : '+ Tag'}</span>
                                </button>
                                <button
                                    type="button"
                                    className="bulk-act-btn danger"
                                    onClick={async () => {
                                        const count = selectedIds.size;
                                        if (!confirm(isId ? `Hapus ${count} transaksi terpilih?` : `Delete ${count} selected transactions?`)) {
                                            return;
                                        }
                                        for (const id of selectedIds) {
                                            await deleteTransaction(id);
                                        }
                                        setSelectedIds(new Set());
                                        setSelectMode(false);
                                        addToast(isId ? `${count} transaksi dihapus` : `Deleted ${count} transactions`, 'info');
                                    }}
                                >
                                    <Trash2 size={14} aria-hidden="true" />
                                    <span>{isId ? 'Hapus' : 'Delete'}</span>
                                </button>
                            </div>
                        )}

                        {selectedIds.size > 0 && bulkAction === 'category' && (
                            <div className="bulk-inline-input">
                                <select
                                    value={bulkCategoryId}
                                    onChange={e => setBulkCategoryId(e.target.value)}
                                >
                                    <option value="">{isId ? 'Pilih kategori baru...' : 'Choose new category...'}</option>
                                    {categories.map(c => (
                                        <option key={c.id} value={c.id}>{c.name} ({c.type})</option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    className="bulk-apply-btn"
                                    disabled={!bulkCategoryId}
                                    onClick={async () => {
                                        const targetCatId = parseInt(bulkCategoryId, 10);
                                        if (!targetCatId) return;
                                        const count = selectedIds.size;
                                        for (const id of selectedIds) {
                                            await db.transactions.update(id, { categoryId: targetCatId });
                                        }
                                        setBulkAction('none');
                                        setBulkCategoryId('');
                                        setSelectedIds(new Set());
                                        setSelectMode(false);
                                        addToast(isId ? `Kategori diperbarui untuk ${count} transaksi` : `Updated category for ${count} transactions`, 'success');
                                    }}
                                >
                                    {isId ? 'Terapkan' : 'Apply'}
                                </button>
                            </div>
                        )}

                        {selectedIds.size > 0 && bulkAction === 'tag' && (
                            <div className="bulk-inline-input">
                                <input
                                    type="text"
                                    placeholder={isId ? 'Nama tag (tanpa #)...' : 'Tag name (without #)...'}
                                    value={bulkTagInput}
                                    onChange={e => setBulkTagInput(e.target.value)}
                                />
                                <button
                                    type="button"
                                    className="bulk-apply-btn"
                                    disabled={!bulkTagInput.trim()}
                                    onClick={async () => {
                                        const cleanTag = bulkTagInput.trim().replace(/^#/, '');
                                        if (!cleanTag) return;
                                        const existingTag = await db.tags.where('name').equals(cleanTag).first();
                                        if (!existingTag) {
                                            await db.tags.add({ name: cleanTag, createdAt: Date.now() }).catch(() => undefined);
                                        }
                                        const count = selectedIds.size;
                                        for (const id of selectedIds) {
                                            const tx = await db.transactions.get(id);
                                            if (!tx) continue;
                                            const nextTags = Array.from(new Set([...(tx.tags || []), cleanTag]));
                                            await db.transactions.update(id, { tags: nextTags });
                                        }
                                        setBulkAction('none');
                                        setBulkTagInput('');
                                        setSelectedIds(new Set());
                                        setSelectMode(false);
                                        addToast(isId ? `Tag #${cleanTag} ditambahkan ke ${count} transaksi` : `Added #${cleanTag} to ${count} transactions`, 'success');
                                    }}
                                >
                                    {isId ? 'Terapkan' : 'Apply'}
                                </button>
                            </div>
                        )}
                    </div>
                )}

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
                                const isSelected = selectedIds.has(tx.id);
                                return (
                                    <li
                                        key={tx.id}
                                        className={`record-item ${selectMode && isSelected ? 'bulk-selected' : ''}`}
                                        onClick={selectMode ? () => {
                                            setSelectedIds(prev => {
                                                const next = new Set(prev);
                                                if (next.has(tx.id)) next.delete(tx.id);
                                                else next.add(tx.id);
                                                return next;
                                            });
                                        } : undefined}
                                    >
                                        <div className="record-main">
                                            {selectMode && (
                                                <span className="bulk-checkbox" aria-hidden="true">
                                                    {isSelected ? <CheckSquare size={18} /> : <Square size={18} />}
                                                </span>
                                            )}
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
                                        {!selectMode && (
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
                                        )}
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
