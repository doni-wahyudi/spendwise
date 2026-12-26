import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './styles/unified.css'
import { seedDatabase } from './db/seed'
import { seedAccounts } from './db/seedAccounts'
import { processRecurringTransactions } from './db/recurring'
import { AuthProvider } from './store/AuthContext'
import { attachServiceWorkerRegistration } from './hooks/useAppUpdate'
import './db/sync'

// Initialize DB seeding
seedDatabase();
seedAccounts();

// Process any due recurring transactions
processRecurringTransactions().then(count => {
    if (count > 0) {
        console.log(`Generated ${count} recurring transaction(s)`);
    }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <AuthProvider>
            <App />
        </AuthProvider>
    </React.StrictMode>,
)

// Register Service Worker for installability, offline support, and update notifications.
// Dev registrations use a bypass mode so Vite HMR is not cached.
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        const swUrl = import.meta.env.DEV
            ? `${import.meta.env.BASE_URL}sw.js?dev=1`
            : `${import.meta.env.BASE_URL}sw.js`;
        navigator.serviceWorker.register(swUrl, {
            scope: import.meta.env.BASE_URL,
            updateViaCache: 'none',
        })
            .then((reg) => {
                console.log('ServiceWorker registration successful with scope: ', reg.scope);
                if (!import.meta.env.DEV) {
                    attachServiceWorkerRegistration(reg);
                }
            })
            .catch((err) => {
                console.error('ServiceWorker registration failed: ', err);
            });
    });
}

