import { Globe, Check } from 'lucide-react';
import { useStore } from '../store/useStore';
import { t } from '../i18n/translations';

const LANGUAGES = [
    {
        code: 'id' as const,
        codeBadge: 'ID',
        label: 'Indonesia',
        nativeLabel: 'Bahasa Indonesia',
        description: 'Tampilan dalam Bahasa Indonesia',
    },
    {
        code: 'en' as const,
        codeBadge: 'EN',
        label: 'English',
        nativeLabel: 'English (US)',
        description: 'Display in English',
    },
];

export default function LanguageToggle() {
    const { language, setLanguage } = useStore();

    return (
        <section className="settings-section lang-section">
            <div className="lang-section-header">
                <div className="lang-section-icon" aria-hidden="true">
                    <Globe size={18} />
                </div>
                <div>
                    <h3 className="lang-section-title">{t(language, 'language')}</h3>
                    <p className="lang-section-sub">
                        {language === 'id' ? 'Pilih bahasa tampilan aplikasi' : 'Choose your display language'}
                    </p>
                </div>
            </div>

            <div className="lang-option-grid">
                {LANGUAGES.map((lang) => {
                    const isActive = language === lang.code;
                    return (
                        <button
                            key={lang.code}
                            type="button"
                            className={`lang-option-card ${isActive ? 'lang-option-active' : ''}`}
                            onClick={() => setLanguage(lang.code)}
                            aria-pressed={isActive}
                        >
                            <span className="lang-flag" aria-hidden="true">
                                {lang.codeBadge}
                            </span>
                            <span className="lang-name">{lang.nativeLabel}</span>
                            <span className="lang-desc">{lang.description}</span>
                            {isActive && (
                                <span className="lang-active-badge">
                                    <Check size={12} aria-hidden="true" /> {t(language, 'activeStatus')}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
