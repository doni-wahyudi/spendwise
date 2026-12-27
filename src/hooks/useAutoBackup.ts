import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { useAuth } from '../store/AuthContext';
import { processSyncQueue } from '../db/sync';
import { downloadFullJsonBackup } from '../utils/dataExport';
import { formatLocalDate } from '../utils/dateUtils';

const AUTO_BACKUP_DATE_KEY = 'spendwise-last-auto-backup-date';
const CHECK_INTERVAL_MS = 60 * 1000; // Check every minute while app is open

function isPastScheduledTime(scheduledHHMM: string): boolean {
    const [hoursStr, minsStr] = scheduledHHMM.split(':');
    const targetHours = Number(hoursStr);
    const targetMins = Number(minsStr);
    if (!Number.isFinite(targetHours) || !Number.isFinite(targetMins)) return false;

    const now = new Date();
    const currentTotal = now.getHours() * 60 + now.getMinutes();
    const targetTotal = targetHours * 60 + targetMins;
    return currentTotal >= targetTotal;
}

/**
 * Runs a daily scheduled backup when Auto-Backup is enabled in Settings.
 * - If signed into Supabase & online: flushes pending cloud sync queue.
 * - Otherwise: downloads a local full JSON backup automatically.
 */
export function useAutoBackup() {
    const { autoBackupEnabled, autoBackupTime, language } = useStore();
    const { user, isConfigured } = useAuth();
    const { addToast } = useToast();
    const runningRef = useRef(false);

    useEffect(() => {
        if (!autoBackupEnabled) return;

        const checkAndRun = async () => {
            if (runningRef.current) return;
            const today = formatLocalDate(new Date());
            const lastDate = localStorage.getItem(AUTO_BACKUP_DATE_KEY);

            if (lastDate === today) return;
            if (!isPastScheduledTime(autoBackupTime)) return;

            runningRef.current = true;
            try {
                if (isConfigured && user && navigator.onLine) {
                    const result = await processSyncQueue();
                    const nowIso = new Date().toISOString();
                    localStorage.setItem(AUTO_BACKUP_DATE_KEY, today);
                    localStorage.setItem('spendwise-last-backup', nowIso);
                    addToast(
                        language === 'id'
                            ? `Auto-backup cloud selesai (${result.processed} item disinkronkan)`
                            : `Cloud auto-backup completed (${result.processed} synced)`,
                        'success'
                    );
                } else {
                    await downloadFullJsonBackup('spendwise-autobackup');
                    const nowIso = new Date().toISOString();
                    localStorage.setItem(AUTO_BACKUP_DATE_KEY, today);
                    localStorage.setItem('spendwise-last-backup', nowIso);
                    addToast(
                        language === 'id'
                            ? 'Auto-backup JSON lokal berhasil diunduh'
                            : 'Local JSON auto-backup downloaded',
                        'info'
                    );
                }
            } catch (err) {
                console.error('Auto-backup error:', err);
            } finally {
                runningRef.current = false;
            }
        };

        void checkAndRun();

        const interval = window.setInterval(() => {
            void checkAndRun();
        }, CHECK_INTERVAL_MS);

        const handleWake = () => {
            if (document.visibilityState === 'visible') {
                void checkAndRun();
            }
        };

        document.addEventListener('visibilitychange', handleWake);
        window.addEventListener('online', handleWake);

        return () => {
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', handleWake);
            window.removeEventListener('online', handleWake);
        };
    }, [autoBackupEnabled, autoBackupTime, isConfigured, user, language, addToast]);
}
