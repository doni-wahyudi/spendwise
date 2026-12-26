import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useAppUpdate } from '../hooks/useAppUpdate';
import { useStore } from '../store/useStore';
import { t } from '../i18n/translations';

export default function UpdateBanner() {
    const { language } = useStore();
    const { showBanner, isUpdating, applyUpdate, dismissUpdate } = useAppUpdate();

    if (!showBanner) return null;

    return (
        <div
            className="app-update-banner"
            role="status"
            aria-live="polite"
            aria-atomic="true"
        >
            <div className="app-update-content">
                <div className="app-update-icon" aria-hidden="true">
                    <Sparkles size={16} />
                </div>
                <div className="app-update-text">
                    <strong>{t(language, 'updateAvailableTitle')}</strong>
                    <span>{t(language, 'updateAvailableDesc')}</span>
                </div>
            </div>
            <div className="app-update-actions">
                <button
                    type="button"
                    className="app-update-refresh-btn"
                    onClick={() => void applyUpdate()}
                    disabled={isUpdating}
                >
                    <RefreshCw
                        size={14}
                        className={isUpdating ? 'spin' : undefined}
                        aria-hidden="true"
                    />
                    <span>
                        {isUpdating
                            ? t(language, 'updatingApp')
                            : t(language, 'refreshApp')}
                    </span>
                </button>
                <button
                    type="button"
                    className="app-update-close-btn"
                    onClick={dismissUpdate}
                    disabled={isUpdating}
                    aria-label={t(language, 'close')}
                    title={t(language, 'close')}
                >
                    <X size={16} aria-hidden="true" />
                </button>
            </div>
        </div>
    );
}
