import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { formatCurrency, formatNumber, parseFormattedNumber } from '../utils/currency';
import { formatLocalDate } from '../utils/dateUtils';
import { Split, Plus, Trash2, Check, Users } from 'lucide-react';

interface SplitItem {
    categoryId: string;
    amount: string;
    note: string;
}

interface FriendShare {
    personName: string;
    amount: string;
}

type SplitMode = 'categories' | 'friends';

export default function SplitTransaction() {
    const { addTransaction, language } = useStore();
    const { addToast } = useToast();
    const isId = language === 'id';
    const categories = useLiveQuery(() => db.categories.toArray());
    const accounts = useLiveQuery(() => db.accounts.toArray());

    const [showForm, setShowForm] = useState(false);
    const [mode, setMode] = useState<SplitMode>('categories');
    const [totalAmount, setTotalAmount] = useState('');
    const [date, setDate] = useState(formatLocalDate(new Date()));
    const [accountId, setAccountId] = useState('');

    // Mode 1: Split across categories
    const [splits, setSplits] = useState<SplitItem[]>([
        { categoryId: '', amount: '', note: '' },
        { categoryId: '', amount: '', note: '' }
    ]);

    // Mode 2: Split bill with friends -> auto-create Ledger Receivables
    const [billCategoryId, setBillCategoryId] = useState('');
    const [billNote, setBillNote] = useState('');
    const [myShare, setMyShare] = useState('');
    const [friends, setFriends] = useState<FriendShare[]>([
        { personName: '', amount: '' }
    ]);

    const expenseCategories = categories?.filter(c => c.type === 'expense' || c.type === 'both');

    const resetForm = () => {
        setTotalAmount('');
        setDate(formatLocalDate(new Date()));
        setAccountId('');
        setSplits([
            { categoryId: '', amount: '', note: '' },
            { categoryId: '', amount: '', note: '' }
        ]);
        setBillCategoryId('');
        setBillNote('');
        setMyShare('');
        setFriends([{ personName: '', amount: '' }]);
        setShowForm(false);
    };

    const updateSplit = (index: number, field: keyof SplitItem, value: string) => {
        setSplits(prev => {
            const newSplits = [...prev];
            newSplits[index] = { ...newSplits[index], [field]: value };
            return newSplits;
        });
    };

    const addSplit = () => {
        setSplits(prev => [...prev, { categoryId: '', amount: '', note: '' }]);
    };

    const removeSplit = (index: number) => {
        if (splits.length <= 2) return;
        setSplits(prev => prev.filter((_, i) => i !== index));
    };

    const updateFriend = (index: number, field: keyof FriendShare, value: string) => {
        setFriends(prev => {
            const next = [...prev];
            next[index] = { ...next[index], [field]: value };
            return next;
        });
    };

    const addFriend = () => {
        setFriends(prev => [...prev, { personName: '', amount: '' }]);
    };

    const removeFriend = (index: number) => {
        if (friends.length <= 1) return;
        setFriends(prev => prev.filter((_, i) => i !== index));
    };

    const handleSplitEqually = () => {
        const total = parseFormattedNumber(totalAmount);
        if (total <= 0) return;
        const peopleCount = friends.length + 1; // me + friends
        const perPerson = Math.floor(total / peopleCount);
        const remainder = total - perPerson * peopleCount;

        setMyShare(formatNumber((perPerson + remainder).toString()));
        setFriends(prev =>
            prev.map(f => ({ ...f, amount: formatNumber(perPerson.toString()) }))
        );
    };

    const calculateRemaining = () => {
        const total = parseFormattedNumber(totalAmount);
        if (mode === 'friends') {
            const friendsSum = friends.reduce((s, f) => s + parseFormattedNumber(f.amount), 0);
            return total - parseFormattedNumber(myShare) - friendsSum;
        }
        const sumSplits = splits.reduce((sum, s) => sum + parseFormattedNumber(s.amount), 0);
        return total - sumSplits;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const remaining = calculateRemaining();
        if (Math.abs(remaining) > 1) {
            addToast(isId ? 'Jumlah pecahan belum sesuai total!' : 'Split amounts don\'t match total!', 'error');
            return;
        }

        if (mode === 'friends') {
            const total = parseFormattedNumber(totalAmount);
            const validFriends = friends.filter(
                f => f.personName.trim() && parseFormattedNumber(f.amount) > 0
            );
            if (!billCategoryId) {
                addToast(isId ? 'Pilih kategori pengeluaran' : 'Select an expense category', 'error');
                return;
            }
            if (validFriends.length === 0) {
                addToast(isId ? 'Tambahkan minimal 1 teman' : 'Add at least 1 friend', 'error');
                return;
            }

            const selectedAccId = accountId ? parseInt(accountId, 10) : undefined;
            const txId = await addTransaction({
                type: 'expense',
                amount: total,
                categoryId: parseInt(billCategoryId, 10),
                accountId: selectedAccId,
                date,
                note: billNote.trim()
                    ? `[Split] ${billNote.trim()}`
                    : isId ? '[Split] Patungan' : '[Split] Shared bill',
                tags: ['split-bill'],
            });

            // Auto-create Ledger Receivables for each friend's share
            for (const friend of validFriends) {
                await db.ledger.add({
                    type: 'receivable',
                    personName: friend.personName.trim(),
                    amount: parseFormattedNumber(friend.amount),
                    note: billNote.trim()
                        ? `Split bill: ${billNote.trim()}`
                        : isId ? `Patungan (${date})` : `Split bill (${date})`,
                    isPaid: false,
                    createdAt: Date.now(),
                    accountId: selectedAccId,
                    initialTransactionId: txId,
                });
            }

            addToast(
                isId
                    ? `Pengeluaran dicatat + ${validFriends.length} piutang dibuat di Buku Besar!`
                    : `Expense logged + ${validFriends.length} receivable${validFriends.length > 1 ? 's' : ''} added to Ledger!`,
                'success'
            );
            resetForm();
            return;
        }

        const validSplits = splits.filter(s => s.categoryId && parseFormattedNumber(s.amount) > 0);
        if (validSplits.length < 2) {
            addToast('Add at least 2 split items', 'error');
            return;
        }

        for (const split of validSplits) {
            await addTransaction({
                type: 'expense',
                amount: parseFormattedNumber(split.amount),
                categoryId: parseInt(split.categoryId),
                accountId: accountId ? parseInt(accountId) : undefined,
                date,
                note: split.note || undefined
            });
        }

        addToast(`Split into ${validSplits.length} transactions!`, 'success');
        resetForm();
    };

    const autoDistribute = () => {
        const remaining = calculateRemaining();
        if (remaining <= 0) return;

        if (mode === 'friends') {
            if (!myShare || parseFormattedNumber(myShare) === 0) {
                setMyShare(formatNumber(remaining.toString()));
                return;
            }
            const idx = friends.findIndex(f => !f.amount || parseFormattedNumber(f.amount) === 0);
            if (idx !== -1) {
                updateFriend(idx, 'amount', formatNumber(remaining.toString()));
            }
            return;
        }

        const lastEmptyIndex = [...splits].reverse().findIndex(s => !s.amount || parseFormattedNumber(s.amount) === 0);
        if (lastEmptyIndex === -1) return;

        const actualIndex = splits.length - 1 - lastEmptyIndex;
        updateSplit(actualIndex, 'amount', formatNumber(remaining.toString()));
    };

    if (!categories) {
        return <div className="skeleton" style={{ height: 100 }} />;
    }

    const remaining = calculateRemaining();

    return (
        <section className="settings-section split-transaction">
            <div className="section-header">
                <h3><Split size={18} aria-hidden="true" /> {isId ? 'Split Transaksi & Patungan' : 'Split Transaction & Bill'}</h3>
                <button type="button" onClick={() => setShowForm(!showForm)} className="add-btn">
                    {showForm ? '×' : <Plus size={16} />}
                </button>
            </div>

            {showForm && (
                <form onSubmit={handleSubmit} className="split-form">
                    <div className="split-mode-toggle">
                        <button
                            type="button"
                            className={mode === 'categories' ? 'active' : ''}
                            onClick={() => setMode('categories')}
                        >
                            <Split size={14} aria-hidden="true" />
                            <span>{isId ? 'Split Kategori' : 'Categories'}</span>
                        </button>
                        <button
                            type="button"
                            className={mode === 'friends' ? 'active' : ''}
                            onClick={() => setMode('friends')}
                        >
                            <Users size={14} aria-hidden="true" />
                            <span>{isId ? 'Patungan → Piutang' : 'Friends → Ledger'}</span>
                        </button>
                    </div>

                    <div className="split-header">
                        <input
                            type="text"
                            inputMode="numeric"
                            placeholder={isId ? 'Total Tagihan' : 'Total Amount'}
                            value={totalAmount}
                            onChange={(e) => setTotalAmount(formatNumber(e.target.value.replace(/\D/g, '')))}
                            required
                        />
                        <input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                        />
                    </div>

                    {accounts && accounts.length > 0 && (
                        <select
                            value={accountId}
                            onChange={(e) => setAccountId(e.target.value)}
                        >
                            <option value="">{isId ? 'Pilih akun pembayaran' : 'Select account'}</option>
                            {accounts.map(a => (
                                <option key={a.id} value={a.id}>{a.name}</option>
                            ))}
                        </select>
                    )}

                    {mode === 'categories' ? (
                        <>
                            <div className="splits-list">
                                {splits.map((split, index) => (
                                    <div key={index} className="split-row">
                                        <select
                                            value={split.categoryId}
                                            onChange={(e) => updateSplit(index, 'categoryId', e.target.value)}
                                            required
                                        >
                                            <option value="">Category</option>
                                            {expenseCategories?.map(c => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </select>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder="Amount"
                                            value={split.amount}
                                            onChange={(e) => updateSplit(index, 'amount', formatNumber(e.target.value.replace(/\D/g, '')))}
                                        />
                                        <input
                                            type="text"
                                            placeholder="Note"
                                            value={split.note}
                                            onChange={(e) => updateSplit(index, 'note', e.target.value)}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeSplit(index)}
                                            disabled={splits.length <= 2}
                                            className="remove-split"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>

                            <div className="split-actions-row">
                                <button type="button" onClick={addSplit} className="add-split-btn">
                                    + Add Split
                                </button>
                                {remaining > 0 && (
                                    <button type="button" onClick={autoDistribute} className="auto-btn">
                                        Auto-fill {formatCurrency(remaining)}
                                    </button>
                                )}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="form-row two-col">
                                <select
                                    value={billCategoryId}
                                    onChange={(e) => setBillCategoryId(e.target.value)}
                                    required
                                >
                                    <option value="">{isId ? 'Kategori' : 'Category'}</option>
                                    {expenseCategories?.map(c => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    placeholder={isId ? 'Catatan (cth: Makan malam)' : 'Note (e.g., Dinner)'}
                                    value={billNote}
                                    onChange={(e) => setBillNote(e.target.value)}
                                />
                            </div>

                            <div className="split-friend-row my-share-row">
                                <span className="my-share-label">{isId ? 'Bagian Saya' : 'My Share'}</span>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="0"
                                    value={myShare}
                                    onChange={(e) => setMyShare(formatNumber(e.target.value.replace(/\D/g, '')))}
                                />
                            </div>

                            <div className="splits-list">
                                {friends.map((friend, index) => (
                                    <div key={index} className="split-friend-row">
                                        <input
                                            type="text"
                                            placeholder={isId ? `Nama teman #${index + 1}` : `Friend #${index + 1} name`}
                                            value={friend.personName}
                                            onChange={(e) => updateFriend(index, 'personName', e.target.value)}
                                            required
                                        />
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder={isId ? 'Bagian' : 'Share'}
                                            value={friend.amount}
                                            onChange={(e) => updateFriend(index, 'amount', formatNumber(e.target.value.replace(/\D/g, '')))}
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeFriend(index)}
                                            disabled={friends.length <= 1}
                                            className="remove-split"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>

                            <div className="split-actions-row">
                                <button type="button" onClick={addFriend} className="add-split-btn">
                                    + {isId ? 'Tambah Teman' : 'Add Friend'}
                                </button>
                                {parseFormattedNumber(totalAmount) > 0 && (
                                    <button type="button" onClick={handleSplitEqually} className="auto-btn">
                                        {isId ? 'Bagi Rata' : 'Split Equally'}
                                    </button>
                                )}
                                {remaining > 0 && (
                                    <button type="button" onClick={autoDistribute} className="auto-btn">
                                        Auto {formatCurrency(remaining)}
                                    </button>
                                )}
                            </div>
                            <p className="settings-hint" style={{ margin: '0.25rem 0' }}>
                                {isId
                                    ? 'Total tagihan dicatat sebagai pengeluaran Anda, dan bagian tiap teman otomatis masuk ke Buku Besar (Piutang).'
                                    : 'Total bill is logged as your expense, and each friend\'s share is automatically added to Ledger (Receivables).'}
                            </p>
                        </>
                    )}

                    <div className={`split-remaining ${remaining === 0 ? 'balanced' : remaining < 0 ? 'over' : ''}`}>
                        {remaining === 0 ? (
                            <><Check size={16} /> {isId ? 'Pas / Seimbang' : 'Perfectly balanced'}</>
                        ) : remaining > 0 ? (
                            <>{isId ? 'Sisa:' : 'Remaining:'} {formatCurrency(remaining)}</>
                        ) : (
                            <>{isId ? 'Kelebihan:' : 'Over by:'} {formatCurrency(Math.abs(remaining))}</>
                        )}
                    </div>

                    <div className="form-actions">
                        <button type="button" onClick={resetForm} className="cancel-btn">
                            {isId ? 'Batal' : 'Cancel'}
                        </button>
                        <button
                            type="submit"
                            className="submit-btn"
                            disabled={Math.abs(remaining) > 1}
                        >
                            {mode === 'friends'
                                ? isId ? 'Simpan & Buat Piutang' : 'Save & Create Receivables'
                                : isId ? 'Buat Split' : 'Create Split'}
                        </button>
                    </div>
                </form>
            )}

            {!showForm && (
                <p className="empty-message">
                    {isId
                        ? 'Pecah satu transaksi ke beberapa kategori atau patungan bersama teman (otomatis tercatat sebagai Piutang di Buku Besar).'
                        : 'Split a purchase across categories or split a bill with friends (auto-creates Receivables in Ledger).'}
                </p>
            )}
        </section>
    );
}
