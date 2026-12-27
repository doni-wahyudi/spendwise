import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    db,
    type Account,
    type Category,
    type ChatActionItem,
    type ChatMessage,
} from '../db/db';
import { useStore } from '../store/useStore';
import { useToast } from '../store/useToast';
import { formatCurrency, formatNumber, parseFormattedNumber } from '../utils/currency';
import {
    createReceiptDraftAction,
    getLocalTodayISO,
    getQuickRecapPrompt,
    sendAiChatMessage,
} from '../utils/aiAssistant';
import { scanReceipt } from '../utils/receiptScanner';
import { haptic } from '../utils/haptic';
import {
    Sparkles,
    Send,
    Trash2,
    Settings,
    Check,
    X,
    Pencil,
    ArrowRightLeft,
    BookOpen,
    Receipt,
    Loader,
    CheckCheck,
    KeyRound,
    Zap,
    Camera,
    ImagePlus,
    Undo2,
} from 'lucide-react';

interface AiAssistantViewProps {
    onOpenAiSettings: () => void;
    autoTriggerRecap?: boolean;
    onAutoRecapHandled?: () => void;
}

/**
 * Safe inline markdown renderer (bold + inline code) without dangerouslySetInnerHTML.
 */
function renderInline(text: string): React.ReactNode[] {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return <code key={idx} className="chat-inline-code">{part.slice(1, -1)}</code>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

function FormattedChatText({ content }: { content: string }) {
    const lines = content.split('\n');
    const elements: React.ReactNode[] = [];
    let listItems: React.ReactNode[] = [];

    const flushList = (keyPrefix: string) => {
        if (listItems.length > 0) {
            elements.push(
                <ul key={`list-${keyPrefix}`} className="chat-md-list">
                    {listItems}
                </ul>
            );
            listItems = [];
        }
    };

    lines.forEach((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) {
            flushList(`blank-${index}`);
            return;
        }

        const bulletMatch = line.match(/^([-*•]|\d+\.)\s+(.*)$/);
        if (bulletMatch) {
            listItems.push(
                <li key={`li-${index}`}>{renderInline(bulletMatch[2])}</li>
            );
            return;
        }

        flushList(`p-${index}`);
        elements.push(
            <p key={`p-${index}`} className="chat-md-p">
                {renderInline(line)}
            </p>
        );
    });

    flushList('end');
    return <div className="chat-formatted-text">{elements}</div>;
}

function formatMessageTime(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatDayDivider(timestamp: number, language: 'id' | 'en'): string {
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
        return language === 'id' ? 'Hari Ini' : 'Today';
    }
    if (date.toDateString() === yesterday.toDateString()) {
        return language === 'id' ? 'Kemarin' : 'Yesterday';
    }
    return date.toLocaleDateString(language === 'id' ? 'id-ID' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

interface DraftActionCardProps {
    action: ChatActionItem;
    categories: Category[];
    accounts: Account[];
    language: 'id' | 'en';
    onSave: (updatedAction: ChatActionItem) => Promise<void>;
    onDiscard: () => Promise<void>;
    onUndo: () => Promise<void>;
    onUpdateDraft: (updatedAction: ChatActionItem) => Promise<void>;
}

function DraftActionCard({
    action,
    categories,
    accounts,
    language,
    onSave,
    onDiscard,
    onUndo,
    onUpdateDraft,
}: DraftActionCardProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Editable fields
    const [txType, setTxType] = useState<'income' | 'expense'>(action.type || 'expense');
    const [amountStr, setAmountStr] = useState(formatNumber(action.amount.toString()));
    const [categoryId, setCategoryId] = useState(action.categoryId?.toString() || '');
    const [accountId, setAccountId] = useState(action.accountId?.toString() || '');
    const [fromAccountId, setFromAccountId] = useState(action.fromAccountId?.toString() || '');
    const [toAccountId, setToAccountId] = useState(action.toAccountId?.toString() || '');
    const [ledgerType, setLedgerType] = useState<'receivable' | 'payable'>(
        action.ledgerType || 'receivable'
    );
    const [personName, setPersonName] = useState(action.personName || '');
    const [date, setDate] = useState(action.date || getLocalTodayISO());
    const [dueDate, setDueDate] = useState(action.dueDate || '');
    const [note, setNote] = useState(action.note || '');

    const categoryObj = categories.find(c => c.id === action.categoryId);
    const filteredCategories = categories.filter(c => c.type === txType || c.type === 'both');

    const handleAmountChange = (val: string) => {
        const digits = val.replace(/\D/g, '');
        setAmountStr(digits ? formatNumber(digits) : '');
    };

    const buildEditedAction = (): ChatActionItem | null => {
        const numericAmount = parseFormattedNumber(amountStr);
        if (numericAmount <= 0) return null;

        if (action.kind === 'transfer') {
            const fId = parseInt(fromAccountId, 10);
            const tId = parseInt(toAccountId, 10);
            if (!fId || !tId || fId === tId) return null;
            const fromAcc = accounts.find(a => a.id === fId);
            const toAcc = accounts.find(a => a.id === tId);
            return {
                ...action,
                amount: numericAmount,
                fromAccountId: fId,
                fromAccountName: fromAcc?.name || action.fromAccountName,
                toAccountId: tId,
                toAccountName: toAcc?.name || action.toAccountName,
                date: date || getLocalTodayISO(),
                note: note.trim() || undefined,
            };
        }

        if (action.kind === 'ledger') {
            if (!personName.trim()) return null;
            return {
                ...action,
                ledgerType,
                personName: personName.trim(),
                amount: numericAmount,
                dueDate: dueDate || undefined,
                note: note.trim() || undefined,
            };
        }

        const cId = parseInt(categoryId, 10);
        const aId = accountId ? parseInt(accountId, 10) : undefined;
        const cat = categories.find(c => c.id === cId);
        const acc = aId ? accounts.find(a => a.id === aId) : undefined;

        return {
            ...action,
            type: txType,
            amount: numericAmount,
            categoryId: cat?.id ?? action.categoryId,
            categoryName: cat?.name ?? action.categoryName,
            accountId: acc?.id ?? action.accountId,
            accountName: acc?.name ?? action.accountName,
            date: date || getLocalTodayISO(),
            note: note.trim() || undefined,
        };
    };

    const handleSaveClick = async () => {
        setIsSaving(true);
        try {
            if (isEditing) {
                const edited = buildEditedAction();
                if (!edited) {
                    setIsSaving(false);
                    return;
                }
                setIsEditing(false);
                await onSave(edited);
            } else {
                await onSave(action);
            }
        } finally {
            setIsSaving(false);
        }
    };

    const handleApplyEdit = async () => {
        const edited = buildEditedAction();
        if (!edited) return;
        await onUpdateDraft(edited);
        setIsEditing(false);
    };

    const badgeInfo = (() => {
        if (action.kind === 'transfer') {
            return {
                label: language === 'id' ? 'Transfer' : 'Transfer',
                className: 'transfer',
                icon: <ArrowRightLeft size={13} />,
            };
        }
        if (action.kind === 'ledger') {
            return action.ledgerType === 'payable'
                ? {
                    label: language === 'id' ? 'Hutang' : 'Payable',
                    className: 'payable',
                    icon: <BookOpen size={13} />,
                }
                : {
                    label: language === 'id' ? 'Piutang' : 'Receivable',
                    className: 'receivable',
                    icon: <BookOpen size={13} />,
                };
        }
        return action.type === 'income'
            ? {
                label: language === 'id' ? 'Pemasukan' : 'Income',
                className: 'income',
                icon: <Receipt size={13} />,
            }
            : {
                label: language === 'id' ? 'Pengeluaran' : 'Expense',
                className: 'expense',
                icon: <Receipt size={13} />,
            };
    })();

    return (
        <div className={`chat-draft-card status-${action.status}`}>
            <div className="chat-draft-header">
                <span className={`chat-draft-badge ${badgeInfo.className}`}>
                    {badgeInfo.icon}
                    {badgeInfo.label}
                </span>
                {action.status === 'saved' && (
                    <span className="chat-draft-status saved">
                        <Check size={12} /> {language === 'id' ? 'Tersimpan' : 'Saved'}
                    </span>
                )}
                {action.status === 'discarded' && (
                    <span className="chat-draft-status discarded">
                        <X size={12} /> {language === 'id' ? 'Dibatalkan' : 'Discarded'}
                    </span>
                )}
            </div>

            {!isEditing ? (
                <>
                    <div className="chat-draft-amount">
                        {action.kind === 'transaction' && (action.type === 'income' ? '+' : '-')}
                        {formatCurrency(action.amount)}
                    </div>

                    <div className="chat-draft-meta">
                        {action.kind === 'transaction' && (
                            <>
                                <span className="chat-draft-pill">
                                    <span
                                        className="chat-draft-dot"
                                        style={{ backgroundColor: categoryObj?.color || '#6366f1' }}
                                    />
                                    {action.categoryName || 'Category'}
                                </span>
                                {action.accountName && (
                                    <span className="chat-draft-pill">{action.accountName}</span>
                                )}
                                {action.date && <span className="chat-draft-pill">{action.date}</span>}
                            </>
                        )}

                        {action.kind === 'transfer' && (
                            <>
                                <span className="chat-draft-pill">
                                    {action.fromAccountName} → {action.toAccountName}
                                </span>
                                {action.date && <span className="chat-draft-pill">{action.date}</span>}
                            </>
                        )}

                        {action.kind === 'ledger' && (
                            <>
                                <span className="chat-draft-pill">{action.personName}</span>
                                {action.dueDate && (
                                    <span className="chat-draft-pill">Due: {action.dueDate}</span>
                                )}
                            </>
                        )}
                    </div>

                    {action.note && <div className="chat-draft-note">{action.note}</div>}

                    {action.tags && action.tags.length > 0 && (
                        <div className="chat-draft-tags">
                            {action.tags.map(tag => (
                                <span key={tag} className="chat-draft-tag">#{tag}</span>
                            ))}
                        </div>
                    )}
                </>
            ) : (
                <div className="chat-draft-edit-form">
                    {action.kind === 'transaction' && (
                        <div className="chat-draft-edit-row">
                            <select
                                value={txType}
                                onChange={e => {
                                    const nextType = e.target.value as 'income' | 'expense';
                                    setTxType(nextType);
                                    const firstMatch = categories.find(
                                        c => c.type === nextType || c.type === 'both'
                                    );
                                    if (firstMatch) setCategoryId(firstMatch.id.toString());
                                }}
                            >
                                <option value="expense">{language === 'id' ? 'Pengeluaran' : 'Expense'}</option>
                                <option value="income">{language === 'id' ? 'Pemasukan' : 'Income'}</option>
                            </select>
                            <input
                                type="text"
                                inputMode="numeric"
                                value={amountStr}
                                onChange={e => handleAmountChange(e.target.value)}
                                placeholder="Amount"
                            />
                        </div>
                    )}

                    {action.kind === 'transaction' && (
                        <div className="chat-draft-edit-row">
                            <select value={categoryId} onChange={e => setCategoryId(e.target.value)}>
                                {filteredCategories.map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                            <select value={accountId} onChange={e => setAccountId(e.target.value)}>
                                {accounts.map(a => (
                                    <option key={a.id} value={a.id}>{a.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {action.kind === 'transfer' && (
                        <>
                            <div className="chat-draft-edit-row">
                                <select value={fromAccountId} onChange={e => setFromAccountId(e.target.value)}>
                                    {accounts.map(a => (
                                        <option key={a.id} value={a.id}>From: {a.name}</option>
                                    ))}
                                </select>
                                <select value={toAccountId} onChange={e => setToAccountId(e.target.value)}>
                                    {accounts.map(a => (
                                        <option key={a.id} value={a.id}>To: {a.name}</option>
                                    ))}
                                </select>
                            </div>
                            <input
                                type="text"
                                inputMode="numeric"
                                value={amountStr}
                                onChange={e => handleAmountChange(e.target.value)}
                                placeholder="Amount"
                            />
                        </>
                    )}

                    {action.kind === 'ledger' && (
                        <>
                            <div className="chat-draft-edit-row">
                                <select
                                    value={ledgerType}
                                    onChange={e => setLedgerType(e.target.value as 'receivable' | 'payable')}
                                >
                                    <option value="receivable">{language === 'id' ? 'Piutang' : 'Receivable'}</option>
                                    <option value="payable">{language === 'id' ? 'Hutang' : 'Payable'}</option>
                                </select>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={amountStr}
                                    onChange={e => handleAmountChange(e.target.value)}
                                    placeholder="Amount"
                                />
                            </div>
                            <input
                                type="text"
                                value={personName}
                                onChange={e => setPersonName(e.target.value)}
                                placeholder={language === 'id' ? 'Nama orang' : 'Person name'}
                            />
                        </>
                    )}

                    <div className="chat-draft-edit-row">
                        <input
                            type="date"
                            value={action.kind === 'ledger' ? dueDate : date}
                            onChange={e =>
                                action.kind === 'ledger'
                                    ? setDueDate(e.target.value)
                                    : setDate(e.target.value)
                            }
                        />
                        <input
                            type="text"
                            value={note}
                            onChange={e => setNote(e.target.value)}
                            placeholder={language === 'id' ? 'Catatan' : 'Note'}
                        />
                    </div>
                </div>
            )}

            {action.status === 'pending' && (
                <div className="chat-draft-actions">
                    <button
                        type="button"
                        className="chat-draft-btn save"
                        onClick={handleSaveClick}
                        disabled={isSaving}
                    >
                        {isSaving ? <Loader size={13} className="spin" /> : <Check size={13} />}
                        {language === 'id' ? 'Simpan' : 'Save'}
                    </button>

                    {!isEditing ? (
                        <button
                            type="button"
                            className="chat-draft-btn edit"
                            onClick={() => setIsEditing(true)}
                            disabled={isSaving}
                        >
                            <Pencil size={13} />
                            {language === 'id' ? 'Edit' : 'Edit'}
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="chat-draft-btn edit"
                            onClick={handleApplyEdit}
                            disabled={isSaving}
                        >
                            {language === 'id' ? 'Terapkan' : 'Apply'}
                        </button>
                    )}

                    <button
                        type="button"
                        className="chat-draft-btn discard"
                        onClick={onDiscard}
                        disabled={isSaving}
                        title={language === 'id' ? 'Batal' : 'Discard'}
                    >
                        <X size={13} />
                    </button>
                </div>
            )}

            {action.status === 'saved' && action.savedRecordId !== undefined && (
                <div className="chat-draft-actions">
                    <button
                        type="button"
                        className="chat-draft-btn undo"
                        onClick={() => void onUndo()}
                        title={language === 'id' ? 'Batalkan & hapus dari catatan' : 'Undo & remove record'}
                    >
                        <Undo2 size={13} />
                        {language === 'id' ? 'Batalkan (Undo)' : 'Undo'}
                    </button>
                </div>
            )}
        </div>
    );
}

export default function AiAssistantView({
    onOpenAiSettings,
    autoTriggerRecap = false,
    onAutoRecapHandled,
}: AiAssistantViewProps) {
    const {
        aiProvider,
        aiApiKey,
        aiModel,
        openaiBaseUrl,
        dateRange,
        salaryDay,
        language,
        addTransaction,
    } = useStore();
    const { addToast } = useToast();

    const messages = useLiveQuery(() => db.chatMessages.orderBy('createdAt').toArray());
    const categories = useLiveQuery(() => db.categories.toArray()) || [];
    const accounts = useLiveQuery(() => db.accounts.toArray()) || [];

    const [input, setInput] = useState('');
    const [isSending, setIsSending] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const autoRecapTriggeredRef = useRef(false);

    const isId = language === 'id';
    const hasApiKey = Boolean(aiApiKey.trim());

    // Scroll to bottom when messages or loading state changes
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages?.length, isSending]);

    // Auto-resize textarea height
    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }, [input]);

    const sendPrompt = async (promptText: string, forcedIntent?: 'recap') => {
        const trimmed = promptText.trim();
        if (!trimmed || isSending) return;

        if (!hasApiKey) {
            addToast(
                isId
                    ? 'Masukkan API Key AI terlebih dahulu di Pengaturan'
                    : 'Please configure your AI API key in Settings first',
                'error'
            );
            onOpenAiSettings();
            return;
        }

        haptic.tap();
        setIsSending(true);

        // Snapshot prior persisted history before adding the new user message
        const priorHistory = (await db.chatMessages.orderBy('createdAt').toArray()).filter(
            m => m.intent !== 'error'
        );

        // Save user message immediately to IndexedDB chat history
        await db.chatMessages.add({
            role: 'user',
            content: trimmed,
            intent: forcedIntent,
            createdAt: Date.now(),
        });

        try {
            const response = await sendAiChatMessage({
                userMessage: trimmed,
                history: priorHistory,
                config: {
                    provider: aiProvider,
                    apiKey: aiApiKey,
                    model: aiModel,
                    openaiBaseUrl,
                },
                dateRange,
                salaryDay,
                language,
            });

            // Save assistant response to IndexedDB chat history (no response cache)
            await db.chatMessages.add({
                role: 'assistant',
                content: response.reply,
                intent: forcedIntent || response.intent,
                actions: response.actions.length > 0 ? response.actions : undefined,
                createdAt: Date.now(),
            });

            haptic.success();
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to reach AI provider';
            await db.chatMessages.add({
                role: 'assistant',
                content: isId
                    ? `Maaf, gagal menghubungi AI: ${message}`
                    : `Sorry, could not reach AI: ${message}`,
                intent: 'error',
                createdAt: Date.now(),
            });
            addToast(message, 'error');
            haptic.error();
        } finally {
            setIsSending(false);
        }
    };

    // Handle auto-triggered Quick Recap from Dashboard
    useEffect(() => {
        if (autoTriggerRecap && !autoRecapTriggeredRef.current) {
            autoRecapTriggeredRef.current = true;
            onAutoRecapHandled?.();
            if (hasApiKey) {
                void sendPrompt(getQuickRecapPrompt(language, dateRange.label), 'recap');
            }
        }
        if (!autoTriggerRecap) {
            autoRecapTriggeredRef.current = false;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoTriggerRecap]);

    const handleFormSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || isSending) return;
        const text = input;
        setInput('');
        void sendPrompt(text);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (input.trim() && !isSending) {
                const text = input;
                setInput('');
                void sendPrompt(text);
            }
        }
    };

    const handleQuickRecap = () => {
        void sendPrompt(getQuickRecapPrompt(language, dateRange.label), 'recap');
    };

    const handleClearHistory = async () => {
        if (!messages || messages.length === 0) return;
        const confirmed = confirm(
            isId
                ? 'Hapus semua riwayat chat AI? (Transaksi yang sudah disimpan tetap aman.)'
                : 'Clear all AI chat history? (Saved transactions remain safe.)'
        );
        if (!confirmed) return;
        await db.chatMessages.clear();
        addToast(isId ? 'Riwayat chat dihapus' : 'Chat history cleared', 'info');
    };

    const persistActionToDb = async (action: ChatActionItem): Promise<number | undefined> => {
        if (action.kind === 'transfer') {
            if (!action.fromAccountId || !action.toAccountId || action.fromAccountId === action.toAccountId) {
                throw new Error(isId ? 'Pilih dua akun yang berbeda' : 'Select two different accounts');
            }
            const id = await db.accountTransfers.add({
                fromAccountId: action.fromAccountId,
                toAccountId: action.toAccountId,
                amount: action.amount,
                date: action.date || getLocalTodayISO(),
                note: action.note,
                createdAt: Date.now(),
            });
            return typeof id === 'number' ? id : undefined;
        }

        if (action.kind === 'ledger') {
            const id = await db.ledger.add({
                type: action.ledgerType || 'receivable',
                personName: action.personName || 'Unknown',
                amount: action.amount,
                note: action.note,
                dueDate: action.dueDate,
                isPaid: false,
                createdAt: Date.now(),
            });
            return typeof id === 'number' ? id : undefined;
        }

        // Default: transaction
        const txType = action.type || 'expense';
        let catId = action.categoryId;
        if (!catId) {
            const fallbackCat =
                categories.find(c => c.type === txType || c.type === 'both') || categories[0];
            catId = fallbackCat?.id;
        }
        if (!catId) {
            throw new Error(isId ? 'Kategori tidak ditemukan' : 'No category available');
        }

        const accId =
            action.accountId ?? accounts.find(a => a.isDefault)?.id ?? accounts[0]?.id;

        // Ensure tags are registered in tags table if new
        if (action.tags && action.tags.length > 0) {
            for (const tagName of action.tags) {
                const existing = await db.tags.where('name').equals(tagName).first();
                if (!existing) {
                    try {
                        await db.tags.add({ name: tagName, createdAt: Date.now() });
                    } catch {
                        // ignore uniqueness races
                    }
                }
            }
        }

        const txId = await addTransaction({
            type: txType,
            amount: action.amount,
            categoryId: catId,
            accountId: accId,
            date: action.date || getLocalTodayISO(),
            note: action.note,
            tags: action.tags,
        });
        return txId;
    };

    const updateMessageAction = async (
        messageId: number,
        actionId: string,
        updater: (a: ChatActionItem) => ChatActionItem
    ) => {
        const msg = await db.chatMessages.get(messageId);
        if (!msg || !msg.actions) return;
        const updatedActions = msg.actions.map(a => (a.id === actionId ? updater(a) : a));
        await db.chatMessages.update(messageId, { actions: updatedActions });
    };

    const handleSaveAction = async (messageId: number, action: ChatActionItem) => {
        try {
            const savedId = await persistActionToDb(action);
            await updateMessageAction(messageId, action.id, () => ({
                ...action,
                status: 'saved',
                savedRecordId: savedId,
            }));
            haptic.success();
            addToast(
                isId
                    ? `Tersimpan: ${formatCurrency(action.amount)}`
                    : `Saved: ${formatCurrency(action.amount)}`,
                'success'
            );
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to save entry';
            addToast(msg, 'error');
            haptic.error();
        }
    };

    const handleSaveAllActions = async (msg: ChatMessage) => {
        if (!msg.id || !msg.actions) return;
        const pending = msg.actions.filter(a => a.status === 'pending');
        if (pending.length === 0) return;

        let savedCount = 0;
        const updatedActions: ChatActionItem[] = [...msg.actions];

        for (let i = 0; i < updatedActions.length; i++) {
            const item = updatedActions[i];
            if (item.status !== 'pending') continue;
            try {
                const savedId = await persistActionToDb(item);
                updatedActions[i] = { ...item, status: 'saved', savedRecordId: savedId };
                savedCount++;
            } catch {
                // keep failed item pending
            }
        }

        await db.chatMessages.update(msg.id, { actions: updatedActions });
        if (savedCount > 0) {
            haptic.success();
            addToast(
                isId
                    ? `${savedCount} data berhasil disimpan!`
                    : `Saved ${savedCount} item${savedCount > 1 ? 's' : ''}!`,
                'success'
            );
        }
    };

    const handleDiscardAction = async (messageId: number, actionId: string) => {
        await updateMessageAction(messageId, actionId, a => ({ ...a, status: 'discarded' }));
        haptic.tap();
    };

    const handleUndoAction = async (messageId: number, action: ChatActionItem) => {
        if (action.savedRecordId === undefined) return;
        try {
            if (action.kind === 'transfer') {
                await db.accountTransfers.delete(action.savedRecordId);
            } else if (action.kind === 'ledger') {
                await db.ledger.delete(action.savedRecordId);
            } else {
                await db.transactions.delete(action.savedRecordId);
            }

            await updateMessageAction(messageId, action.id, a => ({
                ...a,
                status: 'pending',
                savedRecordId: undefined,
            }));

            haptic.tap();
            addToast(
                isId ? 'Entri dibatalkan dan dihapus dari catatan' : 'Entry undone and removed',
                'info'
            );
        } catch (err) {
            console.error('Undo error:', err);
            addToast(isId ? 'Gagal membatalkan entri' : 'Failed to undo entry', 'error');
        }
    };

    const handleUpdateDraft = async (messageId: number, updated: ChatActionItem) => {
        await updateMessageAction(messageId, updated.id, () => updated);
    };

    const cameraInputRef = useRef<HTMLInputElement>(null);
    const galleryInputRef = useRef<HTMLInputElement>(null);

    const handleReceiptUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file || isSending) return;

        if (!hasApiKey) {
            addToast(
                isId
                    ? 'Masukkan API Key AI terlebih dahulu di Pengaturan'
                    : 'Please configure your AI API key in Settings first',
                'error'
            );
            onOpenAiSettings();
            return;
        }

        haptic.tap();
        setIsSending(true);

        await db.chatMessages.add({
            role: 'user',
            content: isId ? `📷 Scan struk: ${file.name}` : `📷 Scanned receipt: ${file.name}`,
            intent: 'input',
            createdAt: Date.now(),
        });

        try {
            const receiptData = await scanReceipt(
                file,
                aiProvider,
                aiApiKey,
                aiModel,
                openaiBaseUrl
            );
            const liveCategories = await db.categories.toArray();
            const liveAccounts = await db.accounts.toArray();
            const draft = createReceiptDraftAction(receiptData, liveCategories, liveAccounts);

            if (draft) {
                const merchantText = receiptData.merchant ? ` (**${receiptData.merchant}**)` : '';
                await db.chatMessages.add({
                    role: 'assistant',
                    content: isId
                        ? `Struk berhasil dipindai${merchantText}. Periksa detailnya lalu klik **Simpan**:`
                        : `Receipt scanned${merchantText}. Review the details and tap **Save**:`,
                    intent: 'input',
                    actions: [draft],
                    createdAt: Date.now(),
                });
                haptic.success();
            } else {
                const details = [receiptData.merchant, receiptData.items].filter(Boolean).join(' — ');
                await db.chatMessages.add({
                    role: 'assistant',
                    content: isId
                        ? `Struk terbaca${details ? ` (${details})` : ''}, tetapi nominal total tidak jelas. Ketik nominalnya di chat agar saya buatkan draf transaksinya.`
                        : `Receipt read${details ? ` (${details})` : ''}, but the total amount was unclear. Type the amount in chat and I will prepare the draft entry.`,
                    intent: 'qa',
                    createdAt: Date.now(),
                });
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Failed to scan receipt';
            await db.chatMessages.add({
                role: 'assistant',
                content: isId
                    ? `Maaf, gagal memindai struk: ${message}`
                    : `Sorry, could not scan receipt: ${message}`,
                intent: 'error',
                createdAt: Date.now(),
            });
            addToast(message, 'error');
            haptic.error();
        } finally {
            setIsSending(false);
        }
    };

    const prefillComposer = (text: string) => {
        setInput(text);
        textareaRef.current?.focus();
    };

    const quickChips = isId
        ? [
            {
                label: 'Quick Recap',
                icon: '✨',
                onClick: handleQuickRecap,
            },
            {
                label: 'Catat Pengeluaran',
                icon: '✍️',
                onClick: () => prefillComposer('Beli makan siang 35rb pakai Cash'),
            },
            {
                label: 'Cek Anggaran',
                icon: '📊',
                onClick: () =>
                    void sendPrompt('Bagaimana status anggaran per kategori di periode aktif?'),
            },
            {
                label: 'Saldo Akun',
                icon: '💳',
                onClick: () => void sendPrompt('Berapa total saldo semua akun saya saat ini?'),
            },
            {
                label: 'Hutang & Piutang',
                icon: '🧾',
                onClick: () => void sendPrompt('Siapa saja yang punya hutang/piutang belum lunas?'),
            },
        ]
        : [
            {
                label: 'Quick Recap',
                icon: '✨',
                onClick: handleQuickRecap,
            },
            {
                label: 'Log Expense',
                icon: '✍️',
                onClick: () => prefillComposer('Spent 35k on lunch using Cash'),
            },
            {
                label: 'Budget Check',
                icon: '📊',
                onClick: () =>
                    void sendPrompt('How is my budget status per category for this period?'),
            },
            {
                label: 'Balances',
                icon: '💳',
                onClick: () => void sendPrompt('What are my current account balances?'),
            },
            {
                label: 'Unpaid Debts',
                icon: '🧾',
                onClick: () => void sendPrompt('Summarize my unpaid receivables and payables.'),
            },
        ];

    const starterExamples = isId
        ? [
            {
                title: 'Catat transaksi cepat',
                prompt: 'Tadi beli kopi 25rb pakai E-Wallet dan makan siang 45rb pakai Cash',
            },
            {
                title: 'Quick Recap keuangan',
                prompt: getQuickRecapPrompt('id', dateRange.label),
                isRecap: true,
            },
            {
                title: 'Tanya pengeluaran terbesar',
                prompt: 'Apa pengeluaran terbesar saya di periode ini dan bagaimana cara hemat?',
            },
        ]
        : [
            {
                title: 'Quick multi-item input',
                prompt: 'Bought coffee 25k via E-Wallet and lunch 45k using Cash',
            },
            {
                title: 'AI Quick Recap',
                prompt: getQuickRecapPrompt('en', dateRange.label),
                isRecap: true,
            },
            {
                title: 'Ask about spending',
                prompt: 'What is my biggest spending category this period and how can I save?',
            },
        ];

    const providerLabel = aiProvider === 'gemini' ? 'Gemini' : 'OpenAI';

    return (
        <div className="ai-chat-view">
            {/* Chat Header */}
            <div className="ai-chat-header">
                <div className="ai-chat-identity">
                    <div className="ai-avatar">
                        <Sparkles size={18} />
                    </div>
                    <div className="ai-title-group">
                        <h2>SpendWise AI</h2>
                        <span className={`ai-model-badge ${hasApiKey ? 'ready' : 'missing'}`}>
                            <span className="ai-status-dot" />
                            <span className="ai-model-text">
                                {hasApiKey
                                    ? `${providerLabel} · ${aiModel}`
                                    : isId
                                        ? 'API Key belum diatur'
                                        : 'API Key required'}
                            </span>
                        </span>
                    </div>
                </div>

                <div className="ai-header-actions">
                    <button
                        type="button"
                        className="ai-recap-pill-btn"
                        onClick={handleQuickRecap}
                        disabled={isSending}
                        title={isId ? 'Buat Quick Recap baru (tanpa cache)' : 'Generate fresh Quick Recap (no cache)'}
                    >
                        <Zap size={14} />
                        <span>Recap</span>
                    </button>
                    <button
                        type="button"
                        className="ai-icon-btn"
                        onClick={onOpenAiSettings}
                        title={isId ? 'Pengaturan AI & API Key' : 'AI & API Key Settings'}
                    >
                        <Settings size={16} />
                    </button>
                    {messages && messages.length > 0 && (
                        <button
                            type="button"
                            className="ai-icon-btn danger"
                            onClick={handleClearHistory}
                            disabled={isSending}
                            title={isId ? 'Hapus riwayat chat' : 'Clear chat history'}
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            </div>

            {/* Missing API Key Banner */}
            {!hasApiKey && (
                <div className="ai-setup-banner">
                    <div className="ai-setup-info">
                        <KeyRound size={18} />
                        <div>
                            <strong>
                                {isId ? 'API Key AI Diperlukan' : 'AI API Key Required'}
                            </strong>
                            <p>
                                {isId
                                    ? 'Tambahkan API Key Gemini atau OpenAI di Pengaturan → Features untuk mulai chat & Quick Recap.'
                                    : 'Add your Gemini or OpenAI API key in Settings → Features to use chat input & Quick Recap.'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="ai-setup-btn"
                        onClick={onOpenAiSettings}
                    >
                        {isId ? 'Buka Pengaturan' : 'Open Settings'}
                    </button>
                </div>
            )}

            {/* Message Feed */}
            <div className="ai-messages-container">
                {!messages ? (
                    <div className="skeleton" style={{ height: 140 }} />
                ) : messages.length === 0 ? (
                    <div className="ai-empty-state">
                        <div className="ai-empty-icon">
                            <Sparkles size={28} />
                        </div>
                        <h3>
                            {isId
                                ? 'Catat Transaksi & Cek Keuangan via Chat'
                                : 'Log Finances & Get Quick Recaps by Chat'}
                        </h3>
                        <p>
                            {isId
                                ? 'Ketik pengeluaran, pemasukan, transfer, atau hutang secara alami—atau tanyakan kondisi keuangan Anda secara live.'
                                : 'Type expenses, income, transfers, or debts naturally—or ask live questions about your finances.'}
                        </p>

                        <div className="ai-starter-list">
                            {starterExamples.map((item, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    className="ai-starter-card"
                                    onClick={() =>
                                        item.isRecap
                                            ? void sendPrompt(item.prompt, 'recap')
                                            : hasApiKey
                                                ? void sendPrompt(item.prompt)
                                                : prefillComposer(item.prompt)
                                    }
                                    disabled={isSending}
                                >
                                    <span className="ai-starter-title">{item.title}</span>
                                    <span className="ai-starter-prompt">"{item.prompt}"</span>
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="ai-message-list">
                        {messages.map((msg, idx) => {
                            const prevMsg = idx > 0 ? messages[idx - 1] : null;
                            const showDayDivider =
                                !prevMsg ||
                                new Date(prevMsg.createdAt).toDateString() !==
                                new Date(msg.createdAt).toDateString();
                            const pendingCount =
                                msg.actions?.filter(a => a.status === 'pending').length || 0;

                            return (
                                <React.Fragment key={msg.id ?? idx}>
                                    {showDayDivider && (
                                        <div className="ai-day-divider">
                                            <span>{formatDayDivider(msg.createdAt, language)}</span>
                                        </div>
                                    )}

                                    <div
                                        className={`ai-message-row ${msg.role} ${msg.intent === 'error' ? 'is-error' : ''}`}
                                    >
                                        {msg.role === 'assistant' && (
                                            <div className="ai-msg-avatar">
                                                <Sparkles size={14} />
                                            </div>
                                        )}

                                        <div className="ai-message-bubble">
                                            {msg.role === 'assistant' && msg.intent === 'recap' && (
                                                <div className="ai-intent-tag recap">
                                                    <Zap size={11} /> Quick Recap
                                                </div>
                                            )}

                                            <FormattedChatText content={msg.content} />

                                            {msg.actions && msg.actions.length > 0 && msg.id && (
                                                <div className="chat-drafts-wrapper">
                                                    {msg.actions.map(action => (
                                                        <DraftActionCard
                                                            key={action.id}
                                                            action={action}
                                                            categories={categories}
                                                            accounts={accounts}
                                                            language={language}
                                                            onSave={updated =>
                                                                handleSaveAction(msg.id!, updated)
                                                            }
                                                            onDiscard={() =>
                                                                handleDiscardAction(msg.id!, action.id)
                                                            }
                                                            onUndo={() =>
                                                                handleUndoAction(msg.id!, action)
                                                            }
                                                            onUpdateDraft={updated =>
                                                                handleUpdateDraft(msg.id!, updated)
                                                            }
                                                        />
                                                    ))}

                                                    {pendingCount > 1 && (
                                                        <button
                                                            type="button"
                                                            className="chat-save-all-btn"
                                                            onClick={() => handleSaveAllActions(msg)}
                                                        >
                                                            <CheckCheck size={15} />
                                                            {isId
                                                                ? `Simpan Semua (${pendingCount})`
                                                                : `Save All (${pendingCount})`}
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            <span className="ai-msg-time">
                                                {formatMessageTime(msg.createdAt)}
                                            </span>
                                        </div>
                                    </div>
                                </React.Fragment>
                            );
                        })}

                        {isSending && (
                            <div className="ai-message-row assistant">
                                <div className="ai-msg-avatar">
                                    <Sparkles size={14} />
                                </div>
                                <div className="ai-message-bubble typing-bubble">
                                    <div className="typing-dots" aria-label="AI is thinking">
                                        <span />
                                        <span />
                                        <span />
                                    </div>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>
                )}
            </div>

            {/* Quick Action Chips */}
            <div className="ai-quick-chips">
                {quickChips.map((chip, idx) => (
                    <button
                        key={idx}
                        type="button"
                        className="ai-chip-btn"
                        onClick={chip.onClick}
                        disabled={isSending}
                    >
                        <span>{chip.icon}</span>
                        <span>{chip.label}</span>
                    </button>
                ))}
            </div>

            {/* Composer */}
            <form className="ai-composer" onSubmit={handleFormSubmit}>
                <div className="ai-composer-box">
                    <div className="ai-composer-media">
                        <button
                            type="button"
                            className="ai-media-btn"
                            onClick={() => cameraInputRef.current?.click()}
                            disabled={isSending}
                            title={isId ? 'Foto struk dengan kamera' : 'Capture receipt photo'}
                            aria-label={isId ? 'Foto struk dengan kamera' : 'Capture receipt photo'}
                        >
                            <Camera size={17} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            className="ai-media-btn"
                            onClick={() => galleryInputRef.current?.click()}
                            disabled={isSending}
                            title={isId ? 'Unggah foto struk' : 'Upload receipt image'}
                            aria-label={isId ? 'Unggah foto struk' : 'Upload receipt image'}
                        >
                            <ImagePlus size={17} aria-hidden="true" />
                        </button>
                        <input
                            ref={cameraInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handleReceiptUpload}
                            style={{ display: 'none' }}
                        />
                        <input
                            ref={galleryInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleReceiptUpload}
                            style={{ display: 'none' }}
                        />
                    </div>
                    <textarea
                        ref={textareaRef}
                        rows={1}
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={
                            isId
                                ? 'Catat cepat (cth: Kopi 25rb cash) atau kirim foto struk...'
                                : 'Quick input (e.g. Coffee 25k cash) or scan a receipt...'
                        }
                        disabled={isSending}
                    />
                    <button
                        type="submit"
                        className="ai-send-btn"
                        disabled={!input.trim() || isSending}
                        title={isId ? 'Kirim' : 'Send'}
                    >
                        {isSending ? <Loader size={18} className="spin" /> : <Send size={18} />}
                    </button>
                </div>
                <div className="ai-composer-footnote">
                    {isId
                        ? 'Data live tanpa cache · Riwayat chat tersimpan lokal'
                        : 'Live data · No response cache · Chat history saved locally'}
                </div>
            </form>
        </div>
    );
}
