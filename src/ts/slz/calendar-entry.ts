import { config, groupOfDate } from '@ts/slz/config';
import { cInfo } from '@ts/humans/helper';

/**
 * "Zum Kalender hinzufügen" for one shift
 *
 * - Android: opens Google Calendar with a pre-filled entry (no file needed)
 * - everything else: opens the calendar file from the API. iPhone and Mac show
 *   the system dialog, other systems download it for Outlook and co.
 *
 * The entry is a copy: changes in the schedule don't reach the calendar.
 */
export function addToCalendar(date: string, slot: number): void {
    const name = config.shifts[slot];
    const [start, end] = (config.shiftTimes[slot] ?? '').split('–');
    const day = date.replaceAll('-', '');
    const time = (t: string): string => `${day}T${t.replace(':', '')}00`;

    if (/android/i.test(navigator.userAgent)) {
        const url = new URL('https://calendar.google.com/calendar/render');
        url.search = new URLSearchParams({
            action: 'TEMPLATE',
            text: `${groupOfDate(date)?.title ?? config.title} · ${name}`,
            dates: `${time(start)}/${time(end)}`,
            ctz: 'Europe/Berlin',
            details: `${name}schicht ${config.shiftTimes[slot]}`,
        }).toString();
        cInfo('Calendar: Google', url.toString());
        window.open(url, '_blank', 'noopener');
        return;
    }

    cInfo('Calendar: ics', date, slot);
    window.location.href = `/api/ics/${date}/${slot}.ics`;
}
