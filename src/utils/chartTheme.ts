export interface ChartThemePalette {
    textColor: string;
    mutedTextColor: string;
    gridColor: string;
    tooltipBg: string;
    tooltipTitleColor: string;
    tooltipBodyColor: string;
    tooltipBorder: string;
    accent: string;
    accentSoft: string;
    income: string;
    incomeSoft: string;
    expense: string;
    expenseSoft: string;
    series: string[];
}

export function getChartTheme(theme: 'dark' | 'light'): ChartThemePalette {
    if (theme === 'light') {
        return {
            textColor: '#4B5563',
            mutedTextColor: '#596574',
            gridColor: 'rgba(17, 24, 39, 0.08)',
            tooltipBg: '#111827',
            tooltipTitleColor: '#F9FAFB',
            tooltipBodyColor: '#E5E7EB',
            tooltipBorder: '#374151',
            accent: '#1D4ED8',
            accentSoft: 'rgba(29, 78, 216, 0.14)',
            income: '#15803D',
            incomeSoft: 'rgba(21, 128, 61, 0.72)',
            expense: '#B91C1C',
            expenseSoft: 'rgba(185, 28, 28, 0.72)',
            series: ['#1D4ED8', '#0F766E', '#B45309', '#B91C1C', '#4338CA', '#0369A1'],
        };
    }

    return {
        textColor: '#9AA5B4',
        mutedTextColor: '#8B97A8',
        gridColor: 'rgba(240, 244, 248, 0.08)',
        tooltipBg: '#1F2630',
        tooltipTitleColor: '#F0F4F8',
        tooltipBodyColor: '#CBD5E1',
        tooltipBorder: '#384354',
        accent: '#60A5FA',
        accentSoft: 'rgba(96, 165, 250, 0.16)',
        income: '#34D399',
        incomeSoft: 'rgba(52, 211, 153, 0.72)',
        expense: '#F87171',
        expenseSoft: 'rgba(248, 113, 113, 0.72)',
        series: ['#60A5FA', '#2DD4BF', '#FBBF24', '#F87171', '#818CF8', '#38BDF8'],
    };
}
