import { useStore } from './store/useStore';
import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/db';
import TransactionList from './components/TransactionList';
import SummaryChart from './components/SummaryChart';
import SummaryCards from './components/SummaryCards';
import BudgetProgress from './components/BudgetProgress';
import DateFilter from './components/DateFilter';
import SearchFilter from './components/SearchFilter';
import TrendChart from './components/TrendChart';
import Toast from './components/Toast';
import SpendingInsights from './components/SpendingInsights';
import Onboarding from './components/Onboarding';
import CategoryComparison from './components/CategoryComparison';
import BudgetForecast from './components/BudgetForecast';
import HeatMapCalendar from './components/HeatMapCalendar';
import TagComparison from './components/TagComparison';
import ExpensePieChart from './components/ExpensePieChart';
import SyncStatusBadge from './components/SyncStatusBadge';
import UpdateBanner from './components/UpdateBanner';
import UpcomingBillsBanner from './components/UpcomingBillsBanner';
import PinLockScreen from './components/PinLockScreen';
import { useBudgetAlerts } from './hooks/useBudgetAlerts';
import { useAutoBackup } from './hooks/useAutoBackup';
import { useEscapeKey } from './hooks/useEscapeKey';
import { processRecurringTransactions } from './db/recurring';
import { useToast } from './store/useToast';
import { CreditCard, PieChart, Settings, Plus, Calendar, X, BookOpen, FileText, Download, Sparkles, Zap, Eye, EyeOff, Lock } from 'lucide-react';
import { usePwaInstall } from './hooks/usePwaInstall';
import { t } from './i18n/translations';

// Lazy-loaded heavy tabs & modals for faster initial load (code splitting)
const AccountsView = lazy(() => import('./components/AccountsView'));
const AiAssistantView = lazy(() => import('./components/AiAssistantView'));
const RecordsView = lazy(() => import('./components/RecordsView'));
const ReportsView = lazy(() => import('./components/ReportsView'));
const LedgerView = lazy(() => import('./components/LedgerView'));
const SettingsView = lazy(() => import('./components/SettingsView'));
const TransactionForm = lazy(() => import('./components/TransactionForm'));

function ViewFallback() {
    return (
        <div className="lazy-view-fallback" aria-busy="true">
            <div className="skeleton" style={{ height: 140, borderRadius: 12, marginBottom: 12 }} />
            <div className="skeleton" style={{ height: 200, borderRadius: 12 }} />
        </div>
    );
}

function App() {
    const {
        activeTab,
        setActiveTab,
        theme,
        editingTransaction,
        setEditingTransaction,
        salaryDay,
        setSalaryDay,
        language,
        hideBalances,
        toggleHideBalances,
        pinHash,
    } = useStore();
    const [showTransactionModal, setShowTransactionModal] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [settingsInitialTab, setSettingsInitialTab] = useState<'appearance' | 'features' | 'data' | 'categories'>('appearance');
    const [pendingAutoRecap, setPendingAutoRecap] = useState(false);
    const [isLocked, setIsLocked] = useState(() => Boolean(useStore.getState().pinHash));
    const { addToast } = useToast();
    const { canInstall, promptInstall } = usePwaInstall();
    const recurringProcessed = useRef(false);

    const openSettings = (tab: 'appearance' | 'features' | 'data' | 'categories' = 'appearance') => {
        setSettingsInitialTab(tab);
        setShowSettings(true);
    };

    const handleOpenQuickRecap = () => {
        setPendingAutoRecap(true);
        setActiveTab('ai');
    };

    const handleInstallApp = async () => {
        const outcome = await promptInstall();
        if (outcome === 'accepted') {
            addToast(t(language, 'installAccepted'), 'success');
        }
    };

    // Sync salaryDay from database
    const dbSalarySetting = useLiveQuery(() => db.settings.get('salaryDay'));
    useEffect(() => {
        if (dbSalarySetting && typeof dbSalarySetting.value === 'number' && dbSalarySetting.value !== salaryDay) {
            setSalaryDay(dbSalarySetting.value);
        }
    }, [dbSalarySetting, salaryDay, setSalaryDay]);

    // Budget alerts & scheduled auto-backup
    useBudgetAlerts();
    useAutoBackup();

    // Process recurring transactions on app load (once per session)
    useEffect(() => {
        if (!recurringProcessed.current) {
            recurringProcessed.current = true;
            processRecurringTransactions().then(count => {
                if (count > 0) {
                    addToast(`Generated ${count} recurring transaction${count > 1 ? 's' : ''}`, 'info');
                }
            });
        }
    }, [addToast]);

    // Apply theme, privacy blur, and document language
    useEffect(() => {
        document.body.setAttribute('data-theme', theme);
    }, [theme]);

    useEffect(() => {
        document.body.setAttribute('data-privacy', hideBalances ? 'hidden' : 'visible');
    }, [hideBalances]);

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    // Handle Android back button - close modals before exiting
    useEffect(() => {
        let backButtonListener: { remove: () => void } | null = null;

        const setupBackButton = async () => {
            try {
                const { App } = await import('@capacitor/app');
                backButtonListener = await App.addListener('backButton', ({ canGoBack }) => {
                    // Check if any modal is open
                    if (showSettings || showTransactionModal || editingTransaction) {
                        // Close modals in priority order
                        if (showTransactionModal || editingTransaction) {
                            setShowTransactionModal(false);
                            setEditingTransaction(null);
                        } else if (showSettings) {
                            setShowSettings(false);
                        }
                    } else if (activeTab === 'ai') {
                        setActiveTab('dashboard');
                    } else if (canGoBack) {
                        window.history.back();
                    } else {
                        // At root, minimize app instead of exit
                        App.minimizeApp();
                    }
                });
            } catch {
                // Fallback for web - use popstate
                const handlePopState = () => {
                    if (showSettings || showTransactionModal || editingTransaction) {
                        if (showTransactionModal || editingTransaction) {
                            setShowTransactionModal(false);
                            setEditingTransaction(null);
                        } else if (showSettings) {
                            setShowSettings(false);
                        }
                        window.history.pushState(null, '', window.location.href);
                    }
                };
                window.history.pushState(null, '', window.location.href);
                window.addEventListener('popstate', handlePopState);
            }
        };

        setupBackButton();

        return () => {
            backButtonListener?.remove();
        };
    }, [showSettings, showTransactionModal, editingTransaction, setEditingTransaction, activeTab, setActiveTab]);

    // Show modal when editing a transaction
    useEffect(() => {
        if (editingTransaction) {
            setShowTransactionModal(true);
        }
    }, [editingTransaction]);

    // Clear editing state when modal closes
    const handleCloseModal = () => {
        setShowTransactionModal(false);
        setEditingTransaction(null);
    };

    useEscapeKey(showTransactionModal, handleCloseModal);
    useEscapeKey(showSettings && !showTransactionModal, () => setShowSettings(false));

    const navItems = [
        { id: 'dashboard' as const, label: t(language, 'dashboard'), icon: PieChart },
        { id: 'accounts' as const, label: t(language, 'accounts'), icon: CreditCard },
        { id: 'ai' as const, label: 'AI', icon: Sparkles },
        { id: 'records' as const, label: t(language, 'records'), icon: Calendar },
        { id: 'reports' as const, label: t(language, 'reports'), icon: FileText },
        { id: 'ledger' as const, label: t(language, 'ledger'), icon: BookOpen },
    ];

    return (
        <div className="app-container">
            <a href="#main-content" className="skip-link">
                {t(language, 'skipToMain')}
            </a>
            <Onboarding />
            <Toast />
            {pinHash && isLocked && (
                <PinLockScreen pinHash={pinHash} onUnlock={() => setIsLocked(false)} />
            )}
            <header className="app-header">
                <div className="header-brand">
                    <span className="brand-mark" aria-hidden="true" />
                    <h1>SpendWise</h1>
                </div>
                <nav className="desktop-nav" aria-label={t(language, 'dashboard')}>
                    {navItems.map(item => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                className={isActive ? 'active' : ''}
                                aria-current={isActive ? 'page' : undefined}
                                onClick={() => setActiveTab(item.id)}
                            >
                                <Icon size={17} aria-hidden="true" />
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </nav>
                <div className="header-actions">
                    {canInstall && (
                        <button
                            type="button"
                            className="header-settings-btn header-install-btn"
                            onClick={handleInstallApp}
                            title={t(language, 'installApp')}
                            aria-label={t(language, 'installApp')}
                        >
                            <Download size={20} aria-hidden="true" />
                        </button>
                    )}
                    <button
                        type="button"
                        className={`header-settings-btn ${hideBalances ? 'privacy-active' : ''}`}
                        onClick={toggleHideBalances}
                        title={
                            hideBalances
                                ? (language === 'id' ? 'Tampilkan saldo' : 'Show balances')
                                : (language === 'id' ? 'Sembunyikan saldo' : 'Hide balances')
                        }
                        aria-label={
                            hideBalances
                                ? (language === 'id' ? 'Tampilkan saldo' : 'Show balances')
                                : (language === 'id' ? 'Sembunyikan saldo' : 'Hide balances')
                        }
                        aria-pressed={hideBalances}
                    >
                        {hideBalances ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                    {pinHash && (
                        <button
                            type="button"
                            className="header-settings-btn"
                            onClick={() => setIsLocked(true)}
                            title={language === 'id' ? 'Kunci aplikasi' : 'Lock app'}
                            aria-label={language === 'id' ? 'Kunci aplikasi' : 'Lock app'}
                        >
                            <Lock size={18} aria-hidden="true" />
                        </button>
                    )}
                    <SyncStatusBadge onOpenSettings={() => openSettings('data')} />
                    <button
                        type="button"
                        className="header-settings-btn"
                        onClick={() => openSettings('appearance')}
                        title={t(language, 'settings')}
                        aria-label={t(language, 'settings')}
                    >
                        <Settings size={20} aria-hidden="true" />
                    </button>
                </div>
            </header>

            <UpdateBanner />

            <main id="main-content" className={`app-content ${activeTab === 'ai' ? 'ai-tab-content' : ''}`} tabIndex={-1}>
                {activeTab === 'dashboard' && (
                    <div className="dashboard-view">
                        <div className="screen-header">
                            <div className="screen-header-text">
                                <h2 className="screen-title">{t(language, 'dashboard')}</h2>
                                <p className="screen-subtitle">{t(language, 'dashboardSubtitle')}</p>
                            </div>
                            <DateFilter />
                        </div>

                        <SummaryCards />

                        {/* Upcoming & Due Bill Reminders with 1-tap Pay Now */}
                        <UpcomingBillsBanner />

                        {/* AI Quick Recap & Input Banner */}
                        <div className="ai-quick-recap-banner">
                            <div className="ai-banner-info">
                                <div className="ai-banner-icon" aria-hidden="true">
                                    <Sparkles size={18} />
                                </div>
                                <div>
                                    <div className="ai-banner-title">AI Quick Recap &amp; Input</div>
                                    <div className="ai-banner-subtitle">
                                        {language === 'id'
                                            ? 'Catat transaksi lewat chat atau ringkas keuangan secara live'
                                            : 'Log entries by chat or get a live financial summary'}
                                    </div>
                                </div>
                            </div>
                            <div className="ai-banner-actions">
                                <button
                                    type="button"
                                    className="ai-banner-btn primary"
                                    onClick={handleOpenQuickRecap}
                                >
                                    <Zap size={14} aria-hidden="true" />
                                    <span>Recap</span>
                                </button>
                                <button
                                    type="button"
                                    className="ai-banner-btn secondary"
                                    onClick={() => setActiveTab('ai')}
                                >
                                    Chat
                                </button>
                            </div>
                        </div>

                        <SpendingInsights />

                        <div className="dashboard-analytics-grid">
                            <ExpensePieChart />
                            <div className="dashboard-transactions-section">
                                <h3>{t(language, 'recentTransactions')}</h3>
                                <SearchFilter />
                                <div className="scrollable-transactions">
                                    <TransactionList
                                        limit={5}
                                        useFilter={true}
                                        useSearch={true}
                                        onAddTransaction={() => setShowTransactionModal(true)}
                                    />
                                </div>
                            </div>
                            <SummaryChart />
                            <CategoryComparison />
                            <TagComparison />
                            <HeatMapCalendar />
                            <BudgetForecast />
                            <BudgetProgress />
                            <div className="dashboard-span-full">
                                <TrendChart />
                            </div>
                        </div>

                        <button
                            type="button"
                            className="dashboard-report-banner"
                            onClick={() => setActiveTab('reports')}
                        >
                            <div className="report-banner-content">
                                <div className="report-banner-icon" aria-hidden="true">
                                    <FileText size={20} />
                                </div>
                                <div className="report-banner-text">
                                    <h4>{t(language, 'viewFullReport')}</h4>
                                    <p>{t(language, 'viewFullReportDesc')}</p>
                                </div>
                            </div>
                            <span className="report-banner-btn">
                                {t(language, 'openReport')}
                            </span>
                        </button>
                    </div>
                )}

                {activeTab === 'accounts' && (
                    <Suspense fallback={<ViewFallback />}>
                        <AccountsView />
                    </Suspense>
                )}

                {activeTab === 'ai' && (
                    <Suspense fallback={<ViewFallback />}>
                        <AiAssistantView
                            onOpenAiSettings={() => openSettings('features')}
                            autoTriggerRecap={pendingAutoRecap}
                            onAutoRecapHandled={() => setPendingAutoRecap(false)}
                        />
                    </Suspense>
                )}

                {activeTab === 'records' && (
                    <Suspense fallback={<ViewFallback />}>
                        <RecordsView />
                    </Suspense>
                )}

                {activeTab === 'reports' && (
                    <Suspense fallback={<ViewFallback />}>
                        <ReportsView />
                    </Suspense>
                )}

                {activeTab === 'ledger' && (
                    <Suspense fallback={<ViewFallback />}>
                        <LedgerView />
                    </Suspense>
                )}
            </main>

            {activeTab !== 'ai' && (
                <button
                    type="button"
                    className="fab"
                    onClick={() => setShowTransactionModal(true)}
                    title={t(language, 'addTransaction')}
                    aria-label={t(language, 'addTransaction')}
                >
                    <Plus size={22} aria-hidden="true" />
                    <span className="fab-label">{t(language, 'addTransaction')}</span>
                </button>
            )}

            {showTransactionModal && (
                <div className="modal-overlay" onClick={handleCloseModal}>
                    <div
                        className="modal-content transaction-modal compact"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="tx-modal-title"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="modal-header">
                            <h3 id="tx-modal-title">
                                {editingTransaction ? t(language, 'editTransaction') : t(language, 'addTransaction')}
                            </h3>
                            <button
                                type="button"
                                onClick={handleCloseModal}
                                aria-label={t(language, 'close')}
                                title={t(language, 'close')}
                            >
                                <X size={20} aria-hidden="true" />
                            </button>
                        </div>
                        <Suspense fallback={<ViewFallback />}>
                            <TransactionForm onSuccess={handleCloseModal} />
                        </Suspense>
                    </div>
                </div>
            )}

            {showSettings && (
                <div className="modal-overlay settings-modal-overlay" onClick={() => setShowSettings(false)}>
                    <div
                        className="modal-content settings-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="settings-modal-title"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="modal-header">
                            <h3 id="settings-modal-title">
                                <Settings size={18} aria-hidden="true" /> {t(language, 'settings')}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowSettings(false)}
                                aria-label={t(language, 'close')}
                                title={t(language, 'close')}
                            >
                                <X size={20} aria-hidden="true" />
                            </button>
                        </div>
                        <Suspense fallback={<ViewFallback />}>
                            <SettingsView initialTab={settingsInitialTab} />
                        </Suspense>
                    </div>
                </div>
            )}

            <nav className="bottom-nav" aria-label={t(language, 'dashboard')}>
                {navItems.map(item => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            className={isActive ? 'active' : ''}
                            aria-current={isActive ? 'page' : undefined}
                            onClick={() => setActiveTab(item.id)}
                        >
                            <Icon size={20} aria-hidden="true" />
                            <span>{item.label}</span>
                        </button>
                    );
                })}
            </nav>
        </div>
    );
}

export default App;
