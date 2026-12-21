import Store from '@ts/slz/store';
import { config, MONTHS } from '@ts/slz/config';
import { dayLabel, offReason, upcomingDates } from '@ts/slz/calendar';
import { createTag } from '@ts/slz/tag';
import { markShiftIcon } from '@ts/slz/shift-icon';
import type { Filter, ShiftFreeing } from '@ts/slz/types';
import {
    cloneTemplate,
    fill,
    firstElement,
    prefersReducedMotion,
    publish,
    slot,
    subscribe,
} from '@ts/humans/helper';

/**
 * Schedule - Renders the list of months, days and shifts
 *
 * "Alle" shows one card per day. "Meine" and "Offen" show a compact list:
 * one card per month, one row per shift with date and shift on one line.
 * Showing several weekdays (Springer, overview), dates carry the weekday ("Fr 05.02.")
 * and the compact list leaves out the times.
 *
 * DOM Hooks:
 * - `.js-schedule` - list container
 * - `.js-day` / `.js-shift` - rendered triggers (event delegation)
 */
export default class Schedule {
    static #instance: Schedule;

    protected freeing: (ShiftFreeing & { at: number }) | null = null;
    protected renderedFilter: Filter | null = null;

    protected ui = {
        container: '.js-schedule',
        day: '.js-day',
        shift: '.js-shift',
    };

    protected config = {
        offClass: 'day--off',
        takenClass: 'is-taken',
        compactClass: 'schedule--compact',
        enteringClass: 'is-entering',
        continuedClass: 'list-row--continued',
        weekdaysClass: 'schedule--weekdays',
    };

    protected store = Store.getInstance();
    protected container: HTMLElement | null = null;

    protected constructor() {
        this.init();
    }

    public static getInstance(): Schedule {
        if (!Schedule.#instance) {
            Schedule.#instance = new Schedule();
        }
        return Schedule.#instance;
    }

    protected init(): void {
        this.container = document.querySelector(this.ui.container);
        this.registerDOMEvents();
        this.registerPubSubEvents();
    }

    protected registerDOMEvents(): void {
        this.container?.addEventListener('click', (event) => {
            const target = event.target as HTMLElement;

            const day = target.closest<HTMLButtonElement>(this.ui.day);
            if (day?.dataset.date && !day.disabled) {
                publish('sheet.requested', { name: 'day', context: { date: day.dataset.date } });
                return;
            }

            const shift = target.closest<HTMLElement>(this.ui.shift);
            if (shift?.dataset.date) {
                publish('sheet.requested', {
                    name: 'shift',
                    context: { date: shift.dataset.date, slot: Number(shift.dataset.slot) },
                });
            }
        });

        // Changes by others become visible when returning to the tab
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && this.store.hasCode) this.store.load();
        });

        window.addEventListener('online', () => {
            if (this.store.hasCode) this.store.load();
        });
    }

    protected registerPubSubEvents(): void {
        subscribe('store.updated', () => this.render());

        // Remember the shift being freed, so the next render can let the tag dissolve
        subscribe<ShiftFreeing>('shift.freeing', (_, detail) => {
            this.freeing = { ...detail, at: Date.now() };
        });
    }

    /* Rendering */

    protected personAt(date: string, slotIndex: number): string | null {
        return this.store.shiftAt(date, slotIndex)?.personId ?? null;
    }

    protected isOff(date: string): boolean {
        return Boolean(this.store.closedReason(date) || offReason(date, this.store.ferien));
    }

    protected isVisible(date: string): boolean {
        const { filter, me } = this.store;
        if (filter === 'all') return true;
        if (this.isOff(date)) return false;

        return config.shifts.some((_, i) =>
            filter === 'mine' ? this.personAt(date, i) === me?.id : !this.personAt(date, i),
        );
    }

    protected render(): void {
        if (!this.container) return;
        if (!this.store.isLoaded) {
            this.container.replaceChildren();
            return;
        }

        const dates = upcomingDates(this.store.weekdays);
        const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
        const fragment = document.createDocumentFragment();
        this.container.classList.toggle(this.config.compactClass, this.isCompact);
        this.container.classList.toggle(this.config.weekdaysClass, this.withWeekday);

        // Only a filter change animates the list, not the first load or updated data
        const { filter } = this.store;
        const changed = this.renderedFilter !== null && this.renderedFilter !== filter;
        this.container.classList.toggle(this.config.enteringClass, changed);
        this.renderedFilter = filter;

        for (const month of months) {
            const all = dates.filter((d) => d.startsWith(month));
            const visible = all.filter((d) => this.isVisible(d));
            if (visible.length) fragment.append(this.renderMonth(month, all, visible));
        }

        if (!fragment.childNodes.length) fragment.append(cloneTemplate('tpl-empty'));
        this.container.replaceChildren(fragment);
    }

    protected get isCompact(): boolean {
        return this.store.filter !== 'all';
    }

    /** Several weekdays on screen: "Fr 05.02." instead of "05.02." */
    protected get withWeekday(): boolean {
        return this.store.weekdays.length > 1;
    }

    protected renderMonth(month: string, all: string[], visible: string[]): DocumentFragment {
        const fragment = cloneTemplate('tpl-month');
        const [year, monthIndex] = month.split('-');

        fill(fragment, 'label', `${MONTHS[Number(monthIndex) - 1]} ${year}`);
        fill(fragment, 'info', this.monthInfo(all));

        const days = slot(fragment, 'days');
        if (days) {
            days.append(
                ...(this.isCompact
                    ? [this.renderList(visible)]
                    : visible.map((d) => this.renderDay(d))),
            );
        }

        return fragment;
    }

    protected monthInfo(dates: string[]): string {
        const open = dates.filter((d) => !this.isOff(d));

        if (this.store.filter === 'mine') {
            const me = this.store.me?.id;
            const mine = open.reduce(
                (sum, d) => sum + config.shifts.filter((_, i) => this.personAt(d, i) === me).length,
                0,
            );
            return mine === 1 ? '1 Schicht' : `${mine} Schichten`;
        }

        const free = open.reduce(
            (sum, d) => sum + config.shifts.filter((_, i) => !this.personAt(d, i)).length,
            0,
        );
        if (!free) return 'alles besetzt';
        return free === 1 ? '1 Schicht offen' : `${free} Schichten offen`;
    }

    /* Compact list (Meine / Offen) */

    protected renderList(dates: string[]): HTMLElement {
        const element = firstElement(cloneTemplate('tpl-list'));

        for (const date of dates) {
            let first = true;
            config.shifts.forEach((name, i) => {
                const row = this.renderRow(date, i, name);
                if (!row) return;
                // Second shift of the same day: date only once, hairline indented
                row.classList.toggle(this.config.continuedClass, !first);
                element.append(row);
                first = false;
            });
        }

        return element;
    }

    protected renderRow(date: string, index: number, name: string): HTMLElement | null {
        const { filter, me } = this.store;
        const data = this.store.shiftAt(date, index);
        const mine = Boolean(me && data?.personId === me.id);

        if (filter === 'mine' && !mine) return null;
        if (filter === 'open' && data?.personId) return null;

        const element = firstElement(cloneTemplate('tpl-row'));
        element.dataset.date = date;
        element.dataset.slot = String(index);

        fill(element, 'date', dayLabel(date, this.withWeekday));
        fill(element, 'name', name);
        markShiftIcon(element, index);
        // With weekdays the row gets narrow: no times
        fill(element, 'time', this.withWeekday ? null : (config.shiftTimes[index] ?? null));

        // Own shifts carry a dot in the person's color
        const dot = slot(element, 'dot');
        if (dot && me && mine) {
            dot.hidden = false;
            dot.style.setProperty('--_tag-color', `var(--tag-${me.color})`);
        }

        const action = slot(element, 'action');
        if (action && mine) {
            action.textContent = '···';
            action.classList.add('dots');
            action.setAttribute('aria-label', 'Schicht-Optionen');
        }

        return element;
    }

    /* Day cards (Alle) */

    protected renderDay(date: string): HTMLElement {
        const element = firstElement(cloneTemplate('tpl-day'));
        const head = element.querySelector<HTMLButtonElement>(this.ui.day);
        const closed = this.store.closedReason(date);
        const holiday = closed ? null : offReason(date, this.store.ferien);

        fill(element, 'date', dayLabel(date, this.withWeekday));
        if (head) {
            head.dataset.date = date;
            head.disabled = Boolean(holiday);
        }

        // Days without opening take one line, like the compact list: date and reason
        if (closed || holiday) {
            element.classList.add(this.config.offClass);
            fill(element, 'reason', closed ? `Geschlossen · ${closed}` : (holiday ?? ''));
            fill(element, 'shifts', null);
            if (holiday) fill(element, 'dots', null);
            return element;
        }

        const shifts = slot(element, 'shifts');
        if (!shifts) return element;

        config.shifts.forEach((name, i) => {
            shifts.append(this.renderShift(date, i, name));
        });

        return element;
    }

    protected renderShift(date: string, index: number, name: string): HTMLElement {
        const data = this.store.shiftAt(date, index);
        const person = this.store.person(data?.personId);

        const element = firstElement(cloneTemplate('tpl-shift'));
        element.dataset.date = date;
        element.dataset.slot = String(index);
        element.classList.toggle(this.config.takenClass, Boolean(person));

        fill(element, 'name', name);
        fill(element, 'time', config.shiftTimes[index] ?? null);
        markShiftIcon(element, index);
        fill(
            element,
            'action',
            person ? createTag(person, false, true) : this.freeAction(date, index),
        );

        return element;
    }

    /**
     * "Eintragen" for a free shift. Right after freeing it, the old tag dissolves
     * on top while "Eintragen" fades in at the same spot (the quiet mirror of the confetti).
     */
    protected freeAction(date: string, index: number): string | Node {
        const freeing = this.freeing;
        if (!freeing || freeing.date !== date || freeing.slot !== index) return 'Eintragen';

        this.freeing = null;
        const person = this.store.person(freeing.personId);
        if (!person || Date.now() - freeing.at > 3000 || prefersReducedMotion()) return 'Eintragen';

        const label = document.createElement('span');
        label.className = 'shift__appear';
        label.textContent = 'Eintragen';

        const ghost = createTag(person, false, true);
        ghost.classList.add('shift__ghost');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.addEventListener('animationend', () => ghost.remove(), { once: true });

        const fragment = document.createDocumentFragment();
        fragment.append(label, ghost);
        return fragment;
    }
}
