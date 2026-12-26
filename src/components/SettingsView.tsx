import { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Category } from '../db/db';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { Download, Plus, Trash2, Pencil, X, Calendar, AlertTriangle, Palette, Database, SlidersHorizontal, FolderOpen, ChevronUp, ChevronDown, Eye, EyeOff, Cloud, Camera, RefreshCw } from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { formatCurrency, formatNumber, parseFormattedNumber } from '../utils/currency';
import { formatLocalDate } from '../utils/dateUtils';
import RecurringManager from './RecurringManager';
import ThemeToggle from './ThemeToggle';
import DataImport from './DataImport';
import Reports from './Reports';
import LanguageToggle from './LanguageToggle';
import SavingsGoals from './SavingsGoals';
import BillReminders from './BillReminders';
import QuickTemplates from './QuickTemplates';
import SplitTransaction from './SplitTransaction';
import CurrencyConverter from './CurrencyConverter';
import HapticToggle from './HapticToggle';
import CloudBackup from './CloudBackup';
import TagManager from './TagManager';
import InstallApp from './InstallApp';
import { seedDatabase } from '../db/seed';
import { seedAccounts } from '../db/seedAccounts';
import { t } from '../i18n/translations';

type SettingsTab = 'appearance' | 'features' | 'data' | 'categories';

const PRESET_COLORS = [
    '#6366f1', '#8b5cf6', '#ec4899', '#ef4444',
    '#f59e0b', '#10b981', '#14b8a6', '#3b82f6', '#64748b'
];

interface SettingsViewProps {
    initialTab?: SettingsTab;
}

export default function SettingsView({ initialTab = 'appearance' }: SettingsViewProps) {
    const { addCategory, language } = useStore();
    const { addToast } = useToast();
    const categories = useLiveQuery(() => db.categories.toArray());
    const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

    // New category form state
    const [showNewCategory, setShowNewCategory] = useState(false);
    const [newName, setNewName] = useState('');
    const [newType, setNewType] = useState<'income' | 'expense'>('expense');
    const [newColor, setNewColor] = useState('#6366f1');

    const [showHiddenCategories, setShowHiddenCategories] = useState(false);

    // Auto-restore default categories if database is empty
    useEffect(() => {
        if (categories && categories.length === 0) {
            seedDatabase();
        }
    }, [categories]);

    // Edit category state
    const [editingCategory, setEditingCategory] = useState<Category | null>(null);
    const [editName, setEditName] = useState('');
    const [editType, setEditType] = useState<'income' | 'expense' | 'both'>('expense');
    const [editColor, setEditColor] = useState('#6366f1');
    const [editBudget, setEditBudget] = useState('');
    const [editHidden, setEditHidden] = useState(false);

    // Budget inline editing state
    const [editingBudget, setEditingBudget] = useState<number | null>(null);
    const [budgetValue, setBudgetValue] = useState('');

    const handleAddCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newName.trim()) return;

        try {
            const nextOrder = categories?.length || 0;
            await addCategory({
                name: newName.trim(),
                type: newType,
                color: newColor,
                isDefault: false,
                order: nextOrder,
                isHidden: false
            });

            setNewName('');
            setNewColor('#6366f1');
            setShowNewCategory(false);
            addToast(t(language, 'add') + ' ' + t(language, 'categories') + ' ✓', 'success');
        } catch (err) {
            console.error('Failed to add category:', err);
            addToast(language === 'id' ? 'Gagal menambahkan kategori' : 'Failed to add category', 'error');
        }
    };

    const handleStartEditCategory = (cat: Category) => {
        setEditingCategory(cat);
        setEditName(cat.name);
        setEditType(cat.type);
        setEditColor(cat.color || '#6366f1');
        setEditBudget(cat.budgetLimit ? formatNumber(cat.budgetLimit.toString()) : '');
        setEditHidden(cat.isHidden || false);
    };

    const handleSaveEditCategory = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingCategory || !editName.trim()) return;

        const budgetLimit = editType !== 'income' && editBudget
            ? parseFormattedNumber(editBudget)
            : undefined;

        await db.categories.update(editingCategory.id, {
            name: editName.trim(),
            type: editType,
            color: editColor,
            budgetLimit: budgetLimit && budgetLimit > 0 ? budgetLimit : undefined,
            isHidden: editHidden
        });

        setEditingCategory(null);
        addToast(t(language, 'edit') + ' ' + t(language, 'categories') + ' ✓', 'success');
    };

    const handleToggleHideCategory = async (id: number, currentHidden?: boolean) => {
        await db.categories.update(id, { isHidden: !currentHidden });
        addToast(!currentHidden ? t(language, 'hideCategory') : t(language, 'unhideCategory'), 'info');
    };

    const handleMoveCategory = async (id: number, catType: 'expense' | 'income', direction: 'up' | 'down') => {
        const list = catType === 'expense' ? expenseCategories : incomeCategories;
        const idx = list.findIndex(c => c.id === id);
        if (idx === -1) return;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= list.length) return;

        const updatedList = [...list];
        const temp = updatedList[idx];
        updatedList[idx] = updatedList[targetIdx];
        updatedList[targetIdx] = temp;

        for (let i = 0; i < updatedList.length; i++) {
            await db.categories.update(updatedList[i].id, { order: i });
        }
    };

    const handleDeleteCategory = async (id: number) => {
        if (confirm(t(language, 'deleteConfirm'))) {
            await db.categories.delete(id);
            addToast(t(language, 'delete') + ' ✓', 'info');
        }
    };

    const handleBudgetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        const digits = value.replace(/\D/g, '');
        if (digits) {
            setBudgetValue(formatNumber(digits));
        } else {
            setBudgetValue('');
        }
    };

    const handleSetBudget = async (categoryId: number) => {
        const limit = parseFormattedNumber(budgetValue);
        if (limit < 0) return;

        await db.categories.update(categoryId, { budgetLimit: limit || undefined });
        setEditingBudget(null);
        setBudgetValue('');
    };

    const exportData = async (format: 'json' | 'csv') => {
        const transactions = await db.transactions.toArray();
        const cats = await db.categories.toArray();

        let content: string;
        let filename: string;
        let mimeType: string;

        if (format === 'json') {
            content = JSON.stringify({ transactions, categories: cats }, null, 2);
            filename = `spendwise-export-${formatLocalDate(new Date())}.json`;
            mimeType = 'application/json';
        } else {
            const headers = ['ID', 'Type', 'Amount', 'Category', 'Date', 'Note', 'Created At'];
            const rows = transactions.map(tx => {
                const cat = cats.find(c => c.id === tx.categoryId);
                return [
                    tx.id,
                    tx.type,
                    tx.amount,
                    cat?.name || 'Unknown',
                    tx.date,
                    tx.note || '',
                    new Date(tx.createdAt).toISOString()
                ].join(',');
            });
            content = [headers.join(','), ...rows].join('\n');
            filename = `spendwise-export-${formatLocalDate(new Date())}.csv`;
            mimeType = 'text/csv';
        }

        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    };

    const filteredCategories = useMemo(() => {
        if (!categories) return [];
        return [...categories]
            .filter(c => showHiddenCategories || !c.isHidden)
            .sort((a, b) => (a.order ?? a.id) - (b.order ?? b.id));
    }, [categories, showHiddenCategories]);

    const expenseCategories = filteredCategories.filter(c => c.type === 'expense' || c.type === 'both');
    const incomeCategories = filteredCategories.filter(c => c.type === 'income' || c.type === 'both');
    const hiddenCatCount = useMemo(() => categories?.filter(c => c.isHidden).length || 0, [categories]);

    useEscapeKey(Boolean(editingCategory), () => setEditingCategory(null));

    if (!categories) {
        return (
            <div className="settings-view" aria-busy="true">
                <div className="settings-section skeleton" />
            </div>
        );
    }

    return (
        <div className="settings-view tabbed">
            <div className="settings-tabs" role="tablist" aria-label={t(language, 'settings')}>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'appearance'}
                    className={activeTab === 'appearance' ? 'active' : ''}
                    onClick={() => setActiveTab('appearance')}
                >
                    <Palette size={16} aria-hidden="true" />
                    <span>{t(language, 'appearance')}</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'features'}
                    className={activeTab === 'features' ? 'active' : ''}
                    onClick={() => setActiveTab('features')}
                >
                    <SlidersHorizontal size={16} aria-hidden="true" />
                    <span>{t(language, 'features')}</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'data'}
                    className={activeTab === 'data' ? 'active' : ''}
                    onClick={() => setActiveTab('data')}
                >
                    <Database size={16} aria-hidden="true" />
                    <span>{t(language, 'data')}</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'categories'}
                    className={activeTab === 'categories' ? 'active' : ''}
                    onClick={() => setActiveTab('categories')}
                >
                    <FolderOpen size={16} aria-hidden="true" />
                    <span>{t(language, 'categories')}</span>
                </button>
            </div>

            {/* Tab Content */}
            <div className="settings-content">
                {/* APPEARANCE TAB */}
                {activeTab === 'appearance' && (
                    <div className="tab-content">
                        <ThemeToggle />
                        <LanguageToggle />
                        <HapticToggle />
                        <CurrencyConverter />
                        <InstallApp />
                    </div>
                )}

                {/* FEATURES TAB */}
                {activeTab === 'features' && (
                    <div className="tab-content">
                        {/* Salary Period Setting */}
                        <SalaryDaySetting />

                        {/* Auto-Backup Setting */}
                        <AutoBackupSetting />

                        {/* AI Receipt Scanner */}
                        <AIReceiptSetting />

                        <SavingsGoals />
                        <BillReminders />
                        <QuickTemplates />
                        <SplitTransaction />
                        <RecurringManager />
                    </div>
                )}

                {/* DATA TAB */}
                {activeTab === 'data' && (
                    <div className="tab-content">
                        <CloudBackup />
                        <Reports />

                        {/* Data Export Section */}
                        <section className="settings-section">
                            <h3>{t(language, 'exportData')}</h3>
                            <p className="settings-description">{t(language, 'exportDataDesc')}</p>
                            <div className="export-buttons">
                                <button className="export-btn" onClick={() => exportData('json')}>
                                    <Download size={16} />
                                    {t(language, 'exportJSON')}
                                </button>
                                <button className="export-btn" onClick={() => exportData('csv')}>
                                    <Download size={16} />
                                    {t(language, 'exportCSV')}
                                </button>
                            </div>
                        </section>

                        {/* Data Import Section */}
                        <DataImport />

                        {/* Sample Data Section */}
                        <section className="settings-section">
                            <h3>{t(language, 'sampleData')}</h3>
                            <p className="settings-description">{t(language, 'sampleDataDesc')}</p>
                            <div className="export-buttons">
                                <button className="export-btn" onClick={async () => {
                                    await seedDatabase();
                                    addToast(t(language, 'sampleAdded'), 'success');
                                }}>
                                    <Plus size={16} /> {t(language, 'addSampleTransactions')}
                                </button>
                                <button className="export-btn" onClick={async () => {
                                    await seedAccounts();
                                    addToast(t(language, 'sampleAdded'), 'success');
                                }}>
                                    <Plus size={16} /> {t(language, 'addSampleAccounts')}
                                </button>
                            </div>
                        </section>

                        {/* Danger Zone */}
                        <section className="settings-section danger-zone">
                            <h3><AlertTriangle size={16} /> {t(language, 'dangerZone')}</h3>
                            <p className="settings-description">{t(language, 'clearDataDesc')}</p>
                            <button
                                className="danger-btn"
                                onClick={async () => {
                                    if (confirm(language === 'id' ? 'Apakah Anda yakin ingin menghapus semua data?' : 'Are you sure you want to delete all data?')) {
                                        if (confirm(language === 'id' ? 'Apakah Anda BENAR-BENAR yakin? Semua data akan dihapus permanen!' : 'Are you ABSOLUTELY sure? This will delete all data permanently!')) {
                                            try {
                                                await db.transactions.clear();
                                                await db.recurringTransactions.clear();
                                                await db.accounts.clear();
                                                await db.savingsGoals.clear();
                                                await db.billReminders.clear();
                                                await db.transactionTemplates.clear();
                                                await db.chatMessages.clear();
                                                await db.categories.clear();
                                                await seedDatabase();
                                                alert(language === 'id' ? 'Semua data telah dibersihkan. Kategori bawaan dipulihkan.' : 'All data has been cleared. Default categories restored.');
                                            } catch {
                                                alert(language === 'id' ? 'Gagal membersihkan data' : 'Failed to clear data');
                                            }
                                        }
                                    }
                                }}
                            >
                                <Trash2 size={16} />
                                {t(language, 'clearAllData')}
                            </button>
                        </section>
                    </div>
                )}

                {/* CATEGORIES TAB */}
                {activeTab === 'categories' && (
                    <div className="tab-content">
                        <TagManager />
                        <section className="settings-section">
                            <div className="section-header">
                                <div>
                                    <h3>{t(language, 'categories')}</h3>
                                </div>
                                <div className="section-header-actions">
                                    {hiddenCatCount > 0 && (
                                        <button
                                            type="button"
                                            className={`acc-filter-toggle-btn ${showHiddenCategories ? 'active' : ''}`}
                                            onClick={() => setShowHiddenCategories(!showHiddenCategories)}
                                        >
                                            {showHiddenCategories ? <EyeOff size={14} /> : <Eye size={14} />}
                                            <span>
                                                {showHiddenCategories
                                                    ? t(language, 'hideCategory')
                                                    : `${t(language, 'showHiddenCategories')} (${hiddenCatCount})`}
                                            </span>
                                        </button>
                                    )}
                                    <button className="add-category-btn" onClick={() => setShowNewCategory(!showNewCategory)}>
                                        <Plus size={16} />
                                        {t(language, 'add')} {t(language, 'categories')}
                                    </button>
                                </div>
                            </div>

                            {showNewCategory && (
                                <form onSubmit={handleAddCategory} className="new-category-form">
                                    <input
                                        type="text"
                                        placeholder={t(language, 'categoryName')}
                                        value={newName}
                                        onChange={(e) => setNewName(e.target.value)}
                                        required
                                        autoFocus
                                    />
                                    <select value={newType} onChange={(e) => setNewType(e.target.value as 'income' | 'expense')}>
                                        <option value="expense">{t(language, 'expense')}</option>
                                        <option value="income">{t(language, 'income')}</option>
                                    </select>
                                    <input
                                        type="color"
                                        value={newColor}
                                        onChange={(e) => setNewColor(e.target.value)}
                                        className="color-input"
                                    />
                                    <button type="submit" className="submit-btn small">{t(language, 'add')}</button>
                                </form>
                            )}

                            {editingCategory && (
                                <div className="modal-overlay" onClick={() => setEditingCategory(null)}>
                                    <div
                                        className="modal-content compact"
                                        role="dialog"
                                        aria-modal="true"
                                        aria-labelledby="edit-category-title"
                                        onClick={e => e.stopPropagation()}
                                    >
                                        <div className="modal-header">
                                            <h3 id="edit-category-title">{t(language, 'editCategory')}</h3>
                                            <button
                                                type="button"
                                                onClick={() => setEditingCategory(null)}
                                                className="close-btn"
                                                aria-label={t(language, 'close')}
                                                title={t(language, 'close')}
                                            >
                                                <X size={20} aria-hidden="true" />
                                            </button>
                                        </div>
                                        <form onSubmit={handleSaveEditCategory} className="edit-category-form">
                                            <div className="form-group">
                                                <label htmlFor="edit-cat-name">{t(language, 'categoryName')}</label>
                                                <input
                                                    id="edit-cat-name"
                                                    type="text"
                                                    value={editName}
                                                    onChange={(e) => setEditName(e.target.value)}
                                                    placeholder={t(language, 'categoryName')}
                                                    required
                                                    className="form-input"
                                                />
                                            </div>
                                            <div className="form-group">
                                                <label htmlFor="edit-cat-type">{t(language, 'type')}</label>
                                                <select
                                                    id="edit-cat-type"
                                                    value={editType}
                                                    onChange={(e) => setEditType(e.target.value as 'income' | 'expense' | 'both')}
                                                    className="form-select"
                                                >
                                                    <option value="expense">{t(language, 'expense')}</option>
                                                    <option value="income">{t(language, 'income')}</option>
                                                    <option value="both">{language === 'id' ? 'Keduanya (Masuk & Keluar)' : 'Both (Income & Expense)'}</option>
                                                </select>
                                            </div>
                                            <div className="form-group">
                                                <label htmlFor="edit-cat-color">{t(language, 'color')}</label>
                                                <div className="color-picker-row">
                                                    <input
                                                        id="edit-cat-color"
                                                        type="color"
                                                        value={editColor}
                                                        onChange={(e) => setEditColor(e.target.value)}
                                                        className="color-input"
                                                    />
                                                    <div className="preset-colors">
                                                        {PRESET_COLORS.map(c => (
                                                            <button
                                                                key={c}
                                                                type="button"
                                                                aria-label={`${t(language, 'color')} ${c}`}
                                                                aria-pressed={editColor === c}
                                                                className={`color-dot-btn ${editColor === c ? 'active' : ''}`}
                                                                style={{ backgroundColor: c }}
                                                                onClick={() => setEditColor(c)}
                                                            />
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                            {editType !== 'income' && (
                                                <div className="form-group">
                                                    <label htmlFor="edit-cat-budget">
                                                        {language === 'id' ? 'Batas Anggaran Bulanan (opsional)' : 'Monthly Budget Limit (optional)'}
                                                    </label>
                                                    <div className="input-prefix-wrapper">
                                                        <span className="input-prefix">Rp</span>
                                                        <input
                                                            id="edit-cat-budget"
                                                            type="text"
                                                            inputMode="numeric"
                                                            placeholder="0"
                                                            value={editBudget}
                                                            onChange={(e) => {
                                                                const digits = e.target.value.replace(/\D/g, '');
                                                                setEditBudget(digits ? formatNumber(digits) : '');
                                                            }}
                                                            className="form-input"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                            <div className="form-group-checkboxes">
                                                <label className="custom-checkbox-label">
                                                    <input
                                                        type="checkbox"
                                                        checked={editHidden}
                                                        onChange={e => setEditHidden(e.target.checked)}
                                                    />
                                                    <EyeOff size={14} aria-hidden="true" />
                                                    <span>{t(language, 'hideCategory')}</span>
                                                </label>
                                            </div>
                                            <div className="modal-actions">
                                                <button type="button" onClick={() => setEditingCategory(null)} className="cancel-btn">
                                                    {t(language, 'cancel')}
                                                </button>
                                                <button type="submit" className="submit-btn">
                                                    {t(language, 'save')}
                                                </button>
                                            </div>
                                        </form>
                                    </div>
                                </div>
                            )}

                            {categories && categories.length === 0 && (
                                <div className="empty-state-box">
                                    <p>
                                        {language === 'id' ? 'Belum ada kategori yang tersimpan.' : 'No categories found.'}
                                    </p>
                                    <button
                                        type="button"
                                        className="submit-btn small"
                                        onClick={async () => {
                                            await seedDatabase();
                                            addToast(language === 'id' ? 'Kategori bawaan dipulihkan' : 'Default categories restored', 'success');
                                        }}
                                    >
                                        <RefreshCw size={14} aria-hidden="true" /> {language === 'id' ? 'Pulihkan Kategori Bawaan' : 'Restore Default Categories'}
                                    </button>
                                </div>
                            )}

                            <div className="category-group">
                                <h4>{t(language, 'expenseCategories')}</h4>
                                <ul className="category-list">
                                    {expenseCategories.map((cat, idx) => (
                                        <li key={cat.id} className={`category-item ${cat.isHidden ? 'is-hidden-category' : ''}`}>
                                            <div className="category-info">
                                                <span className="category-color" style={{ backgroundColor: cat.color }} />
                                                <span className="category-name">{cat.name}</span>
                                                {cat.isDefault && <span className="default-badge">{t(language, 'defaultBadge')}</span>}
                                                {cat.isHidden && <span className="hidden-pill-badge">{t(language, 'hidden')}</span>}
                                            </div>
                                            <div className="category-actions">
                                                {/* Reorder Buttons */}
                                                <button
                                                    onClick={() => handleMoveCategory(cat.id, 'expense', 'up')}
                                                    disabled={idx === 0}
                                                    className="cat-icon-btn move"
                                                    title={t(language, 'moveUp')}
                                                >
                                                    <ChevronUp size={13} />
                                                </button>
                                                <button
                                                    onClick={() => handleMoveCategory(cat.id, 'expense', 'down')}
                                                    disabled={idx === expenseCategories.length - 1}
                                                    className="cat-icon-btn move"
                                                    title={t(language, 'moveDown')}
                                                >
                                                    <ChevronDown size={13} />
                                                </button>

                                                {/* Hide / Unhide Button */}
                                                <button
                                                    onClick={() => handleToggleHideCategory(cat.id, cat.isHidden)}
                                                    className={`cat-icon-btn hide ${cat.isHidden ? 'is-hidden-btn' : ''}`}
                                                    title={cat.isHidden ? t(language, 'unhideCategory') : t(language, 'hideCategory')}
                                                >
                                                    {cat.isHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                                                </button>

                                                {editingBudget === cat.id ? (
                                                    <div className="budget-edit">
                                                        <span className="budget-prefix">Rp</span>
                                                        <input
                                                            type="text"
                                                            inputMode="numeric"
                                                            placeholder="0"
                                                            value={budgetValue}
                                                            onChange={handleBudgetChange}
                                                        />
                                                        <button onClick={() => handleSetBudget(cat.id)} className="save-budget-btn">{t(language, 'save')}</button>
                                                        <button onClick={() => setEditingBudget(null)} className="cancel-btn">×</button>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <button
                                                            className="set-budget-btn"
                                                            onClick={() => {
                                                                setEditingBudget(cat.id);
                                                                setBudgetValue(cat.budgetLimit ? formatNumber(cat.budgetLimit.toString()) : '');
                                                            }}
                                                        >
                                                            {cat.budgetLimit ? formatCurrency(cat.budgetLimit) : 'Set Budget'}
                                                        </button>
                                                        <button
                                                            onClick={() => handleStartEditCategory(cat)}
                                                            className="edit-cat-btn"
                                                            title="Edit Category"
                                                        >
                                                            <Pencil size={14} />
                                                        </button>
                                                        <button onClick={() => handleDeleteCategory(cat.id)} className="delete-cat-btn" title="Delete Category">
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="category-group">
                                <h4>{t(language, 'incomeCategories')}</h4>
                                <ul className="category-list">
                                    {incomeCategories.map((cat, idx) => (
                                        <li key={cat.id} className={`category-item ${cat.isHidden ? 'is-hidden-category' : ''}`}>
                                            <div className="category-info">
                                                <span className="category-color" style={{ backgroundColor: cat.color }} />
                                                <span className="category-name">{cat.name}</span>
                                                {cat.isDefault && <span className="default-badge">{t(language, 'defaultBadge')}</span>}
                                                {cat.isHidden && <span className="hidden-pill-badge">{t(language, 'hidden')}</span>}
                                            </div>
                                            <div className="category-actions">
                                                {/* Reorder Buttons */}
                                                <button
                                                    onClick={() => handleMoveCategory(cat.id, 'income', 'up')}
                                                    disabled={idx === 0}
                                                    className="cat-icon-btn move"
                                                    title={t(language, 'moveUp')}
                                                >
                                                    <ChevronUp size={13} />
                                                </button>
                                                <button
                                                    onClick={() => handleMoveCategory(cat.id, 'income', 'down')}
                                                    disabled={idx === incomeCategories.length - 1}
                                                    className="cat-icon-btn move"
                                                    title={t(language, 'moveDown')}
                                                >
                                                    <ChevronDown size={13} />
                                                </button>

                                                {/* Hide / Unhide Button */}
                                                <button
                                                    onClick={() => handleToggleHideCategory(cat.id, cat.isHidden)}
                                                    className={`cat-icon-btn hide ${cat.isHidden ? 'is-hidden-btn' : ''}`}
                                                    title={cat.isHidden ? t(language, 'unhideCategory') : t(language, 'hideCategory')}
                                                >
                                                    {cat.isHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                                                </button>

                                                <button
                                                    onClick={() => handleStartEditCategory(cat)}
                                                    className="edit-cat-btn"
                                                    title="Edit Category"
                                                >
                                                    <Pencil size={14} />
                                                </button>
                                                <button onClick={() => handleDeleteCategory(cat.id)} className="delete-cat-btn" title="Delete Category">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </section>
                    </div>
                )}
            </div>
        </div>
    );
}

// Salary Day Setting Component
function SalaryDaySetting() {
    const { salaryDay, setSalaryDay, language } = useStore();
    const [showDayGrid, setShowDayGrid] = useState(false);

    const QUICK_PRESETS = [1, 15, 20, 25, 28, 31];

    const handleSelectDay = (day: number) => {
        const validDay = Math.min(31, Math.max(1, day));
        setSalaryDay(validDay);
    };

    const handlePrevDay = () => {
        setSalaryDay(salaryDay <= 1 ? 31 : salaryDay - 1);
    };

    const handleNextDay = () => {
        setSalaryDay(salaryDay >= 31 ? 1 : salaryDay + 1);
    };

    return (
        <section className="settings-section salary-day-section">
            <div className="section-header">
                <h3><Calendar size={18} aria-hidden="true" /> {t(language, 'salaryPeriod')}</h3>
                <span className="inline-badge-success">{language === 'id' ? 'Tersinkron' : 'DB Synced'}</span>
            </div>
            <p className="settings-description">
                {language === 'id'
                    ? 'Pilih tanggal gajian bulanan untuk menyelaraskan periode pengeluaran Anda.'
                    : 'Select the day of the month your salary is received to align your spending period.'}
            </p>

            <div className="salary-picker-container">
                <div className="salary-stepper">
                    <button
                        type="button"
                        onClick={handlePrevDay}
                        className="stepper-btn"
                        title={language === 'id' ? 'Tanggal Sebelumnya' : 'Previous Day'}
                        aria-label={language === 'id' ? 'Tanggal Sebelumnya' : 'Previous Day'}
                    >
                        −
                    </button>

                    <div className="salary-select-wrapper">
                        <label htmlFor="salary-day-select" className="sr-only">{t(language, 'salaryPeriod')}</label>
                        <select
                            id="salary-day-select"
                            value={salaryDay}
                            onChange={(e) => handleSelectDay(Number(e.target.value))}
                            className="salary-dropdown-picker"
                        >
                            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                                <option key={day} value={day}>
                                    {language === 'id' ? `Tanggal ${day}` : `Day ${day}`}
                                </option>
                            ))}
                        </select>
                    </div>

                    <button
                        type="button"
                        onClick={handleNextDay}
                        className="stepper-btn"
                        title={language === 'id' ? 'Tanggal Berikutnya' : 'Next Day'}
                        aria-label={language === 'id' ? 'Tanggal Berikutnya' : 'Next Day'}
                    >
                        +
                    </button>
                </div>

                <div className="salary-presets">
                    <span className="presets-label">{language === 'id' ? 'Pilihan cepat:' : 'Quick select:'}</span>
                    <div className="preset-chips">
                        {QUICK_PRESETS.map((day) => (
                            <button
                                key={day}
                                type="button"
                                className={`preset-chip ${salaryDay === day ? 'active' : ''}`}
                                onClick={() => handleSelectDay(day)}
                            >
                                {language === 'id' ? `Tgl ${day}` : `Day ${day}`}
                            </button>
                        ))}
                    </div>
                </div>

                <button
                    type="button"
                    className="toggle-grid-btn"
                    onClick={() => setShowDayGrid(!showDayGrid)}
                >
                    <Calendar size={14} aria-hidden="true" />
                    {showDayGrid
                        ? (language === 'id' ? 'Sembunyikan Kalender Tanggal' : 'Hide Day Grid')
                        : (language === 'id' ? 'Tampilkan Semua 31 Tanggal' : 'Show All 31 Days')}
                </button>

                {showDayGrid && (
                    <div className="days-31-grid">
                        {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                            <button
                                key={day}
                                type="button"
                                className={`day-grid-cell ${salaryDay === day ? 'active' : ''}`}
                                onClick={() => handleSelectDay(day)}
                            >
                                {day}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

// Auto-Backup Setting Component
function AutoBackupSetting() {
    const { autoBackupEnabled, autoBackupTime, setAutoBackupEnabled, setAutoBackupTime, language } = useStore();

    return (
        <section className="settings-section">
            <h3><Cloud size={18} aria-hidden="true" /> {t(language, 'autoBackup')}</h3>
            <p className="settings-description">
                {language === 'id'
                    ? 'Cadangkan data secara otomatis pada jadwal harian saat aplikasi terbuka.'
                    : 'Automatically back up your data at a scheduled time while the app is open.'}
            </p>
            <div className="setting-row">
                <label htmlFor="auto-backup-toggle">{language === 'id' ? 'Aktifkan Cadangan Otomatis' : 'Enable Auto-Backup'}</label>
                <label className="toggle-switch">
                    <input
                        id="auto-backup-toggle"
                        type="checkbox"
                        checked={autoBackupEnabled}
                        onChange={(e) => setAutoBackupEnabled(e.target.checked)}
                    />
                    <span className="slider"></span>
                </label>
            </div>
            {autoBackupEnabled && (
                <div className="setting-row">
                    <label htmlFor="auto-backup-time">{language === 'id' ? 'Waktu Cadangan' : 'Backup Time'}</label>
                    <input
                        id="auto-backup-time"
                        type="time"
                        value={autoBackupTime}
                        onChange={(e) => setAutoBackupTime(e.target.value)}
                        className="backup-time-input"
                    />
                </div>
            )}
        </section>
    );
}

// Receipt Scanner Setting Component
function AIReceiptSetting() {
    const { aiProvider, aiApiKey, aiModel, openaiBaseUrl, cachedModels, setAiProvider, setAiApiKey, setAiModel, setOpenaiBaseUrl, setCachedModels, language } = useStore();
    const { addToast } = useToast();
    const [showKey, setShowKey] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const AI_MODELS = {
        openai: [
            { id: 'gpt-5', name: 'GPT-5' },
            { id: 'o4-mini', name: 'o4-mini' },
            { id: 'gpt-4o', name: 'GPT-4o' },
            { id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
            { id: 'gpt-4-turbo', name: 'GPT-4 Turbo' },
        ],
        gemini: [
            { id: 'gemini-3-flash', name: 'Gemini 3 Flash' },
            { id: 'gemini-3-pro', name: 'Gemini 3 Pro' },
            { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
            { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
            { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
        ]
    };

    const availableModels = cachedModels[aiProvider]?.length > 0
        ? cachedModels[aiProvider]
        : AI_MODELS[aiProvider];

    const handleRefreshModels = async () => {
        if (!aiApiKey) {
            addToast(language === 'id' ? 'Masukkan API key terlebih dahulu.' : 'Enter an API key first.', 'error');
            return;
        }
        setIsLoading(true);
        try {
            const { fetchAvailableModels } = await import('../utils/receiptScanner');
            const models = await fetchAvailableModels(aiProvider, aiApiKey);
            setCachedModels(aiProvider, models);
            if (!models.find(m => m.id === aiModel)) {
                setAiModel(models[0]?.id || '');
            }
            addToast(language === 'id' ? 'Daftar model diperbarui.' : 'Available models refreshed.', 'success');
        } catch (error) {
            console.error('Failed to fetch models:', error);
            addToast(language === 'id' ? 'Gagal memuat daftar model. Periksa API key Anda.' : 'Failed to fetch models. Check your API key.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <section className="settings-section">
            <h3><Camera size={18} aria-hidden="true" /> {t(language, 'receiptScanner')}</h3>
            <p className="settings-description">
                {language === 'id'
                    ? 'API key ini dipakai untuk AI Chat, Quick Recap, dan ekstrak data dari foto struk.'
                    : 'This API key powers AI Chat, Quick Recap, and extracting data from receipt photos.'}
            </p>
            <div className="setting-row">
                <label htmlFor="ai-provider-select">{language === 'id' ? 'Penyedia' : 'Provider'}</label>
                <select
                    id="ai-provider-select"
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as 'openai' | 'gemini')}
                    className="ai-provider-select"
                >
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                </select>
            </div>
            <div className="setting-row">
                <label htmlFor="ai-model-select">Model</label>
                <div className="model-select-wrapper">
                    <select
                        id="ai-model-select"
                        value={aiModel}
                        onChange={(e) => setAiModel(e.target.value)}
                        className="ai-provider-select"
                    >
                        {availableModels.map(model => (
                            <option key={model.id} value={model.id}>{model.name}</option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={handleRefreshModels}
                        disabled={isLoading || !aiApiKey}
                        className="refresh-models-btn"
                        title={language === 'id' ? 'Muat ulang daftar model' : 'Refresh available models'}
                        aria-label={language === 'id' ? 'Muat ulang daftar model' : 'Refresh available models'}
                    >
                        <RefreshCw size={15} className={isLoading ? 'spin' : ''} aria-hidden="true" />
                    </button>
                </div>
            </div>
            <div className="setting-row api-key-row">
                <label htmlFor="ai-api-key-input">API Key</label>
                <div className="api-key-input-wrapper">
                    <input
                        id="ai-api-key-input"
                        type={showKey ? 'text' : 'password'}
                        value={aiApiKey}
                        onChange={(e) => setAiApiKey(e.target.value)}
                        placeholder={language === 'id' ? `Masukkan API key ${aiProvider === 'gemini' ? 'Gemini' : 'OpenAI'}` : `Enter ${aiProvider === 'gemini' ? 'Gemini' : 'OpenAI'} API key`}
                        className="api-key-input"
                    />
                    <button
                        type="button"
                        onClick={() => setShowKey(!showKey)}
                        className="toggle-key-btn"
                        aria-label={showKey ? (language === 'id' ? 'Sembunyikan API key' : 'Hide API key') : (language === 'id' ? 'Tampilkan API key' : 'Show API key')}
                        title={showKey ? (language === 'id' ? 'Sembunyikan API key' : 'Hide API key') : (language === 'id' ? 'Tampilkan API key' : 'Show API key')}
                    >
                        {showKey ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                    </button>
                </div>
            </div>
            {aiProvider === 'openai' && (
                <div className="setting-row api-key-row">
                    <label htmlFor="ai-base-url-input">Base URL</label>
                    <input
                        id="ai-base-url-input"
                        type="text"
                        value={openaiBaseUrl}
                        onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                        placeholder="https://api.openai.com/v1"
                        className="api-key-input"
                    />
                </div>
            )}
            <p className="settings-hint">
                {aiProvider === 'gemini'
                    ? (language === 'id' ? 'Dapatkan API key dari Google AI Studio' : 'Get your API key from Google AI Studio')
                    : (language === 'id' ? 'Dapatkan API key dari OpenAI Platform' : 'Get your API key from OpenAI Platform')}
            </p>
        </section>
    );
}
