import { useCallback, useEffect, useReducer } from 'react';

const CHECK_INTERVAL_MS = 15 * 60 * 1000; // Check every 15 minutes while open

interface UpdateState {
    updateAvailable: boolean;
    isUpdating: boolean;
    isChecking: boolean;
    dismissed: boolean;
    latestBuildId: string | null;
}

const state: UpdateState = {
    updateAvailable: false,
    isUpdating: false,
    isChecking: false,
    dismissed: false,
    latestBuildId: null,
};

let initialized = false;
let swRegistration: ServiceWorkerRegistration | null = null;
let reloading = false;
let intervalId: number | null = null;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

function markUpdateAvailable(latestBuildId?: string | null) {
    const changed =
        !state.updateAvailable ||
        (latestBuildId && state.latestBuildId !== latestBuildId);
    state.updateAvailable = true;
    state.dismissed = false;
    if (latestBuildId) {
        state.latestBuildId = latestBuildId;
    }
    if (changed) notify();
}

function reloadOnce() {
    if (reloading) return;
    reloading = true;
    window.location.reload();
}

async function clearAppCaches() {
    if (!('caches' in window)) return;
    try {
        const keys = await caches.keys();
        await Promise.all(
            keys
                .filter((key) => key.startsWith('spendwise'))
                .map((key) => caches.delete(key))
        );
    } catch {
        // Ignore cache clearing errors before reload
    }
}

function watchRegistration(reg: ServiceWorkerRegistration) {
    swRegistration = reg;

    // A new SW is already installed and waiting (e.g. from previous tab visit)
    if (reg.waiting && navigator.serviceWorker.controller) {
        markUpdateAvailable();
    }

    reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;

        installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                markUpdateAvailable();
            }
        });
    });
}

async function checkVersionFile(): Promise<boolean> {
    if (import.meta.env.DEV) return false;
    try {
        const url = `${import.meta.env.BASE_URL}version.json?t=${Date.now()}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return false;
        const data = (await res.json()) as { buildId?: string };
        if (
            typeof data.buildId === 'string' &&
            data.buildId.length > 0 &&
            typeof __APP_BUILD_ID__ === 'string' &&
            data.buildId !== __APP_BUILD_ID__
        ) {
            markUpdateAvailable(data.buildId);
            return true;
        }
    } catch {
        // Offline or unreachable — fail silently
    }
    return false;
}

export async function checkForAppUpdates(): Promise<'available' | 'up-to-date' | 'error'> {
    if (typeof window === 'undefined' || state.isChecking) {
        return state.updateAvailable ? 'available' : 'up-to-date';
    }

    state.isChecking = true;
    notify();

    try {
        if (swRegistration) {
            await swRegistration.update().catch(() => undefined);
            if (swRegistration.waiting && navigator.serviceWorker.controller) {
                markUpdateAvailable();
                return 'available';
            }
        }

        const foundViaVersionFile = await checkVersionFile();
        return foundViaVersionFile || state.updateAvailable ? 'available' : 'up-to-date';
    } catch {
        return 'error';
    } finally {
        state.isChecking = false;
        notify();
    }
}

export function attachServiceWorkerRegistration(reg: ServiceWorkerRegistration) {
    watchRegistration(reg);
    // Run an initial check right after registration attaches
    void checkVersionFile();
}

function initAppUpdateListener() {
    if (initialized || typeof window === 'undefined') return;
    initialized = true;

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (state.isUpdating) {
                reloadOnce();
            }
        });
    }

    const handleVisibilityOrOnline = () => {
        if (document.visibilityState === 'visible') {
            void checkForAppUpdates();
        }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('online', handleVisibilityOrOnline);

    if (intervalId === null) {
        intervalId = window.setInterval(() => {
            if (navigator.onLine) {
                void checkForAppUpdates();
            }
        }, CHECK_INTERVAL_MS);
    }

    // Also kick off a version check once the app mounts
    if (!import.meta.env.DEV) {
        void checkVersionFile();
    }
}

export function useAppUpdate() {
    const [, rerender] = useReducer((count: number) => count + 1, 0);

    useEffect(() => {
        initAppUpdateListener();
        const listener = () => rerender();
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    }, []);

    const applyUpdate = useCallback(async () => {
        if (state.isUpdating) return;
        state.isUpdating = true;
        notify();

        const waiting = swRegistration?.waiting;
        if (waiting) {
            // Fallback reload if controllerchange does not fire within 2.5s
            window.setTimeout(async () => {
                await clearAppCaches();
                reloadOnce();
            }, 2500);
            waiting.postMessage({ type: 'SKIP_WAITING' });
            return;
        }

        // No waiting SW (e.g. detected via version.json) — clear caches and reload fresh
        await clearAppCaches();
        if (swRegistration) {
            await swRegistration.update().catch(() => undefined);
            if (swRegistration.waiting) {
                swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
                window.setTimeout(() => reloadOnce(), 1500);
                return;
            }
        }
        reloadOnce();
    }, []);

    const dismissUpdate = useCallback(() => {
        state.dismissed = true;
        notify();
    }, []);

    return {
        updateAvailable: state.updateAvailable,
        showBanner: state.updateAvailable && !state.dismissed,
        isUpdating: state.isUpdating,
        isChecking: state.isChecking,
        currentBuildId: typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev',
        applyUpdate,
        dismissUpdate,
        checkForUpdates: checkForAppUpdates,
    };
}
