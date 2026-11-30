import { useState, useEffect } from 'react';
import { ChevronRight, ChevronLeft, X, PieChart, Plus, Target, Bell, Repeat, Settings } from 'lucide-react';
import { useStore } from '../store/useStore';
import { t, type Language } from '../i18n/translations';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface OnboardingStep {
    title: string;
    description: string;
    icon: React.ReactNode;
}

function getSteps(language: Language): OnboardingStep[] {
    if (language === 'id') {
        return [
            {
                title: 'Selamat Datang di SpendWise',
                description: 'Catat pemasukan, pengeluaran, saldo akun, dan anggaran Anda secara offline maupun tersinkron ke cloud.',
                icon: <PieChart size={44} aria-hidden="true" />,
            },
            {
                title: 'Catat Transaksi Cepat',
                description: 'Ketuk tombol + di sudut kanan bawah untuk menambah transaksi, memilih kategori, atau memindai struk.',
                icon: <Plus size={44} aria-hidden="true" />,
            },
            {
                title: 'Pantau Target Tabungan',
                description: 'Buka Pengaturan untuk menetapkan target tabungan dan menambah dana kapan saja.',
                icon: <Target size={44} aria-hidden="true" />,
            },
            {
                title: 'Pengingat Tagihan',
                description: 'Atur pengingat tagihan rutin di Pengaturan agar pembayaran bulanan tidak terlewat.',
                icon: <Bell size={44} aria-hidden="true" />,
            },
            {
                title: 'Template dan Transaksi Berulang',
                description: 'Simpan transaksi harian sebagai template sekali ketuk atau jadwalkan entri berulang otomatis.',
                icon: <Repeat size={44} aria-hidden="true" />,
            },
            {
                title: 'Siap Digunakan',
                description: 'Sesuaikan tema terang atau gelap, bahasa, siklus gaji, serta cadangan cloud kapan saja di Pengaturan.',
                icon: <Settings size={44} aria-hidden="true" />,
            },
        ];
    }

    return [
        {
            title: 'Welcome to SpendWise',
            description: 'Track your income, expenses, account balances, and budgets offline with optional cloud sync.',
            icon: <PieChart size={44} aria-hidden="true" />,
        },
        {
            title: 'Add Transactions Quickly',
            description: 'Tap the + button in the bottom-right corner to log an entry, pick a category, or scan a receipt.',
            icon: <Plus size={44} aria-hidden="true" />,
        },
        {
            title: 'Set Savings Goals',
            description: 'Create goals in Settings to track progress toward your targets and add funds anytime.',
            icon: <Target size={44} aria-hidden="true" />,
        },
        {
            title: 'Bill Reminders',
            description: 'Set up recurring bill reminders in Settings so monthly due dates stay visible.',
            icon: <Bell size={44} aria-hidden="true" />,
        },
        {
            title: 'Templates and Recurring Entries',
            description: 'Save frequent entries as one-tap templates or schedule recurring transactions automatically.',
            icon: <Repeat size={44} aria-hidden="true" />,
        },
        {
            title: 'Ready to Start',
            description: 'Configure light or dark theme, language, salary cycle, and cloud backup anytime in Settings.',
            icon: <Settings size={44} aria-hidden="true" />,
        },
    ];
}

export default function Onboarding() {
    const { language } = useStore();
    const [currentStep, setCurrentStep] = useState(0);
    const [show, setShow] = useState(false);

    useEffect(() => {
        const hasSeenOnboarding = localStorage.getItem('spendwise-onboarding-completed');
        if (!hasSeenOnboarding) {
            setShow(true);
        }
    }, []);

    const steps = getSteps(language);

    const handleComplete = () => {
        localStorage.setItem('spendwise-onboarding-completed', 'true');
        setShow(false);
    };

    useEscapeKey(show, handleComplete);

    const handleNext = () => {
        if (currentStep < steps.length - 1) {
            setCurrentStep(currentStep + 1);
        } else {
            handleComplete();
        }
    };

    const handlePrev = () => {
        if (currentStep > 0) {
            setCurrentStep(currentStep - 1);
        }
    };

    if (!show) return null;

    const step = steps[currentStep];
    const isLast = currentStep === steps.length - 1;

    return (
        <div className="onboarding-overlay" onClick={handleComplete}>
            <div
                className="onboarding-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="onboarding-title"
                onClick={e => e.stopPropagation()}
            >
                <button
                    type="button"
                    className="onboarding-close"
                    onClick={handleComplete}
                    aria-label={t(language, 'close')}
                    title={t(language, 'close')}
                >
                    <X size={20} aria-hidden="true" />
                </button>

                <div className="onboarding-icon" aria-hidden="true">
                    {step.icon}
                </div>

                <h2 id="onboarding-title" className="onboarding-title">{step.title}</h2>
                <p className="onboarding-description">{step.description}</p>

                <div className="onboarding-dots" role="tablist" aria-label="Onboarding steps">
                    {steps.map((s, i) => (
                        <button
                            key={s.title}
                            type="button"
                            role="tab"
                            aria-selected={i === currentStep}
                            aria-label={`${i + 1} / ${steps.length}: ${s.title}`}
                            className={`dot-btn ${i === currentStep ? 'active' : ''}`}
                            onClick={() => setCurrentStep(i)}
                        />
                    ))}
                </div>

                <div className="onboarding-actions">
                    {currentStep > 0 && (
                        <button type="button" onClick={handlePrev} className="onboarding-btn secondary">
                            <ChevronLeft size={16} aria-hidden="true" /> {t(language, 'backStep')}
                        </button>
                    )}
                    <button type="button" onClick={handleNext} className="onboarding-btn primary">
                        {isLast ? t(language, 'startTracking') : t(language, 'nextStep')}
                        {!isLast && <ChevronRight size={16} aria-hidden="true" />}
                    </button>
                </div>

                {!isLast && (
                    <button type="button" className="onboarding-skip" onClick={handleComplete}>
                        {t(language, 'skipTour')}
                    </button>
                )}
            </div>
        </div>
    );
}
