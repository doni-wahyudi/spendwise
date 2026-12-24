import { CheckCircle2, Download, Share } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { t } from '../i18n/translations';

export default function InstallApp() {
    const { language } = useStore();
    const { addToast } = useToast();
    const { canInstall, isInstalled, isIos, promptInstall } = usePwaInstall();

    const handleInstall = async () => {
        const outcome = await promptInstall();
        if (outcome === 'accepted') {
            addToast(t(language, 'installAccepted'), 'success');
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
        </section>
    );
}
