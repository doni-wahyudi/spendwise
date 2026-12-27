import { useState, useEffect, useCallback } from 'react';
import { Lock, Delete } from 'lucide-react';
import { useStore } from '../store/useStore';
import { hashPin } from '../utils/privacy';
import { haptic } from '../utils/haptic';

interface PinLockScreenProps {
    pinHash: string;
    onUnlock: () => void;
}

const PIN_LENGTH = 4;

export default function PinLockScreen({ pinHash, onUnlock }: PinLockScreenProps) {
    const { language } = useStore();
    const isId = language === 'id';
    const [digits, setDigits] = useState('');
    const [error, setError] = useState(false);

    const verifyPin = useCallback(async (candidate: string) => {
        const candidateHash = await hashPin(candidate);
        if (candidateHash === pinHash) {
            haptic.success();
            onUnlock();
        } else {
            haptic.error();
            setError(true);
            window.setTimeout(() => {
                setDigits('');
                setError(false);
            }, 450);
        }
    }, [pinHash, onUnlock]);

    const handleDigit = useCallback((num: string) => {
        if (error) return;
        setDigits(prev => {
            if (prev.length >= PIN_LENGTH) return prev;
            const next = prev + num;
            haptic.tap();
            if (next.length === PIN_LENGTH) {
                void verifyPin(next);
            }
            return next;
        });
    }, [error, verifyPin]);

    const handleBackspace = useCallback(() => {
        if (error) return;
        haptic.tap();
        setDigits(prev => prev.slice(0, -1));
    }, [error]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key >= '0' && e.key <= '9') {
                handleDigit(e.key);
            } else if (e.key === 'Backspace') {
                handleBackspace();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleDigit, handleBackspace]);

    return (
        <div className="pin-lock-overlay" role="dialog" aria-modal="true" aria-label="PIN Lock">
            <div className={`pin-lock-card ${error ? 'shake' : ''}`}>
                <div className="pin-lock-icon" aria-hidden="true">
                    <Lock size={24} />
                </div>
                <h2>SpendWise</h2>
                <p className="pin-lock-subtitle">
                    {error
                        ? isId ? 'PIN salah. Coba lagi.' : 'Incorrect PIN. Try again.'
                        : isId ? 'Masukkan 4 digit PIN untuk membuka' : 'Enter your 4-digit PIN to unlock'}
                </p>

                <div className="pin-dots" aria-label={`${digits.length} of ${PIN_LENGTH} digits entered`}>
                    {Array.from({ length: PIN_LENGTH }).map((_, i) => (
                        <span
                            key={i}
                            className={`pin-dot ${i < digits.length ? 'filled' : ''} ${error ? 'error' : ''}`}
                        />
                    ))}
                </div>

                <div className="pin-keypad">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => (
                        <button
                            key={n}
                            type="button"
                            className="pin-key"
                            onClick={() => handleDigit(n)}
                        >
                            {n}
                        </button>
                    ))}
                    <div className="pin-key-spacer" />
                    <button
                        type="button"
                        className="pin-key"
                        onClick={() => handleDigit('0')}
                    >
                        0
                    </button>
                    <button
                        type="button"
                        className="pin-key backspace"
                        onClick={handleBackspace}
                        aria-label={isId ? 'Hapus digit' : 'Delete digit'}
                    >
                        <Delete size={20} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </div>
    );
}
