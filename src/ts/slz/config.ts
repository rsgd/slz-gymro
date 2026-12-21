import type { Group } from '@ts/slz/types';

/**
 * Project configuration
 */
export const config = {
    title: 'SLZ Schichtplan', // header without a group (overview of all days)
    shifts: ['Früh', 'Spät'],
    shiftTimes: ['09:30–11:30', '11:30–13:30'],
    monthsAhead: 6, // Dates shown from today, past dates stay in the database

    // One group per weekday plus Springer (no own day, they see and help on all days).
    // Keep in sync with GROUPS in the API.
    groups: [
        { key: 'montag', name: 'Montag', title: 'SLZ Montagsgruppe', short: 'Mo', weekday: 1 },
        { key: 'dienstag', name: 'Dienstag', title: 'SLZ Dienstagsgruppe', short: 'Di', weekday: 2 },
        { key: 'mittwoch', name: 'Mittwoch', title: 'SLZ Mittwochsgruppe', short: 'Mi', weekday: 3 },
        { key: 'donnerstag', name: 'Donnerstag', title: 'SLZ Donnerstagsgruppe', short: 'Do', weekday: 4 },
        { key: 'freitag', name: 'Freitag', title: 'SLZ Freitagsgruppe', short: 'Fr', weekday: 5 },
        { key: 'springer', name: 'Springer', title: 'SLZ Springer', short: 'Springer', weekday: null },
    ] as const satisfies readonly Group[],

    // Within a group each color belongs to one person. The picker shows the free ones in this
    // order (by hue): 1–8 Antwerp, 9–16 Luzern, 17–24 muted (Figma tag-ruhig)
    tagColors: 24,
    colorOrder: [24, 8, 4, 21, 22, 5, 13, 17, 1, 9, 15, 6, 2, 18, 10, 16, 19, 12, 7, 11, 14, 3, 20, 23],

    // School holidays are loaded automatically (see FERIEN_REGION in the API),
    // public holidays are calculated in calendar.ts.
    // Extra days off can be added here as [from, to] (inclusive, ISO dates).
    ferien: [] as [string, string][],

    // Greeting in the header, one picked at random per visit: short, well known, works with a name
    greetings: [
        'Hallo',
        'Hey',
        'Moin',
        'Servus',
        'Salut',
        'Ciao',
        'Hola',
        'Olá',
        'Hej',
        'Hoi',
        'Ahoj',
    ],
    greetingPause: 60 * 60 * 1000, // away for this long (ms) counts as a new visit

    storageKeys: {
        code: 'slz-code',
        me: 'slz-me',
        greeting: 'slz-greeting', // last greeting, so the next visit gets another one
        schedule: 'slz-schedule', // last known schedule, for offline use
        group: 'slz-group', // group shown without a chosen person, 'alle' = all days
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

export const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export function groupByKey(key: string | null | undefined): Group | undefined {
    return config.groups.find((g) => g.key === key);
}

/** Group whose day this is (by weekday), undefined on weekends */
export function groupOfDate(iso: string): Group | undefined {
    const weekday = new Date(`${iso}T12:00:00`).getDay();
    return config.groups.find((g) => g.weekday === weekday);
}
