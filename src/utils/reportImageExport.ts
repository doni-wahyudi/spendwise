import { formatCurrency } from './currency';

export interface ReportSummaryImageData {
    title: string;
    periodLabel: string;
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    savingsRate: number;
    dailyAverage: number;
    peakDay?: string;
    peakAmount?: number;
    topCategories: {
        name: string;
        color: string;
        amount: number;
        percentage: number;
    }[];
    theme: 'dark' | 'light';
    language: 'id' | 'en';
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

/**
 * Renders a high-DPI (2x) branded PNG summary card of the active financial report
 * using native HTML5 Canvas and triggers a direct file download.
 */
export function exportReportSummaryPng(data: ReportSummaryImageData, filename: string): void {
    const isDark = data.theme === 'dark';
    const isId = data.language === 'id';

    const cats = data.topCategories.slice(0, 6);
    const width = 900;
    const catSectionHeight = cats.length > 0 ? 70 + cats.length * 52 : 90;
    const height = 430 + catSectionHeight;
    const scale = 2;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);

    const colors = isDark
        ? {
            bg: '#0E1116',
            card: '#161B22',
            surface: '#1F2630',
            border: '#2B3340',
            text: '#F0F4F8',
            muted: '#9AA5B4',
            primary: '#2563EB',
            income: '#34D399',
            expense: '#F87171',
        }
        : {
            bg: '#F8FAFC',
            card: '#FFFFFF',
            surface: '#F1F5F9',
            border: '#E2E8F0',
            text: '#0F172A',
            muted: '#64748B',
            primary: '#2563EB',
            income: '#15803D',
            expense: '#B91C1C',
        };

    // Background
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);

    // Main outer card
    drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 20);
    ctx.fillStyle = colors.card;
    ctx.fill();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Brand accent bar
    drawRoundedRect(ctx, 60, 64, 8, 36, 4);
    ctx.fillStyle = colors.primary;
    ctx.fill();

    // Header
    ctx.fillStyle = colors.text;
    ctx.font = '700 28px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('SpendWise', 80, 88);

    ctx.fillStyle = colors.muted;
    ctx.font = '500 16px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(`${data.title} · ${data.periodLabel}`, 80, 114);

    // 3 KPI Cards (Income, Expense, Net Balance)
    const kpiY = 144;
    const kpiW = 248;
    const kpiH = 98;
    const kpiGap = 18;
    const kpis = [
        {
            label: isId ? 'Total Pemasukan' : 'Total Income',
            value: `+${formatCurrency(data.totalIncome)}`,
            color: colors.income,
        },
        {
            label: isId ? 'Total Pengeluaran' : 'Total Expense',
            value: `-${formatCurrency(data.totalExpense)}`,
            color: colors.expense,
        },
        {
            label: isId ? 'Saldo Bersih' : 'Net Balance',
            value: `${data.netBalance >= 0 ? '+' : ''}${formatCurrency(data.netBalance)}`,
            color: data.netBalance >= 0 ? colors.income : colors.expense,
        },
    ];

    kpis.forEach((kpi, idx) => {
        const x = 60 + idx * (kpiW + kpiGap);
        drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 14);
        ctx.fillStyle = colors.surface;
        ctx.fill();
        ctx.strokeStyle = colors.border;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = colors.muted;
        ctx.font = '600 13px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(kpi.label, x + 18, kpiY + 32);

        ctx.fillStyle = kpi.color;
        ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(kpi.value, x + 18, kpiY + 68);
    });

    // Secondary metrics strip
    const metaY = 264;
    drawRoundedRect(ctx, 60, metaY, width - 120, 56, 12);
    ctx.fillStyle = colors.surface;
    ctx.fill();

    ctx.fillStyle = colors.muted;
    ctx.font = '500 14px "Plus Jakarta Sans", -apple-system, sans-serif';
    const rateLabel = isId ? 'Rasio Tabungan' : 'Savings Rate';
    const avgLabel = isId ? 'Rata-rata Harian' : 'Daily Avg';
    const peakLabel = isId ? 'Hari Tertinggi' : 'Peak Day';

    ctx.fillText(`${rateLabel}: `, 80, metaY + 34);
    ctx.fillStyle = colors.text;
    ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(`${data.savingsRate.toFixed(1)}%`, 200, metaY + 34);

    ctx.fillStyle = colors.muted;
    ctx.font = '500 14px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(`${avgLabel}: `, 310, metaY + 34);
    ctx.fillStyle = colors.text;
    ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(formatCurrency(data.dailyAverage), 438, metaY + 34);

    if (data.peakDay && data.peakAmount && data.peakAmount > 0) {
        ctx.fillStyle = colors.muted;
        ctx.font = '500 14px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(`${peakLabel}: `, 605, metaY + 34);
        ctx.fillStyle = colors.text;
        ctx.font = '700 14px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(data.peakDay, 706, metaY + 34);
    }

    // Category Breakdown section
    const catStartY = 356;
    ctx.fillStyle = colors.text;
    ctx.font = '700 18px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(isId ? 'Ringkasan Kategori Teratas' : 'Top Categories Breakdown', 60, catStartY);

    if (cats.length === 0) {
        ctx.fillStyle = colors.muted;
        ctx.font = '500 15px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(isId ? 'Belum ada data transaksi di periode ini.' : 'No transaction data in this period.', 60, catStartY + 38);
    } else {
        const barWidth = width - 120;
        cats.forEach((cat, i) => {
            const rowY = catStartY + 34 + i * 52;

            // Color dot
            ctx.beginPath();
            ctx.arc(68, rowY, 6, 0, Math.PI * 2);
            ctx.fillStyle = cat.color || colors.primary;
            ctx.fill();

            // Category name
            ctx.fillStyle = colors.text;
            ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, sans-serif';
            ctx.fillText(cat.name, 84, rowY + 5);

            // Amount & % right-aligned
            const rightText = `${formatCurrency(cat.amount)}  (${cat.percentage.toFixed(1)}%)`;
            ctx.textAlign = 'right';
            ctx.fillStyle = colors.muted;
            ctx.font = '600 14px "Plus Jakarta Sans", -apple-system, sans-serif';
            ctx.fillText(rightText, width - 60, rowY + 5);
            ctx.textAlign = 'left';

            // Progress bar track
            drawRoundedRect(ctx, 60, rowY + 14, barWidth, 10, 5);
            ctx.fillStyle = colors.surface;
            ctx.fill();

            // Progress bar fill
            const fillW = Math.max(8, Math.min(barWidth, (barWidth * cat.percentage) / 100));
            drawRoundedRect(ctx, 60, rowY + 14, fillW, 10, 5);
            ctx.fillStyle = cat.color || colors.primary;
            ctx.fill();
        });
    }

    // Footer
    ctx.fillStyle = colors.muted;
    ctx.font = '500 12px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(
        `Generated by SpendWise · ${new Date().toLocaleDateString(isId ? 'id-ID' : 'en-US')}`,
        60,
        height - 50
    );

    canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }, 'image/png');
}
