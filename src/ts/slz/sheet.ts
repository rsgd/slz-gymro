import Store from '@ts/slz/store';
import { ApiError } from '@ts/slz/api';
import { config, groupByKey, WEEKDAYS } from '@ts/slz/config';
import { dayLabel, toIso } from '@ts/slz/calendar';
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
import type { LogEntry, Person, SheetContext, SheetName, SheetRequest } from '@ts/slz/types';

/** State of the form "Person hinzufügen / bearbeiten" while it is open */
interface PersonForm {
    grp: string;
    admin: boolean;
}

/**
 * Sheet - Bottom sheet built on the native <dialog> element
 *
 * Every sheet is a <template id="tpl-sheet-*"> in index.html.
 * Buttons trigger actions via `[data-action]`, forms via `[data-form]`.
 * The access code sheet is locked: it can't be dismissed.
 *
 * Sign in: access code → "In welcher Gruppe bist du?" → "Wer bist du?" (or skip: read only).
 * The admin password instead of the code leads to "Als Admin anmelden".
 * Without a person, tapping a shift or day starts the sign in.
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
    protected form: PersonForm = { grp: 'freitag', admin: false };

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

    /** First step of the sign in */
    public get signIn(): SheetName {
        return this.store.isAdmin ? 'admin-who' : 'group';
    }

    public open(name: SheetName, context: SheetContext = {}): void {
        const dialog = this.dialog;
        if (!dialog) return;

        // Read only: changing something starts the sign in
        if ((name === 'shift' || name === 'day') && !this.store.me) name = this.signIn;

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
            case 'group':
                return this.buildGroup();
            case 'who':
                return this.buildWho();
            case 'admin-who':
                return this.buildAdminWho();
            case 'menu':
                return this.buildMenu();
            case 'profile':
                return this.buildProfile();
            case 'shift':
                return this.buildShift();
            case 'change':
                return this.buildChange();
            case 'day':
                return this.buildDay();
            case 'people':
                return this.buildPeople();
            case 'add':
            case 'edit':
                return this.buildPerson(name);
            case 'remove':
                return this.buildRemove();
            case 'log':
                return this.buildLog();
            case 'privacy':
                return cloneTemplate('tpl-sheet-privacy');
        }
    }

    /** Same syntax as a compact row: date, shift, time */
    protected shiftTitle(): DocumentFragment {
        const { date = '', slot: index = 0 } = this.context;
        const withWeekday = this.store.weekdays.length > 1;
        const fragment = cloneTemplate('tpl-shift-title');
        fill(fragment, 'date', dayLabel(date, withWeekday));
        slot(fragment, 'date')?.classList.toggle('sheet__date--weekday', withWeekday);
        fill(fragment, 'name', config.shifts[index] ?? '');
        fill(fragment, 'time', config.shiftTimes[index] ?? null);
        markShiftIcon(fragment, index);
        return fragment;
    }

    protected chips(action: string, people: Person[]): DocumentFragment {
        const fragment = document.createDocumentFragment();
        for (const person of people) {
            const chip = createTag(person, true);
            chip.dataset.action = action;
            chip.dataset.personId = person.id;
            fragment.append(chip);
        }
        return fragment;
    }

    /** Plain grey buttons, e.g. the groups */
    protected button(label: string, action: string, data: Record<string, string>): HTMLElement {
        const button = firstElement<HTMLButtonElement>(cloneTemplate('tpl-button'));
        button.textContent = label;
        button.dataset.action = action;
        Object.assign(button.dataset, data);
        return button;
    }

    /** Segmented choice: one of several buttons is pressed */
    protected choices(
        action: string,
        options: { value: string; label: string }[],
        selected: string,
    ): DocumentFragment {
        const fragment = document.createDocumentFragment();
        for (const option of options) {
            const button = firstElement<HTMLButtonElement>(cloneTemplate('tpl-choice'));
            button.textContent = option.label;
            button.dataset.action = action;
            button.dataset.value = option.value;
            button.setAttribute('aria-pressed', String(option.value === selected));
            fragment.append(button);
        }
        return fragment;
    }

    protected groupChoices(action: string, selected: string, withAll = false) {
        const options = config.groups.map((g) => ({ value: g.key, label: g.short }));
        return this.choices(
            action,
            withAll ? [{ value: '', label: 'Alle' }, ...options] : options,
            selected,
        );
    }

    /** Colors used by other people of the group; within a group each color belongs to one person */
    protected takenColors(grp: string, exceptId?: string): Set<number> {
        return new Set(
            this.store
                .peopleIn(grp)
                .filter((p) => p.id !== exceptId)
                .map((p) => p.color),
        );
    }

    protected freeColors(grp: string, exceptId?: string): number[] {
        const taken = this.takenColors(grp, exceptId);
        return config.colorOrder.filter((color) => !taken.has(color));
    }

    /** Only the free colors of the group, sorted by hue */
    protected swatches(grp: string, exceptId?: string): DocumentFragment {
        const fragment = document.createDocumentFragment();
        const free = this.freeColors(grp, exceptId);
        if (!free.includes(this.color)) this.color = free[0] ?? 1;

        for (const color of free) {
            const swatch = firstElement<HTMLButtonElement>(cloneTemplate('tpl-swatch'));
            swatch.dataset.color = String(color);
            swatch.style.setProperty('--_tag-color', `var(--tag-${color})`);
            swatch.setAttribute('aria-label', `Farbe ${color}`);
            swatch.setAttribute('aria-pressed', String(color === this.color));
            fragment.append(swatch);
        }
        return fragment;
    }

    protected badge(person: Person | undefined): Node | null {
        return person ? createTag(person, false, true) : null;
    }

    /* Sign in */

    protected buildCode(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-code');
        fill(fragment, 'error', this.context.error ?? null);
        this.context.error = undefined;
        return fragment;
    }

    protected buildGroup(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-group');
        const groups = this.store.groupsWithPeople;
        const list = document.createDocumentFragment();
        for (const group of groups) {
            list.append(this.button(group.name, 'pick-group', { group: group.key }));
        }
        fill(fragment, 'groups', groups.length ? list : null);
        fill(fragment, 'empty', groups.length ? null : 'Noch keine Personen angelegt.');
        return fragment;
    }

    protected buildWho(): DocumentFragment {
        const group = groupByKey(this.context.group);
        const people = this.store.peopleIn(group?.key ?? '').filter((p) => !p.admin);
        const fragment = cloneTemplate('tpl-sheet-who');
        fill(fragment, 'chips', this.chips('choose-me', people));
        fill(fragment, 'label', null);
        return fragment;
    }

    /** Admin password: choose one of the admins. The very first admin chooses themselves from all. */
    protected buildAdminWho(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-who');
        const admins = this.store.people.filter((p) => p.admin);
        fill(fragment, 'title', 'Als Admin anmelden');
        fill(fragment, 'back', null);

        if (admins.length) {
            fill(fragment, 'chips', this.chips('choose-me', admins));
            fill(fragment, 'label', null);
        } else {
            fill(fragment, 'label', 'Noch kein Admin: Wähl dich aus, dann bist du Admin.');
            fill(fragment, 'chips', this.chips('make-admin', this.store.people));
        }
        return fragment;
    }

    /* Menu (··· in the header) */

    protected buildMenu(): DocumentFragment {
        const { me, canManage } = this.store;
        const fragment = cloneTemplate('tpl-sheet-menu');

        fill(fragment, 'title', me ? `Hallo ${me.name}${canManage ? ' · Admin' : ''}` : 'Nur ansehen');
        fill(fragment, 'badge', this.badge(me));
        if (!me) fill(fragment, 'profile', null);
        if (me) fill(fragment, 'login', null);
        if (!canManage) {
            for (const name of ['add', 'people', 'log']) fill(fragment, name, null);
        }
        return fragment;
    }

    protected buildProfile(): DocumentFragment {
        const me = this.store.me;
        if (!me) return this.buildMenu();

        this.color = me.color;
        const fragment = cloneTemplate('tpl-sheet-profile');
        fill(fragment, 'badge', this.badge(me));
        fill(fragment, 'swatches', this.swatches(me.grp, me.id));

        const input = fragment.querySelector<HTMLInputElement>('input[name="name"]');
        if (input) input.value = me.name;
        return fragment;
    }

    /* Shifts and days */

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
        if (mine && me && this.store.canTake(me, date)) {
            mine.dataset.personId = me.id;
            mine.style.setProperty('--_highlight', `var(--tag-${me.color})`);
            // The other people only appear on demand, see showOthers()
            fill(fragment, 'label', null);
            fill(fragment, 'chips', null);
            const others = slot(fragment, 'others');
            if (others) others.hidden = this.others().length < 1;
        } else {
            if (mine) mine.hidden = true;
            this.showOthers(fragment, 'Wer übernimmt?');
        }

        return fragment;
    }

    /** People of the day's group, without me */
    protected others(): Person[] {
        const { date = '' } = this.context;
        return this.store.peopleFor(date).filter((p) => p.id !== this.store.me?.id);
    }

    /** Replaces the button "Jemand anderen eintragen" with the people to choose from */
    protected showOthers(root: ParentNode, label: string): void {
        fill(root, 'others', null);
        fill(root, 'label', label);
        fill(root, 'chips', this.chips('assign', this.others()));
    }

    protected buildChange(): DocumentFragment {
        const { date = '' } = this.context;
        const me = this.store.me;
        // Springer can put themselves on any day
        const people = [...this.store.peopleFor(date)];
        if (me && this.store.canTake(me, date) && !people.includes(me)) people.unshift(me);

        const fragment = cloneTemplate('tpl-sheet-change');
        fill(fragment, 'title', this.shiftTitle());
        fill(fragment, 'chips', this.chips('assign', people));
        return fragment;
    }

    protected buildDay(): DocumentFragment {
        const date = this.context.date ?? '';
        const closed = Boolean(this.store.closedReason(date));
        const fragment = cloneTemplate(closed ? 'tpl-sheet-day-closed' : 'tpl-sheet-day-open');
        const label = dayLabel(date, this.store.weekdays.length > 1);
        fill(fragment, 'title', `${label} · ${closed ? 'Geschlossen' : 'Termin schließen'}`);
        return fragment;
    }

    /* People (admins) */

    protected buildPeople(): DocumentFragment {
        const grp = this.context.group || this.store.me?.grp || 'freitag';
        this.context.group = grp;

        const fragment = cloneTemplate('tpl-sheet-people');
        fill(fragment, 'groups', this.groupChoices('people-group', grp));

        const people = this.store.peopleIn(grp);
        const list = document.createDocumentFragment();
        for (const person of people) {
            const row = cloneTemplate('tpl-person-row');
            const edit = slot<HTMLButtonElement>(row, 'edit');
            fill(row, 'tag', createTag(person));
            fill(row, 'role', person.admin ? 'Admin' : null);
            if (edit) {
                edit.dataset.personId = person.id;
                edit.setAttribute('aria-label', `${person.name} bearbeiten`);
            }
            list.append(row);
        }

        fill(fragment, 'list', people.length ? list : null);
        fill(fragment, 'empty', people.length ? null : 'Noch niemand in dieser Gruppe.');
        return fragment;
    }

    protected buildPerson(name: 'add' | 'edit'): DocumentFragment {
        const person = name === 'edit' ? this.store.person(this.context.personId) : undefined;
        if (name === 'edit' && !person) return this.buildPeople();

        this.form = {
            grp: person?.grp || this.context.group || this.store.me?.grp || 'freitag',
            admin: person?.admin ?? false,
        };
        this.color = person?.color ?? 0;

        const fragment = cloneTemplate('tpl-sheet-person');
        fill(fragment, 'title', person ? 'Person bearbeiten' : 'Person hinzufügen');
        fill(fragment, 'badge', this.badge(person));
        fill(fragment, 'submit', person ? 'Speichern' : 'Hinzufügen');
        if (!person) fill(fragment, 'remove', null);

        const input = fragment.querySelector<HTMLInputElement>('input[name="name"]');
        if (input && person) input.value = person.name;

        this.renderPersonForm(fragment);
        return fragment;
    }

    /** Group, role and the colors that are free in the chosen group */
    protected renderPersonForm(root: ParentNode): void {
        const { grp, admin } = this.form;
        fill(root, 'groups', this.groupChoices('set-group', grp));
        fill(
            root,
            'roles',
            this.choices(
                'set-role',
                [
                    { value: 'member', label: 'Mitglied' },
                    { value: 'admin', label: 'Admin' },
                ],
                admin ? 'admin' : 'member',
            ),
        );
        fill(root, 'swatches', this.swatches(grp, this.context.personId));
    }

    protected buildRemove(): DocumentFragment {
        const fragment = cloneTemplate('tpl-sheet-remove');
        fill(fragment, 'badge', this.badge(this.store.person(this.context.personId)));
        return fragment;
    }

    /* Change log (admins) */

    protected buildLog(): DocumentFragment {
        const grp = this.context.group ?? '';
        const fragment = cloneTemplate('tpl-sheet-log');
        fill(fragment, 'groups', this.groupChoices('log-group', grp, true));
        fill(fragment, 'list', 'Lädt …');
        this.loadLog(grp);
        return fragment;
    }

    protected async loadLog(grp: string): Promise<void> {
        let entries: LogEntry[];
        try {
            entries = await this.store.log(grp);
        } catch (error) {
            cError(error);
            if (this.dialog && this.current === 'log') {
                fill(this.dialog, 'list', error instanceof Error ? error.message : 'Das hat nicht geklappt.');
            }
            return;
        }
        // Another group was chosen or the sheet closed in the meantime
        if (!this.dialog || this.current !== 'log' || (this.context.group ?? '') !== grp) return;

        fill(this.dialog, 'list', entries.length ? this.renderLog(entries) : 'Noch keine Änderungen.');
    }

    /** One block per day like the months in the plan, newest first */
    protected renderLog(entries: LogEntry[]): DocumentFragment {
        const fragment = document.createDocumentFragment();
        const days = new Map<string, LogEntry[]>();
        for (const entry of entries) {
            const day = toIso(this.logTime(entry));
            days.set(day, [...(days.get(day) ?? []), entry]);
        }

        for (const [day, list] of days) {
            const block = cloneTemplate('tpl-log-day');
            fill(block, 'label', this.logDay(day));
            fill(block, 'info', list.length === 1 ? '1 Änderung' : `${list.length} Änderungen`);

            const items = slot(block, 'entries');
            for (const entry of list) {
                const row = cloneTemplate('tpl-log-entry');
                const time = this.logTime(entry).toLocaleTimeString('de-DE', {
                    hour: '2-digit',
                    minute: '2-digit',
                });
                fill(row, 'text', `${time} · ${entry.text}`);
                fill(row, 'tag', this.logTag(entry));
                items?.append(row);
            }
            fragment.append(block);
        }
        return fragment;
    }

    /** The API stores UTC ("2026-12-21 17:04:00") */
    protected logTime(entry: LogEntry): Date {
        return new Date(`${entry.at.replace(' ', 'T')}Z`);
    }

    protected logDay(iso: string): string {
        const today = new Date();
        const yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);
        if (iso === toIso(today)) return 'Heute';
        if (iso === toIso(yesterday)) return 'Gestern';
        return `${WEEKDAYS[new Date(`${iso}T12:00:00`).getDay()]} ${dayLabel(iso)}`;
    }

    /** Tag in the person's color; removed people and "Admin" in grey */
    protected logTag(entry: LogEntry): HTMLElement {
        const person = this.store.person(entry.actorId);
        if (person) return createTag(person, false, true);

        const tag = createTag({ id: '', name: entry.actorName, color: 0, grp: '', admin: false }, false, true);
        tag.classList.add('tag--neutral');
        return tag;
    }

    /* Actions */

    protected async handleAction(button: HTMLButtonElement): Promise<void> {
        const { date, slot: index, expectedId } = this.context;
        const personId = button.dataset.personId;
        const value = button.dataset.value ?? '';

        switch (button.dataset.action) {
            case 'close':
                this.close();
                break;

            // Sign in
            case 'pick-group':
                this.open('who', { group: button.dataset.group });
                break;
            case 'back':
                this.open('group');
                break;
            case 'skip': {
                // Read only: the chosen group, otherwise all days
                const group = this.current === 'who' ? (this.context.group ?? null) : null;
                this.close();
                this.store.setViewGroup(group);
                break;
            }
            case 'choose-me':
                this.close();
                this.store.setMe(personId ?? null);
                break;
            case 'make-admin':
                if (await this.submitInline('PATCH', `people/${personId}`, { admin: true })) {
                    this.close();
                    this.store.setMe(personId ?? null);
                }
                break;

            // Menu
            case 'login':
                this.open(this.signIn);
                break;
            case 'profile':
            case 'privacy':
            case 'log':
                this.open(button.dataset.action, { group: '' });
                break;
            case 'add':
                this.open('add', { personId: undefined });
                break;
            case 'people':
                this.open('people', { group: '' });
                break;
            case 'logout':
                this.close(true);
                this.store.logout();
                break;

            // People (admins)
            case 'people-group':
                this.open('people', { group: value });
                break;
            case 'people-back':
                this.open('people');
                break;
            case 'edit-person':
                this.open('edit', personId ? { personId } : {});
                break;
            case 'set-group':
                this.form.grp = value;
                if (this.dialog) this.renderPersonForm(this.dialog);
                break;
            case 'set-role':
                this.form.admin = value === 'admin';
                if (this.dialog) this.renderPersonForm(this.dialog);
                break;
            case 'pick-color':
                this.pickColor(button);
                break;
            case 'remove':
                this.open('remove');
                break;
            case 'confirm-remove':
                if (await this.submitInline('DELETE', `people/${this.context.personId}`)) {
                    this.open('people');
                }
                break;
            case 'log-group':
                this.open('log', { group: value });
                break;

            // Shifts and days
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
            case 'profile':
                if (
                    await this.submitInline('PATCH', `people/${this.store.me?.id}`, {
                        name: value('name'),
                        color: this.color,
                    })
                ) {
                    this.close();
                }
                break;
            case 'person':
                await this.submitPerson(value('name'));
                break;
        }
    }

    protected async submitCode(code: string): Promise<void> {
        if (!code) return;

        try {
            await this.store.login(code);
            this.close(true);
            // Admins choose their admin person, everybody else group and name
            if (this.store.isAdmin || !this.store.me) this.open(this.signIn);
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

    protected async submitPerson(name: string): Promise<void> {
        if (!name) {
            this.dialog?.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
            return;
        }

        const payload = { name, color: this.color, grp: this.form.grp, admin: this.form.admin };
        const { personId } = this.context;
        const ok = this.current === 'edit' && personId
            ? await this.submitInline('PATCH', `people/${personId}`, payload)
            : await this.submitInline('POST', 'people', payload);

        if (ok) this.open('people', { group: this.form.grp });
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
