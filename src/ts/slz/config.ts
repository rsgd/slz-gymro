/**
 * Project configuration
 */
export const config = {
    group: 'SLZ Freitagsgruppe',
    shifts: ['Früh', 'Spät'],
    shiftTimes: ['09:30–11:30', '11:30–13:30'],
    weekday: 5, // Friday
    weeksAhead: 20, // Number of weeks shown from today
    tagColors: 16, // Antwerp + Luzern, each color is used by one person only

    // School holidays NRW as [from, to] ranges (inclusive, ISO dates)
    // Public holidays are calculated in calendar.ts
    ferien: [] as [string, string][],

    storageKeys: {
        code: 'slz-code',
        me: 'slz-me',
    },
} as const;

export const MONTHS = [
    'Januar',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember',
];
