import Store from '@ts/slz/store';
import { ApiError } from '@ts/slz/api';
import { config } from '@ts/slz/config';
import { dayLabel } from '@ts/slz/calendar';
import { createTag } from '@ts/slz/tag';
import { markShiftIcon } from '@ts/slz/shift-icon';
import { addToCalendar } from '@ts/slz/calendar-entry';
import {
    cError,
    cInfo,
    cloneTemplate,
    fill,
    firstElement,
    prefersReducedMotion,
    publish,
    slot,
    subscribe,
} from '@ts/humans/helper';
import type { Person, SheetContext, SheetName, SheetRequest } from '@ts/slz/types';

/**
 * Sheet - Bottom sheet built on the native <dialog> element
 *
 * Every sheet is a <template id="tpl-sheet-*"> in index.html.
 * Buttons trigger actions via `[data-action]`, forms via `[data-form]`.
 * The access code sheet is locked: it can't be dismissed.
 *
 * Events:
 * - listens to `sheet.requested` with `{ name, context }`
 * - listens to `store.unauthorized` to ask for the access code
 *
 * DOM Hooks:
 * - `.js-sheet` - the dialog
 */
export default class Sheet {
    static #instance: Sheet;

    protected ui = {
        dialog: '.js-sheet',
    };

    protected config = {
        closingClass: 'is-closing',
    };

    protected store = Store.getInstance();
    protected dialog: HTMLDialogElement | null = null;

    protected current: SheetName | null = null;
    protected context: SheetContext = {};
    protected locked = false;
    protected color = 1;

    protected constructor() {
        this.init();
    }

    public static getInstance(): Sheet {
        if (!Sheet.#instance) {
            Sheet.#instance = new Sheet();
        }
        return Sheet.#instance;
    }

    protected init(): void {
        this.dialog = document.querySelector(this.ui.dialog);
        this.registerDOMEvents();
        this.registerPubSubEvents();
    }

    protected registerDOMEvents(): void {
        const dialog = this.dialog;
        if (!dialog) return;

        // Escape key
        dialog.addEventListener('cancel', (event) => {
            event.preventDefault();
            this.close();
        });

        dialog.addEventListener('click', (event) => {
            // A click on the dialog itself is a click on the backdrop
            if (event.target === dialog) {
                this.close();
                return;
            }

            const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
                '[data-action]',
            );
            if (button) this.runBusy(button, () => this.handleAction(button));
        });

        dialog.addEventListener('submit', (event) => {
            event.preventDefault();
            const form = event.target as HTMLFormElement;
            const submit = form.querySelector<HTMLButtonElement>('[type="submit"]');
            this.runBusy(submit, () => this.handleSubmit(form));
        });

        // iOS keeps fixed elements on the layout viewport when the keyboard opens,
        // so the sheet would float above a gap. Follow the visual viewport instead.
        const viewport = window.visualViewport;
        if (viewport) {
            const follow = (): void => this.followViewport(viewport);
            viewport.addEventListener('resize', follow);
            viewport.addEventListener('scroll', follow);
        }
    }

    protected followViewport(viewport: VisualViewport): void {
        const dialog = this.dialog;
        if (!dialog) return;

        // Layout viewport height: fixed elements are positioned against it
        const layout = document.documentElement.clientHeight;
        const keyboard = Math.max(0, layout - viewport.height - viewport.offsetTop);
        if (keyboard < 1) {
            dialog.style.removeProperty('--sheet-keyboard');
            dialog.style.removeProperty('--sheet-viewport');
            return;
        }
        dialog.style.setProperty('--sheet-keyboard', `${keyboard}px`);
        dialog.style.setProperty('--sheet-viewport', `${viewport.height}px`);
    }

    protected registerPubSubEvents(): void {
        subscribe<SheetRequest>('sheet.requested', (_, request) => {
            this.open(request.name, request.context);
        });

        subscribe<{ error?: string } | undefined>('store.unauthorized', (_, payload) => {
            this.open('code', { error: payload?.error });
        });
    }

    /* Open / close */

    public open(name: SheetName, context: SheetContext = {}): void {
        const dialog = this.dialog;
        if (!dialog) return;

        this.current = name;
        this.context = { ...this.context, ...context };
        this.locked = name === 'code';
        if (name === 'shift') this.context.expectedId = this.personIdAt();

        dialog.classList.remove(this.config.closingClass);
        dialog.replaceChildren(this.build(name));
        if (!dialog.open) dialog.showModal();

        // Focus the dialog itself: no keyboard popping up for inputs, no focus ring on the first chip
        dialog.focus();
        cInfo('Sheet opened:', name);
    }

    public close(force = false): void {
        const dialog = this.dialog;
        if (!dialog?.open || (this.locked && !force)) return;

        this.locked = false;
        this.current = null;

        if (prefersReducedMotion()) {
            dialog.close();
            return;
        }

        dialog.classList.add(this.config.closingClass);
        dialog.addEventListener(
            'animationend',
            () => {
                // A sheet may have been opened again in the meantime
                if (!dialog.classList.contains(this.config.closingClass)) return;
                dialog.classList.remove(this.config.closingClass);
                dialog.close();
            },
            { once: true },
        );
    }

    /**
     * Disables a button while an async action runs
     */
    protected async runBusy(
        button: HTMLButtonElement | null,
        action: () => Promise<void> | void,
    ): Promise<void> {
        if (button) button.disabled = true;
        try {
            await action();
        } finally {
            if (button) button.disabled = false;
        }
    }

    /* Building */

    protected build(name: SheetName): DocumentFragment {
        switch (name) {
            case 'code':
                return this.buildCode();
            case 'shift':
                return this.buildShift();
            case 'change':
                return this.buildChange();
            case 'day':
                return this.buildDay();
            case 'who':
                return this.buildWho();
            case 'people':
                return this.buildPeople();
            case 'edit':
                return this.buildEdit();
            case 'remove':
                return this.buildRemove();
        }
    }

    /** Same syntax as a compact row: date, shift, time */
    protected shiftTitle(): DocumentFragment {
        const { date = '', slot: index = 0 } = this.context;
        const fragment = cloneTemplate('tpl-shift-title');
        fill(fragment, 'date', dayLabel(date));
        fill(fragment, 'name', config.shifts[index] ?? '');
        fill(fragment, 'time', config.shiftTimes[index] ?? null);
        markShiftIcon(fragment, index);
        return fragment;
    }

    protected chips(action: string, skipId?: string): DocumentFragment {
        const fragment = document.createDocumentFragment();
        for (const person of this.store.people) {
            if (person.id === skipId) continue;
            const chip = createTag(person, true);
            chip.dataset.action = action;
            chip.dataset.personId = person.id;
            fragment.append(chip);
        }
        return fragment;
    }

    /** Colors used by other people; each color belongs to one person only */
    protected takenColors(exceptId?: string): Set<number> {
        return new Set(this.store.people.filter((p) => p.id !== exceptId).map((p) => p.color));
    }

    protected firstFreeColor(): number {
        const taken = this.takenColors();
        for (let color = 1; color <= config.tagColors; color++) {
            if (!taken.has(color)) return color;
        }
        return 1;
    }

    protected swatches(exceptId?: string): DocumentFragment {
        const fragment = document.createDocumentFragment();
        const taken = this.takenColors(exceptId);

        for (let color = 1; color <= config.tagColors; color++) {
            const swatch = firstElement<HTMLButtonElement>(cloneTemplate('tpl-swatch'));
            const used = taken.has(color);
            swatch.dataset.color = String(color);
            swatch.style.setProperty('--_tag-color', `var(--tag-${color})`);
            swatch.setAttribute('aria-label', used ? `Farbe ${color}, vergeben` : `Farbe ${color}`);
            swatch.setAttribute('aria-pressed', String(color === this.color));
            swatch.disabled = used;
            fragment.append(swatch);
        }
        return fragment;
    }

    protected badge(person: Person | undefined): Node | null {
        return person ? createTag(person, false, true) : null;
    }

    protected buildCode(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-code');
        fill(fragment, 'error', this.context.error ?? null);
        this.context.error = undefined;
        return fragment;
    }

    protected buildShift(): DocumentFragment {
        const { date = '', slot: index = 0 } = this.context;
        const person = this.store.person(this.store.shiftAt(date, index)?.personId);

        if (person) {
            const fragment = cloneTemplate('tpl-sheet-shift-taken');
            fill(fragment, 'title', this.shiftTitle());
            fill(fragment, 'badge', this.badge(person));
            // Only your own shifts go into your calendar
            if (person.id !== this.store.me?.id) fill(fragment, 'calendar', null);
            return fragment;
        }

        const me = this.store.me;
        const fragment = cloneTemplate('tpl-sheet-shift-open');
        fill(fragment, 'title', this.shiftTitle());

        const mine = slot(fragment, 'mine');
        if (mine && me) {
            mine.dataset.personId = me.id;
            mine.style.setProperty('--_highlight', `var(--tag-${me.color})`);
            // The other people only appear on demand, see showOthers()
            fill(fragment, 'label', null);
            fill(fragment, 'chips', null);
            const others = slot(fragment, 'others');
            if (others) others.hidden = this.store.people.length < 2;
        } else {
            if (mine) mine.hidden = true;
            this.showOthers(fragment, 'Wer übernimmt?');
        }

        return fragment;
    }

    /** Replaces the button "Jemand anderen eintragen" with the people to choose from */
    protected showOthers(root: ParentNode, label: string): void {
        fill(root, 'others', null);
        fill(root, 'label', label);
        fill(root, 'chips', this.chips('assign', this.store.me?.id));
    }

    protected buildChange(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-change');
        fill(fragment, 'title', this.shiftTitle());
        fill(fragment, 'chips', this.chips('assign'));
        return fragment;
    }

    protected buildDay(): DocumentFragment {
        const date = this.context.date ?? '';
        const closed = Boolean(this.store.closedReason(date));
        const fragment = cloneTemplate(closed ? 'tpl-sheet-day-closed' : 'tpl-sheet-day-open');
        fill(
            fragment,
            'title',
            `${dayLabel(date)} · ${closed ? 'Geschlossen' : 'Termin schließen'}`,
        );
        return fragment;
    }

    protected buildWho(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-who');
        const hasPeople = this.store.people.length > 0;
        fill(fragment, 'chips', hasPeople ? this.chips('choose-me') : null);
        fill(fragment, 'empty', hasPeople ? null : 'Noch keine Personen angelegt.');

        if (this.context.firstVisit) {
            // Managing people stays available via the header, only an empty list needs it right away
            if (hasPeople) fill(fragment, 'people', null);
            fill(fragment, 'close', 'Überspringen');
        }
        this.context.firstVisit = undefined;
        return fragment;
    }

    protected buildPeople(): DocumentFragment {
        this.color = this.firstFreeColor();
        const fragment = cloneTemplate('tpl-sheet-people');
        const list = document.createDocumentFragment();

        for (const person of this.store.people) {
            const row = cloneTemplate('tpl-person-row');
            const edit = slot<HTMLButtonElement>(row, 'edit');
            fill(row, 'tag', createTag(person));
            if (edit) {
                edit.dataset.personId = person.id;
                edit.setAttribute('aria-label', `${person.name} bearbeiten`);
            }
            list.append(row);
        }

        fill(fragment, 'list', list);
        fill(fragment, 'swatches', this.swatches());
        return fragment;
    }

    protected buildEdit(): DocumentFragment {
        const person = this.store.person(this.context.personId);
        if (!person) return this.buildPeople();

        this.color = person.color;
        const fragment = cloneTemplate('tpl-sheet-edit');
        fill(fragment, 'badge', this.badge(person));
        fill(fragment, 'swatches', this.swatches(person.id));

        const input = fragment.querySelector<HTMLInputElement>('input[name="name"]');
        if (input) input.value = person.name;

        return fragment;
    }

    protected buildRemove(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-remove');
        fill(fragment, 'badge', this.badge(this.store.person(this.context.personId)));
        return fragment;
    }

    /* Actions */

    protected async handleAction(button: HTMLButtonElement): Promise<void> {
        const { date, slot: index, expectedId } = this.context;
        const personId = button.dataset.personId;

        switch (button.dataset.action) {
            case 'close':
                this.close();
                break;
            case 'calendar':
                this.close();
                if (date !== undefined && index !== undefined) addToCalendar(date, index);
                break;
            case 'assign': {
                this.close();
                const ok = await this.store.run('PUT', `shifts/${date}/${index}`, {
                    personId,
                    expectedId,
                });
                const person = this.store.person(personId);
                if (ok && person && date !== undefined && index !== undefined) {
                    publish('shift.assigned', { date, slot: index, color: person.color });
                }
                break;
            }
            case 'others':
                if (!this.dialog) break;
                this.showOthers(this.dialog, 'Jemand anderen eintragen');
                this.dialog.focus(); // the focused button is gone
                break;
            case 'change':
                this.open('change');
                break;
            case 'free': {
                this.close();
                if (expectedId) {
                    publish('shift.freeing', { date, slot: index, personId: expectedId });
                }
                await this.store.run('PUT', `shifts/${date}/${index}`, {
                    personId: null,
                    expectedId,
                });
                break;
            }
            case 'reopen':
                this.close();
                await this.store.run('DELETE', `closures/${date}`);
                break;
            case 'choose-me':
                this.close();
                this.store.setMe(personId ?? null);
                break;
            case 'people':
                this.open('people');
                break;
            case 'edit-person':
                this.open('edit', personId ? { personId } : {});
                break;
            case 'remove':
                this.open('remove');
                break;
            case 'pick-color':
                this.pickColor(button);
                break;
        }
    }

    protected personIdAt(): string | null {
        const { date, slot: index } = this.context;
        if (date === undefined || index === undefined) return null;
        return this.store.shiftAt(date, index)?.personId ?? null;
    }

    protected pickColor(button: HTMLButtonElement): void {
        this.color = Number(button.dataset.color);
        const swatches = button.parentElement?.children ?? [];
        for (const swatch of swatches) {
            swatch.setAttribute('aria-pressed', String(swatch === button));
        }
    }

    protected async handleSubmit(form: HTMLFormElement): Promise<void> {
        const data = new FormData(form);
        const value = (key: string): string => String(data.get(key) ?? '').trim();

        switch (form.dataset.form) {
            case 'code':
                await this.submitCode(value('code'));
                break;
            case 'close-day':
                this.close();
                await this.store.run('PUT', `closures/${this.context.date}`, {
                    reason: value('reason'),
                });
                break;
            case 'add-person':
                await this.submitAddPerson(value('name'));
                break;
            case 'save-person':
                await this.submitSavePerson(value('name'));
                break;
            case 'remove-person':
                await this.submitRemove(value('password'));
                break;
        }
    }

    protected async submitCode(code: string): Promise<void> {
        if (!code) return;

        try {
            await this.store.login(code);
            this.close(true);
            if (!this.store.me) {
                publish('sheet.requested', { name: 'who', context: { firstVisit: true } });
            }
        } catch (error) {
            const message =
                error instanceof ApiError && error.status === 401
                    ? 'Der Code stimmt nicht.'
                    : error instanceof Error
                      ? error.message
                      : 'Das hat nicht geklappt.';
            this.open('code', { error: message });
        }
    }

    protected async submitAddPerson(name: string): Promise<void> {
        if (!name) {
            this.dialog?.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
            return;
        }

        if (await this.submitInline('POST', 'people', { name, color: this.color })) {
            if (!this.store.me) {
                const person = this.store.people.find((p) => p.name === name);
                if (person) this.store.setMe(person.id);
            }
            this.open('people');
        }
    }

    protected async submitSavePerson(name: string): Promise<void> {
        const ok = await this.submitInline('PATCH', `people/${this.context.personId}`, {
            name,
            color: this.color,
        });
        if (ok) this.open('people');
    }

    protected async submitRemove(password: string): Promise<void> {
        const ok = await this.submitInline('DELETE', `people/${this.context.personId}`, undefined, {
            'x-admin-password': password,
        });
        if (ok) this.open('people');
    }

    /** Runs an API call and shows errors in the open sheet, the input stays as it is */
    protected async submitInline(
        method: string,
        path: string,
        payload?: unknown,
        headers?: Record<string, string>,
    ): Promise<boolean> {
        const dialog = this.dialog;
        if (!dialog) return false;

        fill(dialog, 'error', null);
        try {
            return await this.store.submit(method, path, payload, headers);
        } catch (error) {
            cError(error);
            fill(
                dialog,
                'error',
                error instanceof Error ? error.message : 'Das hat nicht geklappt.',
            );
            return false;
        }
    }
}
