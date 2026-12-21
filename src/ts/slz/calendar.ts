import { config, WEEKDAYS } from '@ts/slz/config';
import type { Ferien } from '@ts/slz/types';

/**
 * Calendar helpers: Friday dates, labels and NRW public holidays
 */

const pad = (n: number): string => String(n).padStart(2, '0');

export function toIso(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Formats an ISO date as "05.02.", with weekday "Fr 05.02."
 */
export function dayLabel(iso: string, withWeekday = false): string {
    const [, month, day] = iso.split('-');
    const label = `${day}.${month}.`;
    return withWeekday ? `${WEEKDAYS[new Date(`${iso}T12:00:00`).getDay()]} ${label}` : label;
}

/**
 * Dates of the given weekdays (1 = Monday) from today until `monthsAhead` months later.
 * Past dates are not shown, but stay in the database.
 */
export function upcomingDates(weekdays: number[]): string[] {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    const end = new Date(date);
    end.setMonth(end.getMonth() + config.monthsAhead);

    const dates: string[] = [];
    while (date <= end) {
        if (weekdays.includes(date.getDay())) dates.push(toIso(date));
        date.setDate(date.getDate() + 1);
    }
    return dates;
}

/**
 * Easter Sunday (anonymous Gregorian algorithm)
 */
function easter(year: number): Date {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;

    return new Date(year, month - 1, day);
}

const holidayCache = new Map<number, Record<string, string>>();

/**
 * Public holidays in North Rhine-Westphalia
 */
function holidays(year: number): Record<string, string> {
    const cached = holidayCache.get(year);
    if (cached) return cached;

    const sunday = easter(year);
    const relative = (days: number): string => {
        const date = new Date(sunday);
        date.setDate(date.getDate() + days);
        return toIso(date);
    };

    const result = {
        [`${year}-01-01`]: 'Neujahr',
        [relative(-2)]: 'Karfreitag',
        [relative(1)]: 'Ostermontag',
        [`${year}-05-01`]: 'Tag der Arbeit',
        [relative(39)]: 'Christi Himmelfahrt',
        [relative(50)]: 'Pfingstmontag',
        [relative(60)]: 'Fronleichnam',
        [`${year}-10-03`]: 'Tag der Deutschen Einheit',
        [`${year}-11-01`]: 'Allerheiligen',
        [`${year}-12-25`]: '1. Weihnachtstag',
        [`${year}-12-26`]: '2. Weihnachtstag',
    };
    holidayCache.set(year, result);

    return result;
}

/**
 * Returns the reason why a date is off (public holiday or school holidays), or null
 */
export function offReason(iso: string, ferien: Ferien[] = []): string | null {
    const holiday = holidays(Number(iso.slice(0, 4)))[iso];
    if (holiday) return holiday;

    return ferien.find((f) => iso >= f.from && iso <= f.to)?.name ?? null;
}
