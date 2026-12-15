/**
 * Project configuration
 */
export const config = {
    group: 'SLZ Freitagsgruppe',
    shifts: ['Früh', 'Spät'],
    shiftTimes: ['09:30–11:30', '11:30–13:30'],
    weekday: 5, // Friday
    monthsAhead: 6, // Dates shown from today, past dates stay in the database
    tagColors: 16, // Antwerp + Luzern, each color is used by one person only

    // School holidays are loaded automatically (see FERIEN_REGION in the API),
    // public holidays are calculated in calendar.ts.
    // Extra days off can be added here as [from, to] (inclusive, ISO dates).
    ferien: [] as [string, string][],

    // Greeting in the header, one picked at random per visit: short, well known, works with a name
    greetings: [
        'Hallo',
        'Hi',
        'Hey',
        'Moin',
        'Servus',
        'Grüezi',
        'Salut',
        'Ciao',
        'Hola',
        'Olá',
        'Bonjour',
        'Hej',
        'Hoi',
        'Ahoj',
        'Merhaba',
        'Salam',
        'Shalom',
        'Jambo',
        'Aloha',
        'Namaste',
    ],

    storageKeys: {
        code: 'slz-code',
        me: 'slz-me',
        schedule: 'slz-schedule', // last known schedule, for offline use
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
