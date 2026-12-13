import Store from '@ts/slz/store';
import { config, MONTHS } from '@ts/slz/config';
import { dayLabel, offReason, upcomingDates } from '@ts/slz/calendar';
import { createTag } from '@ts/slz/tag';
import { cloneTemplate, fill, firstElement, publish, slot, subscribe } from '@ts/humans/helper';

/**
 * Schedule - Renders the list of months, days and shifts
 *
 * DOM Hooks:
 * - `.js-schedule` - list container
 * - `.js-month` / `.js-day` / `.js-shift` - rendered triggers (event delegation)
 */
export default class Schedule {
    static #instance: Schedule;

    protected ui = {
        container: '.js-schedule',
        month: '.js-month',
        day: '.js-day',
        shift: '.js-shift',
    };

    protected config = {
        offClass: 'is-off',
        takenClass: 'is-taken',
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

            const month = target.closest<HTMLElement>(this.ui.month);
            if (month?.dataset.month) {
                this.store.toggleMonth(month.dataset.month);
                return;
            }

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
            if (!document.hidden && this.store.isLoaded) this.store.load();
        });
    }

    protected registerPubSubEvents(): void {
        subscribe('store.updated', () => this.render());
    }

    /* Rendering */

    protected personAt(date: string, slotIndex: number): string | null {
        return this.store.shiftAt(date, slotIndex)?.personId ?? null;
    }

    protected isOff(date: string): boolean {
        return Boolean(this.store.closedReason(date) || offReason(date));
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

        const dates = upcomingDates();
        const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
        const fragment = document.createDocumentFragment();

        for (const month of months) {
            const all = dates.filter((d) => d.startsWith(month));
            const visible = all.filter((d) => this.isVisible(d));
            if (visible.length) fragment.append(this.renderMonth(month, all, visible));
        }

        if (!fragment.childNodes.length) fragment.append(cloneTemplate('tpl-empty'));
        this.container.replaceChildren(fragment);
    }

    protected renderMonth(month: string, all: string[], visible: string[]): DocumentFragment {
        const fragment = cloneTemplate('tpl-month');
        const button = fragment.querySelector<HTMLElement>(this.ui.month);
        const folded = this.store.isFolded(month);
        const [year, monthIndex] = month.split('-');
        const open = all
            .filter((d) => !this.isOff(d))
            .reduce(
                (sum, d) => sum + config.shifts.filter((_, i) => !this.personAt(d, i)).length,
                0,
            );

        if (button) {
            button.dataset.month = month;
            button.setAttribute('aria-expanded', String(!folded));
        }
        fill(fragment, 'label', `${MONTHS[Number(monthIndex) - 1]} ${year}`);
        fill(fragment, 'info', open ? `${open} offen` : 'alles besetzt');

        const days = slot(fragment, 'days');
        if (days) {
            days.hidden = folded;
            if (!folded) days.append(...visible.map((d) => this.renderDay(d)));
        }

        return fragment;
    }

    protected renderDay(date: string): HTMLElement {
        const element = firstElement(cloneTemplate('tpl-day'));
        const head = element.querySelector<HTMLButtonElement>(this.ui.day);
        const closed = this.store.closedReason(date);
        const holiday = closed ? null : offReason(date);

        fill(element, 'date', dayLabel(date));
        if (head) {
            head.dataset.date = date;
            head.classList.toggle(this.config.offClass, Boolean(closed || holiday));
            head.disabled = Boolean(holiday);
        }
        if (holiday) fill(element, 'dots', null);

        const shifts = slot(element, 'shifts');
        if (!shifts) return element;

        if (closed || holiday) {
            const off = cloneTemplate('tpl-shift-off');
            fill(off, 'text', closed ? `Geschlossen · ${closed}` : (holiday ?? ''));
            shifts.append(off);
            return element;
        }

        config.shifts.forEach((name, i) => {
            const shift = this.renderShift(date, i, name);
            if (shift) shifts.append(shift);
        });

        return element;
    }

    protected renderShift(date: string, index: number, name: string): HTMLElement | null {
        const { filter, me } = this.store;
        const data = this.store.shiftAt(date, index);
        const person = this.store.person(data?.personId);

        if (filter === 'mine' && (!person || person.id !== me?.id)) return null;
        if (filter === 'open' && person) return null;

        const element = firstElement(cloneTemplate('tpl-shift'));
        element.dataset.date = date;
        element.dataset.slot = String(index);
        element.classList.toggle(this.config.takenClass, Boolean(person));

        fill(element, 'name', name);
        fill(element, 'time', config.shiftTimes[index] ?? null);
        fill(element, 'note', !person && data?.freed ? 'wieder frei' : null);
        if (person) {
            const tag = createTag(person);
            tag.classList.add('tag--compact');
            fill(element, 'action', tag);
        } else {
            fill(element, 'action', 'Eintragen');
        }

        return element;
    }
}
