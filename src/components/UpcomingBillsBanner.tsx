import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type BillReminder } from '../db/db';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { formatCurrency } from '../utils/currency';
import { formatLocalDate } from '../utils/dateUtils';
import { haptic } from '../utils/haptic';
import { BellRing, Check, Loader } from 'lucide-react';

function getCurrentYearMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Dashboard alert card showing active bills overdue or due within 3 days
 * that haven't been paid this month, with a 1-tap "Pay Now" action.
 */
export default function UpcomingBillsBanner() {
    const { language, addTransaction } = useStore();
    const { addToast } = useToast();
    const isId = language === 'id';

    const bills = useLiveQuery(() => db.billReminders.toArray());
    const categories = useLiveQuery(() => db.categories.toArray());
    const accounts = useLiveQuery(() => db.accounts.toArray());

    const [payingId, setPayingId] = useState<number | null>(null);
    const toastShownRef = useRef(false);

    const todayDay = new Date().getDate();
    const currentYM = getCurrentYearMonth();

    const dueBills = useMemo(() => {
        if (!bills) return [];
        return bills
            .filter(b => b.isActive && b.lastPaidMonth !== currentYM)
            .map(b => ({ bill: b, diff: b.dueDay - todayDay }))
            .filter(({ diff }) => diff <= 3) // Overdue, due today, or due within 3 days
            .sort((a, b) => a.diff - b.diff);
    }, [bills, currentYM, todayDay]);

    // Show a subtle one-time toast reminder per session if any bill is overdue or due today
    useEffect(() => {
        if (toastShownRef.current || dueBills.length === 0) return;
        const urgentCount = dueBills.filter(d => d.diff <= 0).length;
        if (urgentCount > 0) {
            toastShownRef.current = true;
            addToast(
                isId
                    ? `⏰ ${urgentCount} tagihan jatuh tempo / terlambat bulan ini`
                    : `⏰ ${urgentCount} bill${urgentCount > 1 ? 's' : ''} due today or overdue`,
                'info'
            );
        }
    }, [dueBills, isId, addToast]);

    if (dueBills.length === 0) return null;

    const handlePayNow = async (bill: BillReminder) => {
        if (payingId !== null) return;
        setPayingId(bill.id);
        try {
            const fallbackCat =
                categories?.find(c => c.id === bill.categoryId) ||
                categories?.find(c => c.name.toLowerCase() === 'utilities') ||
                categories?.find(c => c.type === 'expense' || c.type === 'both');

            if (!fallbackCat) {
                addToast(isId ? 'Kategori pengeluaran tidak ditemukan' : 'No expense category found', 'error');
                return;
            }

            const defaultAccount = accounts?.find(a => a.isDefault) || accounts?.[0];

            await addTransaction({
                type: 'expense',
                amount: bill.amount,
                categoryId: fallbackCat.id,
                accountId: defaultAccount?.id,
                date: formatLocalDate(new Date()),
                note: isId ? `Tagihan: ${bill.name}` : `Bill: ${bill.name}`,
                tags: ['bill'],
            });

            await db.billReminders.update(bill.id, {
                lastPaidMonth: currentYM,
                lastNotified: formatLocalDate(new Date()),
            });

            haptic.success();
            addToast(
                isId
                    ? `Tagihan "${bill.name}" dicatat sebagai pengeluaran!`
                    : `Paid "${bill.name}" and logged expense!`,
                'success'
            );
        } catch (err) {
            console.error('Pay bill error:', err);
            addToast(isId ? 'Gagal mencatat pembayaran tagihan' : 'Failed to pay bill', 'error');
        } finally {
            setPayingId(null);
        }
    };

    const getDueLabel = (diff: number) => {
        if (diff < 0) {
            return isId ? `Terlambat ${Math.abs(diff)} hr` : `${Math.abs(diff)}d overdue`;
        }
        if (diff === 0) {
            return isId ? 'Jatuh tempo hari ini' : 'Due today';
        }
        return isId ? `${diff} hari lagi` : `In ${diff}d`;
    };

    return (
        <section className="upcoming-bills-card" aria-label={isId ? 'Pengingat Tagihan' : 'Upcoming Bills'}>
            <div className="upcoming-bills-header">
                <div className="upcoming-bills-title">
                    <BellRing size={16} aria-hidden="true" />
                    <span>
                        {isId
                            ? `Tagihan Mendekati Jatuh Tempo (${dueBills.length})`
                            : `Upcoming & Due Bills (${dueBills.length})`}
                    </span>
                </div>
            </div>

            <div className="upcoming-bills-list">
                {dueBills.map(({ bill, diff }) => (
                    <div key={bill.id} className="upcoming-bill-row">
                        <div className="upcoming-bill-info">
                            <strong>{bill.name}</strong>
                            <span className={`upcoming-bill-due ${diff < 0 ? 'overdue' : 'soon'}`}>
                                {getDueLabel(diff)} · {formatCurrency(bill.amount)}
                            </span>
                        </div>
                        <button
                            type="button"
                            className="pay-bill-btn"
                            onClick={() => void handlePayNow(bill)}
                            disabled={payingId === bill.id}
                        >
                            {payingId === bill.id ? (
                                <Loader size={13} className="spin" aria-hidden="true" />
                            ) : (
                                <Check size={13} aria-hidden="true" />
                            )}
                            <span>{isId ? 'Bayar' : 'Pay Now'}</span>
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}
