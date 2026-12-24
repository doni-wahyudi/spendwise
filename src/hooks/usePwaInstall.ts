import { useCallback, useEffect, useReducer } from 'react';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let isInstalled = false;
let initialized = false;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

const readStandalone = () => {
    if (typeof window === 'undefined') return false;
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
};

const initPwaInstall = () => {
    if (initialized || typeof window === 'undefined') return;
    initialized = true;
    isInstalled = readStandalone();

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredPrompt = event as BeforeInstallPromptEvent;
        notify();
    });

    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        isInstalled = true;
        notify();
    });

    window.matchMedia('(display-mode: standalone)').addEventListener('change', () => {
        isInstalled = readStandalone();
        notify();
    });
};

export function usePwaInstall() {
    const [, rerender] = useReducer((count: number) => count + 1, 0);

    useEffect(() => {
        initPwaInstall();
        const listener = () => rerender();
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    }, []);

    const promptInstall = useCallback(async (): Promise<InstallOutcome> => {
        if (!deferredPrompt) return 'unavailable';
        const promptEvent = deferredPrompt;
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        deferredPrompt = null;
        notify();
        return outcome;
    }, []);

    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isIosDevice =
        /iphone|ipad|ipod/i.test(userAgent) ||
        (/Macintosh/i.test(userAgent) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);

    return {
        canInstall: deferredPrompt !== null,
        isInstalled,
        isIos: isIosDevice && !isInstalled,
        promptInstall,
    };
}

initPwaInstall();
