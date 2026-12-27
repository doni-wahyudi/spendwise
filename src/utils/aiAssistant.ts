/**
 * AI Financial Assistant & Quick Recap Service
 *
 * - Focuses on fast natural-language data input (transactions, transfers, ledger),
 *   on-demand Quick Recaps, and live financial Q&A.
 * - Uses the user's configured provider, API key, model, and base URL from settings.
 * - NEVER caches financial context or AI responses (always queries live IndexedDB
 *   and sends fetch requests with `cache: 'no-store'`).
 */

import {
    db,
    type Account,
    type Category,
    type ChatActionItem,
    type ChatMessage,
} from '../db/db';
import { formatCurrency } from './currency';
import { type DateRange, getDateRange } from './dateUtils';
import { type Language } from '../i18n/translations';

export interface AiConfig {
    provider: 'openai' | 'gemini';
    apiKey: string;
    model: string;
    openaiBaseUrl: string;
}

export interface AiAssistantReply {
    intent: 'input' | 'recap' | 'qa';
    reply: string;
    actions: ChatActionItem[];
}

interface RawAiAction {
    kind?: string;
    type?: string;
    amount?: number | string;
    categoryName?: string;
    accountName?: string;
    date?: string;
    note?: string;
    tags?: unknown;
    fromAccountName?: string;
    toAccountName?: string;
    ledgerType?: string;
    personName?: string;
    dueDate?: string;
}

export function getLocalTodayISO(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function isValidISODate(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parseNumericAmount(value: unknown): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return Math.round(Math.abs(value));
    }
    if (typeof value === 'string') {
        const cleaned = value.replace(/[^\d.-]/g, '');
        const num = Number(cleaned);
        if (Number.isFinite(num)) {
            return Math.round(Math.abs(num));
        }
    }
    return 0;
}

// Common Indonesian/English synonyms to improve category & account matching
const CATEGORY_ALIASES: Record<string, string[]> = {
    food: ['makan', 'makanan', 'minum', 'minuman', 'kopi', 'coffee', 'lunch', 'dinner', 'breakfast', 'kuliner', 'jajan', 'snack', 'warteg', 'resto', 'restaurant', 'cafe', 'groceries', 'belanja dapur'],
    transport: ['transportasi', 'bensin', 'bbm', 'parkir', 'tol', 'ojol', 'gojek', 'grab', 'taxi', 'taksi', 'kereta', 'bus', 'transjakarta', 'mrt', 'krl', 'commute', 'fuel'],
    housing: ['rumah', 'kos', 'kost', 'sewa', 'kontrakan', 'rent', 'mortgage', 'cicilan rumah'],
    utilities: ['tagihan', 'listrik', 'pln', 'air', 'pdam', 'internet', 'wifi', 'pulsa', 'paket data', 'bills', 'phone'],
    entertainment: ['hiburan', 'nonton', 'bioskop', 'movie', 'game', 'netflix', 'spotify', 'konser', 'hangout'],
    shopping: ['belanja', 'baju', 'sepatu', 'tokopedia', 'shopee', 'lazada', 'mall', 'elektronik', 'skincare'],
    health: ['kesehatan', 'obat', 'dokter', 'apotek', 'rumah sakit', 'klinik', 'vitamin', 'gym', 'medical'],
    education: ['pendidikan', 'buku', 'kursus', 'kuliah', 'sekolah', 'tuition', 'course', 'pelatihan'],
    salary: ['gaji', 'gajian', 'upah', 'thr', 'bonus', 'payroll'],
    freelance: ['proyek', 'project', 'sampingan', 'komisi', 'fee', 'client', 'side hustle'],
};

const ACCOUNT_ALIASES: Record<string, string[]> = {
    cash: ['tunai', 'dompet', 'uang tunai', 'kas'],
    bank: ['rekening', 'atm', 'debit', 'bca', 'mandiri', 'bri', 'bni', 'bsi', 'cimb', 'jago', 'seabank', 'jenius', 'blu', 'transfer bank'],
    ewallet: ['e-wallet', 'ewallet', 'gopay', 'ovo', 'dana', 'shopeepay', 'linkaja', 'qris', 'dompet digital'],
};

function matchCategory(
    name: string | undefined,
    type: 'income' | 'expense',
    categories: Category[]
): Category | undefined {
    const eligible = categories.filter(c => c.type === type || c.type === 'both');
    const pool = eligible.length > 0 ? eligible : categories;
    if (pool.length === 0) return undefined;

    if (name && name.trim()) {
        const lower = name.trim().toLowerCase();

        // 1. Exact name match
        const exact = pool.find(c => c.name.toLowerCase() === lower);
        if (exact) return exact;

        // 2. Substring match
        const partial = pool.find(
            c => c.name.toLowerCase().includes(lower) || lower.includes(c.name.toLowerCase())
        );
        if (partial) return partial;

        // 3. Alias match
        for (const [canonical, aliases] of Object.entries(CATEGORY_ALIASES)) {
            if (lower === canonical || aliases.some(a => lower.includes(a))) {
                const aliased = pool.find(c => c.name.toLowerCase().includes(canonical));
                if (aliased) return aliased;
            }
        }
    }

    return pool[0];
}

function matchAccount(
    name: string | undefined,
    accounts: Account[],
    fallbackToDefault = true
): Account | undefined {
    if (accounts.length === 0) return undefined;

    if (name && name.trim()) {
        const lower = name.trim().toLowerCase();

        // 1. Exact name match
        const exact = accounts.find(a => a.name.toLowerCase() === lower);
        if (exact) return exact;

        // 2. Partial name match
        const partial = accounts.find(
            a => a.name.toLowerCase().includes(lower) || lower.includes(a.name.toLowerCase())
        );
        if (partial) return partial;

        // 3. Type / alias match
        for (const [accType, aliases] of Object.entries(ACCOUNT_ALIASES)) {
            if (lower === accType || aliases.some(a => lower.includes(a))) {
                const byType = accounts.find(a => a.type === accType);
                if (byType) return byType;
            }
        }
    }

    if (!fallbackToDefault) return undefined;
    return accounts.find(a => a.isDefault) || accounts[0];
}

/**
 * Queries live IndexedDB directly on every request (no caching).
 */
async function buildLiveFinancialContext(dateRange: DateRange, salaryDay: number) {
    const [
        transactions,
        categories,
        accounts,
        transfers,
        savingsGoals,
        billReminders,
        recurring,
        ledger,
    ] = await Promise.all([
        db.transactions.orderBy('date').reverse().toArray(),
        db.categories.toArray(),
        db.accounts.toArray(),
        db.accountTransfers.toArray(),
        db.savingsGoals.toArray(),
        db.billReminders.toArray(),
        db.recurringTransactions.toArray(),
        db.ledger.toArray(),
    ]);

    const today = getLocalTodayISO();
    const salaryRange = getDateRange('salary', undefined, undefined, salaryDay);
    const lastMonthRange = getDateRange('lastMonth');

    const categoryMap = new Map(categories.map(c => [c.id, c]));
    const accountMap = new Map(accounts.map(a => [a.id, a]));

    // Compute live account balances (same formula as AccountsView.tsx)
    const accountBalances: Record<number, number> = {};
    accounts.forEach(acc => {
        accountBalances[acc.id] = acc.manualBalance || 0;
    });
    transactions.forEach(tx => {
        if (tx.accountId && accountBalances[tx.accountId] !== undefined) {
            accountBalances[tx.accountId] += tx.type === 'income' ? tx.amount : -tx.amount;
        }
    });
    transfers.forEach(tf => {
        if (accountBalances[tf.fromAccountId] !== undefined) {
            accountBalances[tf.fromAccountId] -= tf.amount;
        }
        if (accountBalances[tf.toAccountId] !== undefined) {
            accountBalances[tf.toAccountId] += tf.amount;
        }
    });

    const totalAccountBalance = Object.values(accountBalances).reduce((s, v) => s + v, 0);

    // Filter active period transactions
    const periodTxs = transactions.filter(
        tx => tx.date >= dateRange.startDate && tx.date <= dateRange.endDate
    );
    const periodIncome = periodTxs
        .filter(t => t.type === 'income')
        .reduce((s, t) => s + t.amount, 0);
    const periodExpense = periodTxs
        .filter(t => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);

    // Last month comparison
    const lastMonthTxs = transactions.filter(
        tx => tx.date >= lastMonthRange.startDate && tx.date <= lastMonthRange.endDate
    );
    const lastMonthIncome = lastMonthTxs
        .filter(t => t.type === 'income')
        .reduce((s, t) => s + t.amount, 0);
    const lastMonthExpense = lastMonthTxs
        .filter(t => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);

    // Category spending breakdown in active period
    const categoryTotals = new Map<number, number>();
    periodTxs
        .filter(t => t.type === 'expense')
        .forEach(t => {
            categoryTotals.set(t.categoryId, (categoryTotals.get(t.categoryId) || 0) + t.amount);
        });

    const categoryBreakdown = Array.from(categoryTotals.entries())
        .map(([catId, spent]) => {
            const cat = categoryMap.get(catId);
            const limit = cat?.budgetLimit;
            const pct = limit && limit > 0 ? Math.round((spent / limit) * 100) : null;
            return {
                name: cat?.name || 'Unknown',
                spent,
                budgetLimit: limit || null,
                budgetPct: pct,
            };
        })
        .sort((a, b) => b.spent - a.spent);

    // Include budgeted categories with 0 spending too
    const budgetedUnused = categories
        .filter(c => c.budgetLimit && c.budgetLimit > 0 && !categoryTotals.has(c.id))
        .map(c => ({
            name: c.name,
            spent: 0,
            budgetLimit: c.budgetLimit!,
            budgetPct: 0,
        }));

    // Unpaid ledger summary
    const unpaidReceivables = ledger.filter(l => l.type === 'receivable' && !l.isPaid);
    const unpaidPayables = ledger.filter(l => l.type === 'payable' && !l.isPaid);

    // Recent transactions (compact, up to 45 total: period + latest overall)
    const seenIds = new Set<number>();
    const sampleTxs = [...periodTxs.slice(0, 35), ...transactions.slice(0, 20)]
        .filter(tx => {
            if (seenIds.has(tx.id)) return false;
            seenIds.add(tx.id);
            return true;
        })
        .slice(0, 45)
        .map(tx => {
            const cat = categoryMap.get(tx.categoryId)?.name || 'Unknown';
            const acc = tx.accountId ? accountMap.get(tx.accountId)?.name || '' : '';
            const tags = tx.tags?.length ? ` [${tx.tags.map(t => `#${t}`).join(' ')}]` : '';
            const note = tx.note ? ` (${tx.note})` : '';
            return `${tx.date} | ${tx.type} | ${formatCurrency(tx.amount)} | ${cat}${acc ? ` | ${acc}` : ''}${note}${tags}`;
        });

    const contextText = [
        `TODAY: ${today}`,
        `CURRENCY: IDR (Indonesian Rupiah)`,
        `ACTIVE DASHBOARD PERIOD: ${dateRange.label} (${dateRange.startDate} to ${dateRange.endDate})`,
        `SALARY PERIOD (Day ${salaryDay}): ${salaryRange.startDate} to ${salaryRange.endDate}`,
        ``,
        `ACTIVE PERIOD SUMMARY:`,
        `- Income: ${formatCurrency(periodIncome)}`,
        `- Expense: ${formatCurrency(periodExpense)}`,
        `- Net Cashflow: ${formatCurrency(periodIncome - periodExpense)}`,
        `- Transactions Count: ${periodTxs.length} (Total all-time: ${transactions.length})`,
        `- Last Month (${lastMonthRange.startDate} to ${lastMonthRange.endDate}): Income ${formatCurrency(lastMonthIncome)}, Expense ${formatCurrency(lastMonthExpense)}`,
        ``,
        `ACCOUNTS & LIVE BALANCES (Total: ${formatCurrency(totalAccountBalance)}):`,
        ...accounts.map(
            a => `- ${a.name} (type: ${a.type}${a.isDefault ? ', default' : ''}): ${formatCurrency(accountBalances[a.id] || 0)}`
        ),
        ``,
        `AVAILABLE CATEGORIES:`,
        `- Expense: ${categories.filter(c => c.type === 'expense' || c.type === 'both').map(c => c.name).join(', ') || 'None'}`,
        `- Income: ${categories.filter(c => c.type === 'income' || c.type === 'both').map(c => c.name).join(', ') || 'None'}`,
        ``,
        `PERIOD EXPENSE BY CATEGORY & BUDGETS:`,
        ...(categoryBreakdown.length + budgetedUnused.length > 0
            ? [...categoryBreakdown, ...budgetedUnused].map(
                c => `- ${c.name}: ${formatCurrency(c.spent)}${c.budgetLimit ? ` / Budget ${formatCurrency(c.budgetLimit)} (${c.budgetPct}%)` : ''}`
            )
            : ['- No expenses recorded in active period.']),
        ``,
        `SAVINGS GOALS:`,
        ...(savingsGoals.length > 0
            ? savingsGoals.map(
                g => `- ${g.name}: ${formatCurrency(g.currentAmount)} / ${formatCurrency(g.targetAmount)}${g.deadline ? ` (deadline ${g.deadline})` : ''}`
            )
            : ['- None']),
        ``,
        `BILL REMINDERS:`,
        ...(billReminders.filter(b => b.isActive).length > 0
            ? billReminders.filter(b => b.isActive).map(b => `- ${b.name}: ${formatCurrency(b.amount)} (due day ${b.dueDay})`)
            : ['- None']),
        ``,
        `RECURRING TRANSACTIONS:`,
        ...(recurring.filter(r => r.isActive).length > 0
            ? recurring.filter(r => r.isActive).map(
                r => `- ${r.type} ${formatCurrency(r.amount)} (${r.frequency}, ${categoryMap.get(r.categoryId)?.name || 'Unknown'}${r.note ? `, ${r.note}` : ''})`
            )
            : ['- None']),
        ``,
        `UNPAID LEDGER (LOANS/DEBTS):`,
        `- Receivables (owed to user): ${formatCurrency(unpaidReceivables.reduce((s, i) => s + i.amount, 0))} (${unpaidReceivables.length} items)${unpaidReceivables.length > 0 ? ' -> ' + unpaidReceivables.map(i => `${i.personName}: ${formatCurrency(i.amount)}${i.dueDate ? ` due ${i.dueDate}` : ''}`).join('; ') : ''}`,
        `- Payables (user owes): ${formatCurrency(unpaidPayables.reduce((s, i) => s + i.amount, 0))} (${unpaidPayables.length} items)${unpaidPayables.length > 0 ? ' -> ' + unpaidPayables.map(i => `${i.personName}: ${formatCurrency(i.amount)}${i.dueDate ? ` due ${i.dueDate}` : ''}`).join('; ') : ''}`,
        ``,
        `RECENT TRANSACTIONS (newest first):`,
        ...(sampleTxs.length > 0 ? sampleTxs : ['- None']),
    ].join('\n');

    return {
        contextText,
        categories,
        accounts,
        today,
    };
}

function buildSystemPrompt(contextText: string, language: Language): string {
    const defaultLang = language === 'id' ? 'Indonesian' : 'English';
    return `You are SpendWise AI, a fast, accurate personal finance assistant inside the SpendWise app.

YOUR TWO CORE ROLES:
1. PRIMARY FOCUS — DATA INPUT: Whenever the user mentions spending, earning, buying, paying, receiving money, transferring between accounts, or lending/borrowing money, extract structured draft action(s) so the user can save them in 1 tap. Support multiple items in a single message.
2. QUICK RECAP & FINANCIAL Q&A: Answer questions about the user's finances accurately using ONLY the LIVE FINANCIAL DATA below, or produce a crisp, actionable Quick Recap when asked.

LANGUAGE:
- Respond in the same language as the user's message. If ambiguous (or for quick actions), default to ${defaultLang}.
- Format monetary amounts as Indonesian Rupiah (e.g., Rp 50.000).
- Understand Indonesian & English shorthand numbers: "rb"/"ribu"/"k" = 1,000; "jt"/"juta"/"m" = 1,000,000.

OUTPUT FORMAT — ALWAYS RETURN A SINGLE VALID JSON OBJECT (no markdown fences outside JSON):
{
  "intent": "input" | "recap" | "qa",
  "reply": "Friendly, concise markdown text (bold **text** and bullet points allowed).",
  "actions": [
    // Include ONLY when intent is "input" (empty [] for recap/qa).
    // 1) For income or expense transaction:
    {
      "kind": "transaction",
      "type": "expense" | "income",
      "amount": 50000,
      "categoryName": "Exact category name from AVAILABLE CATEGORIES",
      "accountName": "Exact account name from ACCOUNTS (optional)",
      "date": "YYYY-MM-DD (default to TODAY unless user specifies yesterday/another date)",
      "note": "Short clean description",
      "tags": ["optional", "tags"]
    }
    // 2) For transfer between user's own accounts:
    // { "kind": "transfer", "amount": 500000, "fromAccountName": "Bank", "toAccountName": "E-Wallet", "date": "YYYY-MM-DD", "note": "Top up" }
    // 3) For loan/debt ledger entry (someone owes user = receivable, user owes someone = payable):
    // { "kind": "ledger", "ledgerType": "receivable" | "payable", "personName": "Budi", "amount": 100000, "dueDate": "YYYY-MM-DD", "note": "Lunch split" }
  ]
}

STRICT RULES:
- For "input": Always put extracted items in "actions" and briefly confirm in "reply" that the user can review/edit and tap Save. Do NOT claim the item is already saved—the user confirms via the Save button.
- For "recap": Provide a scannable Quick Recap covering: (1) Active period Income, Expense & Net Cashflow, (2) Top spending categories & any budget alerts (>=80%), (3) Total account balance, (4) Unpaid debts/receivables or upcoming bills if any, and (5) 1-2 brief, practical tips.
- For "qa": Cite exact numbers from LIVE FINANCIAL DATA. Never invent transactions or balances.
- If a number is missing in an input attempt (e.g. "I bought coffee"), ask for the amount cleanly with "actions": [].

=== LIVE FINANCIAL DATA (FRESH, UNCACHED) ===
${contextText}`;
}

function normalizeActions(
    rawActions: unknown,
    categories: Category[],
    accounts: Account[],
    today: string
): ChatActionItem[] {
    if (!Array.isArray(rawActions)) return [];

    const normalized: ChatActionItem[] = [];

    rawActions.forEach((item, index) => {
        if (!item || typeof item !== 'object') return;
        const raw = item as RawAiAction;
        const amount = parseNumericAmount(raw.amount);
        if (amount <= 0) return;

        const kind = raw.kind === 'transfer' || raw.kind === 'ledger' ? raw.kind : 'transaction';
        const date = isValidISODate(raw.date) ? raw.date : today;
        const actionId = `act-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;

        if (kind === 'transfer') {
            const fromAcc = matchAccount(raw.fromAccountName, accounts, true);
            let toAcc = matchAccount(raw.toAccountName, accounts, false);
            if (!toAcc || (fromAcc && toAcc.id === fromAcc.id)) {
                toAcc = accounts.find(a => a.id !== fromAcc?.id);
            }
            if (!fromAcc || !toAcc) return;

            normalized.push({
                id: actionId,
                kind: 'transfer',
                amount,
                fromAccountId: fromAcc.id,
                fromAccountName: fromAcc.name,
                toAccountId: toAcc.id,
                toAccountName: toAcc.name,
                date,
                note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
                status: 'pending',
            });
            return;
        }

        if (kind === 'ledger') {
            const personName =
                typeof raw.personName === 'string' && raw.personName.trim()
                    ? raw.personName.trim()
                    : 'Unknown';
            const ledgerType = raw.ledgerType === 'payable' ? 'payable' : 'receivable';

            normalized.push({
                id: actionId,
                kind: 'ledger',
                ledgerType,
                personName,
                amount,
                dueDate: isValidISODate(raw.dueDate) ? raw.dueDate : undefined,
                note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
                status: 'pending',
            });
            return;
        }

        // Default: transaction
        const txType: 'income' | 'expense' = raw.type === 'income' ? 'income' : 'expense';
        const matchedCat = matchCategory(raw.categoryName, txType, categories);
        const matchedAcc = matchAccount(raw.accountName, accounts, true);
        const tags = Array.isArray(raw.tags)
            ? raw.tags
                .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
                .map(t => t.trim().replace(/^#/, ''))
                .slice(0, 5)
            : undefined;

        normalized.push({
            id: actionId,
            kind: 'transaction',
            type: txType,
            amount,
            categoryId: matchedCat?.id,
            categoryName: matchedCat?.name || raw.categoryName || 'Uncategorized',
            accountId: matchedAcc?.id,
            accountName: matchedAcc?.name || raw.accountName,
            date,
            note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
            tags: tags && tags.length > 0 ? tags : undefined,
            status: 'pending',
        });
    });

    return normalized;
}

function parseAssistantJson(
    rawText: string,
    categories: Category[],
    accounts: Account[],
    today: string
): AiAssistantReply {
    const trimmed = rawText.trim();

    // Strip optional ```json ... ``` wrapper
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;

    // Try direct JSON parse or extract outermost JSON object
    const jsonMatch = candidate.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
        try {
            const parsed = JSON.parse(jsonMatch[0]) as {
                intent?: string;
                reply?: string;
                actions?: unknown;
            };

            const actions = normalizeActions(parsed.actions, categories, accounts, today);
            const intent: 'input' | 'recap' | 'qa' =
                parsed.intent === 'recap'
                    ? 'recap'
                    : parsed.intent === 'input' || actions.length > 0
                        ? 'input'
                        : 'qa';

            const reply =
                typeof parsed.reply === 'string' && parsed.reply.trim()
                    ? parsed.reply.trim()
                    : actions.length > 0
                        ? 'Here is the entry I extracted. Please review and tap Save.'
                        : trimmed;

            return { intent, reply, actions };
        } catch {
            // Fall through to plain-text fallback
        }
    }

    return {
        intent: 'qa',
        reply: trimmed || 'I could not generate a response. Please try again.',
        actions: [],
    };
}

async function callOpenAI(
    config: AiConfig,
    systemPrompt: string,
    history: ChatMessage[],
    userMessage: string
): Promise<string> {
    const baseUrl = (config.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const recentHistory = history.slice(-10).map(m => ({
        role: m.role,
        content: m.content,
    }));

    const isReasoningModel = /^(o1|o3|o4|gpt-5)/i.test(config.model);
    const body: Record<string, unknown> = {
        model: config.model,
        messages: [
            { role: 'system', content: systemPrompt },
            ...recentHistory,
            { role: 'user', content: userMessage },
        ],
    };

    if (!isReasoningModel) {
        body.temperature = 0.3;
    }

    const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        cache: 'no-store',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        let errMessage = `OpenAI API error (${response.status})`;
        try {
            const errJson = await response.json();
            errMessage = errJson?.error?.message || errMessage;
        } catch {
            // ignore JSON parse error
        }
        throw new Error(errMessage);
    }

    const data = await response.json();
    return data?.choices?.[0]?.message?.content || '';
}

async function callGemini(
    config: AiConfig,
    systemPrompt: string,
    history: ChatMessage[],
    userMessage: string
): Promise<string> {
    const recentHistory = history.slice(-10).map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
    }));

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

    const makeRequest = async (useJsonMime: boolean) => {
        const payload: Record<string, unknown> = {
            system_instruction: {
                parts: [{ text: systemPrompt }],
            },
            contents: [
                ...recentHistory,
                { role: 'user', parts: [{ text: userMessage }] },
            ],
            generationConfig: useJsonMime
                ? { temperature: 0.3, responseMimeType: 'application/json' }
                : { temperature: 0.3 },
        };

        return fetch(endpoint, {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
    };

    let response = await makeRequest(true);

    // Retry once without responseMimeType if a specific Gemini model rejects JSON mode
    if (!response.ok && response.status === 400) {
        response = await makeRequest(false);
    }

    if (!response.ok) {
        let errMessage = `Gemini API error (${response.status})`;
        try {
            const errJson = await response.json();
            errMessage = errJson?.error?.message || errMessage;
        } catch {
            // ignore JSON parse error
        }
        throw new Error(errMessage);
    }

    const data = await response.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

/**
 * Sends a live, uncached prompt to the user's configured AI provider.
 */
export async function sendAiChatMessage(params: {
    userMessage: string;
    history: ChatMessage[];
    config: AiConfig;
    dateRange: DateRange;
    salaryDay: number;
    language: Language;
}): Promise<AiAssistantReply> {
    const { userMessage, history, config, dateRange, salaryDay, language } = params;

    if (!config.apiKey.trim()) {
        throw new Error('API key not configured. Please add your API key in Settings → Features.');
    }

    // Always build fresh context directly from IndexedDB — no cache
    const { contextText, categories, accounts, today } = await buildLiveFinancialContext(
        dateRange,
        salaryDay
    );

    const systemPrompt = buildSystemPrompt(contextText, language);

    const rawText =
        config.provider === 'openai'
            ? await callOpenAI(config, systemPrompt, history, userMessage)
            : await callGemini(config, systemPrompt, history, userMessage);

    return parseAssistantJson(rawText, categories, accounts, today);
}

/**
 * Generates the Quick Recap prompt in the user's active language.
 */
export function getQuickRecapPrompt(language: Language, periodLabel: string): string {
    if (language === 'id') {
        return `Buatkan Quick Recap keuangan saya untuk periode aktif (${periodLabel}): ringkasan pemasukan, pengeluaran, saldo bersih, kategori pengeluaran terbesar, status anggaran, total saldo akun, utang/piutang belum lunas (jika ada), serta 1-2 saran singkat.`;
    }
    return `Give me a Quick Recap of my finances for the active period (${periodLabel}): income, expenses, net cashflow, top spending categories, budget status, total account balances, unpaid receivables/payables (if any), and 1-2 brief tips.`;
}

/**
 * Converts scanned receipt fields into a normalized pending ChatActionItem.
 */
export function createReceiptDraftAction(
    receipt: {
        totalAmount: number | null;
        date: string | null;
        merchant: string | null;
        items: string | null;
        suggestedCategory: string | null;
    },
    categories: Category[],
    accounts: Account[]
): ChatActionItem | null {
    const amount = parseNumericAmount(receipt.totalAmount);
    if (amount <= 0) return null;

    const matchedCat = matchCategory(receipt.suggestedCategory || undefined, 'expense', categories);
    const defaultAcc = matchAccount(undefined, accounts, true);
    const note = [receipt.merchant, receipt.items].filter(Boolean).join(' - ') || undefined;

    return {
        id: `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'transaction',
        type: 'expense',
        amount,
        categoryId: matchedCat?.id,
        categoryName: matchedCat?.name || receipt.suggestedCategory || 'Uncategorized',
        accountId: defaultAcc?.id,
        accountName: defaultAcc?.name,
        date: isValidISODate(receipt.date) ? receipt.date : getLocalTodayISO(),
        note,
        tags: ['receipt'],
        status: 'pending',
    };
}

