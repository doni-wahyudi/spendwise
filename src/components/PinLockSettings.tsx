import { useState } from 'react';
import { Lock, Eye, EyeOff, ShieldCheck, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { hashPin } from '../utils/privacy';

export default function PinLockSettings() {
    const { language, hideBalances, toggleHideBalances, pinHash, setPinHash } = useStore();
    const { addToast } = useToast();
    const isId = language === 'id';

    const [showPinForm, setShowPinForm] = useState(false);
    const [newPin, setNewPin] = useState('');
    const [confirmPin, setConfirmPin] = useState('');

    const handleSavePin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!/^\d{4}$/.test(newPin)) {
            addToast(isId ? 'PIN harus tepat 4 angka' : 'PIN must be exactly 4 digits', 'error');
            return;
        }
        if (newPin !== confirmPin) {
            addToast(isId ? 'Konfirmasi PIN tidak cocok' : 'PIN confirmation does not match', 'error');
            return;
        }

        const hashed = await hashPin(newPin);
        setPinHash(hashed);
        setNewPin('');
        setConfirmPin('');
        setShowPinForm(false);
        addToast(isId ? 'Kunci PIN diaktifkan!' : 'PIN lock enabled!', 'success');
    };

    const handleRemovePin = () => {
        if (!confirm(isId ? 'Nonaktifkan kunci PIN aplikasi?' : 'Disable app PIN lock?')) return;
        setPinHash(null);
        setShowPinForm(false);
        addToast(isId ? 'Kunci PIN dinonaktifkan' : 'PIN lock disabled', 'info');
    };

    return (
        <section className="settings-section privacy-settings">
            <h3>
                <ShieldCheck size={18} aria-hidden="true" />{' '}
                {isId ? 'Privasi & Keamanan' : 'Privacy & Security'}
            </h3>

            <div className="setting-row">
                <label htmlFor="hide-balance-toggle" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {hideBalances ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                    {isId ? 'Sembunyikan Saldo (Blur)' : 'Hide Balances'}
                </label>
                <label className="toggle-switch">
                    <input
                        id="hide-balance-toggle"
                        type="checkbox"
                        checked={hideBalances}
                        onChange={toggleHideBalances}
                    />
                    <span className="slider"></span>
                </label>
            </div>

            <div className="setting-row" style={{ marginTop: '0.65rem' }}>
                <div>
                    <strong style={{ fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Lock size={14} aria-hidden="true" />
                        {isId ? 'Kunci PIN Lokal (4 Digit)' : 'Local PIN Lock (4 Digits)'}
                    </strong>
                    <p className="settings-description" style={{ margin: '2px 0 0' }}>
                        {pinHash
                            ? isId ? 'Aktif — PIN diminta saat membuka aplikasi.' : 'Active — PIN required when opening the app.'
                            : isId ? 'Lindungi catatan keuangan di perangkat Anda dengan PIN.' : 'Protect your financial data on this device with a PIN.'}
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                    <button
                        type="button"
                        className="export-btn"
                        onClick={() => setShowPinForm(v => !v)}
                    >
                        {pinHash
                            ? isId ? 'Ubah PIN' : 'Change PIN'
                            : isId ? 'Atur PIN' : 'Set PIN'}
                    </button>
                    {pinHash && (
                        <button
                            type="button"
                            className="delete-cat-btn"
                            onClick={handleRemovePin}
                            title={isId ? 'Hapus PIN' : 'Remove PIN'}
                            aria-label={isId ? 'Hapus PIN' : 'Remove PIN'}
                        >
                            <Trash2 size={14} aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>

            {showPinForm && (
                <form onSubmit={handleSavePin} className="pin-setup-form">
                    <div className="form-row two-col">
                        <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            placeholder={isId ? 'PIN 4 digit' : '4-digit PIN'}
                            value={newPin}
                            onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            required
                        />
                        <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            placeholder={isId ? 'Ulangi PIN' : 'Confirm PIN'}
                            value={confirmPin}
                            onChange={e => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            required
                        />
                    </div>
                    <div className="form-actions">
                        <button type="button" className="cancel-btn" onClick={() => setShowPinForm(false)}>
                            {isId ? 'Batal' : 'Cancel'}
                        </button>
                        <button type="submit" className="submit-btn">
                            {isId ? 'Simpan PIN' : 'Save PIN'}
                        </button>
                    </div>
                </form>
            )}
        </section>
    );
}
