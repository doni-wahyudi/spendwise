import { useState, useRef, useEffect } from 'react';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { useStore } from '../store/useStore';
import { useEscapeKey } from '../hooks/useEscapeKey';
import {
    Cloud,
    CloudOff,
    Check,
    RefreshCw,
    WifiOff,
    AlertCircle,
    X,
    Database,
    LogIn
} from 'lucide-react';
import { t } from '../i18n/translations';

interface SyncStatusBadgeProps {
    onOpenSettings?: () => void;
}

export default function SyncStatusBadge({ onOpenSettings }: SyncStatusBadgeProps) {
    const {
        pendingCount,
        isOnline,
        isSyncing,
        lastSyncTime,
        user,
        syncNow
    } = useSyncStatus();

    const { language } = useStore();
    const [showModal, setShowModal] = useState(false);
    const [syncErr, setSyncErr] = useState<string | null>(null);
    const modalRef = useRef<HTMLDivElement>(null);

    useEscapeKey(showModal, () => setShowModal(false));

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
                setShowModal(false);
            }
        };
        if (showModal) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showModal]);

    const handleManualSync = async () => {
        setSyncErr(null);
        try {
            await syncNow(true);
        } catch (err) {
            setSyncErr(err instanceof Error ? err.message : t(language, 'syncError'));
        }
    };

    const formattedLastSync = lastSyncTime
        ? new Date(lastSyncTime).toLocaleTimeString(language === 'id' ? 'id-ID' : 'en-US', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
          })
        : null;

    const renderBadge = () => {
        if (isSyncing) {
            return (
                <button
                    type="button"
                    className="sync-badge syncing"
                    onClick={() => setShowModal(true)}
                    title={t(language, 'syncing')}
                    aria-label={t(language, 'syncing')}
                >
                    <RefreshCw size={13} className="spin" aria-hidden="true" />
                    <span className="sync-badge-text">{t(language, 'syncing')}</span>
                </button>
            );
        }

        if (!isOnline) {
            return (
                <button
                    type="button"
                    className="sync-badge offline"
                    onClick={() => setShowModal(true)}
                    title={t(language, 'offlineMode')}
                >
                    <WifiOff size={13} aria-hidden="true" />
                    <span className="sync-badge-text">{t(language, 'offlineLabel')}</span>
                    {pendingCount > 0 && <span className="sync-count-pill">{pendingCount}</span>}
                </button>
            );
        }

        if (pendingCount > 0) {
            return (
                <button
                    type="button"
                    className="sync-badge pending"
                    onClick={() => setShowModal(true)}
                    title={`${pendingCount} ${t(language, 'recordsUnsynced')}`}
                >
                    <CloudOff size={13} aria-hidden="true" />
                    <span className="sync-badge-text">
                        {pendingCount} {t(language, 'unsyncedShort')}
                    </span>
                    <span className="sync-count-pill warning">{pendingCount}</span>
                </button>
            );
        }

        if (user) {
            return (
                <button
                    type="button"
                    className="sync-badge synced"
                    onClick={() => setShowModal(true)}
                    title={t(language, 'allSynced')}
                >
                    <Check size={13} aria-hidden="true" />
                    <Cloud size={13} aria-hidden="true" />
                    <span className="sync-badge-text">{t(language, 'allSynced')}</span>
                </button>
            );
        }

        return (
            <button
                type="button"
                className="sync-badge local"
                onClick={() => setShowModal(true)}
                title={t(language, 'notSignedIn')}
            >
                <Cloud size={13} aria-hidden="true" />
                <span className="sync-badge-text">{t(language, 'localModeShort')}</span>
            </button>
        );
    };

    return (
        <div className="sync-badge-container">
            {renderBadge()}

            {showModal && (
                <div className="modal-overlay sync-modal-overlay">
                    <div
                        className="modal-content sync-detail-modal"
                        ref={modalRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="sync-modal-title"
                    >
                        <div className="modal-header">
                            <h3 id="sync-modal-title">
                                <Cloud size={18} aria-hidden="true" /> {t(language, 'syncDetails')}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowModal(false)}
                                aria-label={t(language, 'close')}
                                title={t(language, 'close')}
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>

                        <div className="sync-detail-body">
                            <div className="sync-info-card">
                                <div className="sync-info-row">
                                    <span className="sync-info-label">
                                        {t(language, 'cloudAccountLabel')}:
                                    </span>
                                    <span className="sync-info-val highlight">
                                        {user ? user.email : t(language, 'notSignedInShort')}
                                    </span>
                                </div>
                                <div className="sync-info-row">
                                    <span className="sync-info-label">
                                        {t(language, 'connectionLabel')}:
                                    </span>
                                    <span className={`sync-info-val ${isOnline ? 'online' : 'offline'}`}>
                                        <span className={`status-dot ${isOnline ? 'online' : 'offline'}`} aria-hidden="true" />
                                        {isOnline ? t(language, 'onlineLabel') : t(language, 'offlineLabel')}
                                    </span>
                                </div>
                                {formattedLastSync && (
                                    <div className="sync-info-row">
                                        <span className="sync-info-label">{t(language, 'lastSynced')}:</span>
                                        <span className="sync-info-val">{formattedLastSync}</span>
                                    </div>
                                )}
                            </div>

                            {syncErr && (
                                <div className="form-error" role="alert">
                                    {syncErr}
                                </div>
                            )}

                            <div className={`sync-status-box ${pendingCount > 0 ? 'warning' : user ? 'success' : 'info'}`}>
                                {isSyncing ? (
                                    <div className="sync-status-text">
                                        <RefreshCw size={20} className="spin icon-sync" aria-hidden="true" />
                                        <div>
                                            <strong>{t(language, 'syncing')}</strong>
                                            <p>{t(language, 'syncingConnecting')}</p>
                                        </div>
                                    </div>
                                ) : pendingCount > 0 ? (
                                    <div className="sync-status-text">
                                        <AlertCircle size={20} className="icon-warning" aria-hidden="true" />
                                        <div>
                                            <strong>
                                                {pendingCount} {t(language, 'recordsUnsynced')}
                                            </strong>
                                            <p>{t(language, 'unsyncedSafeHint')}</p>
                                        </div>
                                    </div>
                                ) : user ? (
                                    <div className="sync-status-text">
                                        <Check size={20} className="icon-success" aria-hidden="true" />
                                        <div>
                                            <strong>{t(language, 'allSynced')}</strong>
                                            <p>{t(language, 'allSyncedHint')}</p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="sync-status-text">
                                        <Database size={20} className="icon-info" aria-hidden="true" />
                                        <div>
                                            <strong>{t(language, 'localModeTitle')}</strong>
                                            <p>{t(language, 'localModeHint')}</p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="sync-modal-actions">
                                {user ? (
                                    <button
                                        type="button"
                                        className="sync-action-btn primary"
                                        onClick={handleManualSync}
                                        disabled={isSyncing || !isOnline}
                                    >
                                        <RefreshCw size={15} className={isSyncing ? 'spin' : ''} aria-hidden="true" />
                                        <span>{isSyncing ? t(language, 'syncing') : t(language, 'syncNow')}</span>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="sync-action-btn primary"
                                        onClick={() => {
                                            setShowModal(false);
                                            onOpenSettings?.();
                                        }}
                                    >
                                        <LogIn size={15} aria-hidden="true" />
                                        <span>{t(language, 'openCloudSettings')}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
