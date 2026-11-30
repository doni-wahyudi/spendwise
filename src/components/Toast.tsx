import { useToast } from '../store/useToast';
import { useStore } from '../store/useStore';
import { t } from '../i18n/translations';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';

const icons = {
    success: <CheckCircle size={18} aria-hidden="true" />,
    error: <AlertCircle size={18} aria-hidden="true" />,
    info: <Info size={18} aria-hidden="true" />
};

export default function Toast() {
    const { toasts, removeToast } = useToast();
    const { language } = useStore();

    if (toasts.length === 0) return null;

    return (
        <div className="toast-container" role="status" aria-live="polite" aria-atomic="false">
            {toasts.map(toast => (
                <div
                    key={toast.id}
                    className={`toast toast-${toast.type}`}
                    role={toast.type === 'error' ? 'alert' : 'status'}
                >
                    <span className="toast-icon">{icons[toast.type]}</span>
                    <span className="toast-message">{toast.message}</span>
                    <button
                        type="button"
                        onClick={() => removeToast(toast.id)}
                        className="toast-close"
                        aria-label={t(language, 'close')}
                        title={t(language, 'close')}
                    >
                        <X size={14} aria-hidden="true" />
                    </button>
                </div>
            ))}
        </div>
    );
}
