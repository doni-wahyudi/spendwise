import { CheckCircle2, Download, RefreshCw, Share } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useAppUpdate } from '../hooks/useAppUpdate';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { t } from '../i18n/translations';

export default function InstallApp() {
    const { language } = useStore();
    const { addToast } = useToast();
    const { canInstall, isInstalled, isIos, promptInstall } = usePwaInstall();
    const { updateAvailable, isChecking, isUpdating, applyUpdate, checkForUpdates } = useAppUpdate();

    const handleInstall = async () => {
        const outcome = await promptInstall();
        if (outcome === 'accepted') {
            addToast(t(language, 'installAccepted'), 'success');
        }
    };

    const handleCheckUpdates = async () => {
        const result = await checkForUpdates();
        if (result === 'available') {
            addToast(t(language, 'updateAvailableTitle'), 'info');
        } else if (result === 'up-to-date') {
            addToast(t(language, 'upToDate'), 'success');
        } else {
            addToast(t(language, 'updateCheckFailed'), 'error');
        }
    };

    return (
        <section className="settings-section">
            <h3>
                <Download size={18} aria-hidden="true" /> {t(language, 'installApp')}
            </h3>

            {isInstalled ? (
                <p className="settings-description install-status-success">
                    <CheckCircle2 size={16} aria-hidden="true" /> {t(language, 'installInstalled')}
                </p>
            ) : isIos ? (
                <p className="settings-description install-hint">
                    <Share size={16} aria-hidden="true" /> {t(language, 'installIosHint')}
                </p>
            ) : (
                <>
                    <p className="settings-description">{t(language, 'installAppDesc')}</p>
                    <div className="export-buttons">
                        <button
                            type="button"
                            className="export-btn"
                            onClick={handleInstall}
                            disabled={!canInstall}
                        >
                            <Download size={16} aria-hidden="true" />
                            {t(language, 'installAction')}
                        </button>
                    </div>
                    {!canInstall && (
                        <p className="settings-description">{t(language, 'installUnavailable')}</p>
                    )}
                </>
            )}

            <div className="app-update-settings-row">
                <span className="settings-description">
                    {updateAvailable
                        ? t(language, 'updateAvailableDesc')
                        : t(language, 'upToDate')}
                </span>
                {updateAvailable ? (
                    <button
                        type="button"
                        className="export-btn app-update-settings-btn"
                        onClick={() => void applyUpdate()}
                        disabled={isUpdating}
                    >
                        <RefreshCw size={15} className={isUpdating ? 'spin' : undefined} aria-hidden="true" />
                        {isUpdating ? t(language, 'updatingApp') : t(language, 'refreshApp')}
                    </button>
                ) : (
                    <button
                        type="button"
                        className="export-btn"
                        onClick={() => void handleCheckUpdates()}
                        disabled={isChecking}
                    >
                        <RefreshCw size={15} className={isChecking ? 'spin' : undefined} aria-hidden="true" />
                        {isChecking ? t(language, 'checkingUpdates') : t(language, 'checkForUpdates')}
                    </button>
                )}
            </div>
        </section>
    );
}

