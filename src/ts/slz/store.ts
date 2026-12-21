import Api, { ApiError } from '@ts/slz/api';
import { config, groupByKey, groupOfDate } from '@ts/slz/config';
import { storage } from '@ts/humans/storage';
import { cError, publish } from '@ts/humans/helper';
import type {
    Connection,
    Ferien,
    Filter,
    Group,
    LogEntry,
    Person,
    SavedSchedule,
    ScheduleData,
    Shift,
} from '@ts/slz/types';

/**
 * Store - Single source of truth for the schedule state
 *
 * Holds server data, the device person ("me"), the shown group and the active filter.
 * A chosen person sees the days of their group (Springer: all days).
 * Without a person the plan is read only: one group, or all days.
 * The last known schedule stays on the device, so the app also opens without a connection.
 *
 * Events:
 * - `store.updated` - after any state change
 * - `store.unauthorized` - access code missing or rejected
 * - `toast.show` - with an error message
 */
export default class Store {
    static #instance: Store;

    protected api = Api.getInstance();

    protected data: ScheduleData = { people: [], shifts: [], closures: [] };
    protected loaded = false;
    protected writes = 0;
    protected syncedAt: number | null = null;
    protected state: Connection = 'ok';
    protected meId: string | null = storage.get(config.storageKeys.me);
    /** Shown group without a person: group key, 'alle' or null (not asked yet) */
    protected viewGroup: string | null = storage.get(config.storageKeys.group);
    protected activeFilter: Filter = 'all';

    protected constructor() {}

    public static getInstance(): Store {
        if (!Store.#instance) {
            Store.#instance = new Store();
        }
        return Store.#instance;
    }

    /* Getters */

    public get isLoaded(): boolean {
        return this.loaded;
    }

    public get connection(): Connection {
        return this.state;
    }

    /** When the schedule on screen came from the server */
    public get savedAt(): number | null {
        return this.syncedAt;
    }

    public get people(): Person[] {
        return this.data.people;
    }

    public get me(): Person | undefined {
        return this.person(this.meId);
    }

    public get filter(): Filter {
        // "Meine" needs a person
        return this.activeFilter === 'mine' && !this.me ? 'all' : this.activeFilter;
    }

    /** Logged in with the admin password */
    public get isAdmin(): boolean {
        return Boolean(this.data.admin);
    }

    /** Admin password and an admin person chosen: may manage people and read the log */
    public get canManage(): boolean {
        return this.isAdmin && Boolean(this.me?.admin);
    }

    /** Went through "In welcher Gruppe / Wer bist du?" (chose a person or skipped) */
    public get hasChosen(): boolean {
        return Boolean(this.me) || this.viewGroup !== null;
    }

    /** Group of the plan on screen, undefined = all days */
    public get group(): Group | undefined {
        return groupByKey(this.me?.grp ?? this.viewGroup);
    }

    /** Weekdays shown: the group's day, or all days that have a group with people (Springer, overview) */
    public get weekdays(): number[] {
        const weekday = this.group?.weekday;
        if (weekday) return [weekday];

        const days = config.groups
            .filter((g) => g.weekday && this.peopleIn(g.key).length)
            .map((g) => g.weekday as number);
        return days.length ? days : [1, 2, 3, 4, 5];
    }

    /** Groups with at least one person that can be chosen (no admins), in config order */
    public get groupsWithPeople(): Group[] {
        return config.groups.filter((g) => this.peopleIn(g.key).some((p) => !p.admin));
    }

    public peopleIn(grp: string): Person[] {
        return this.data.people.filter((p) => p.grp === grp);
    }

    /** Who can be put on a shift of this day: the day's group (Springer sign up themselves) */
    public peopleFor(date: string): Person[] {
        return this.peopleIn(groupOfDate(date)?.key ?? '');
    }

    /** Can take this shift: members of the day's group and Springer */
    public canTake(person: Person | undefined, date: string): boolean {
        return Boolean(person && (person.grp === 'springer' || person.grp === groupOfDate(date)?.key));
    }

    /** "test" on the test environment, otherwise null */
    public get stage(): string | null {
        return this.data.stage ?? null;
    }

    /** School holidays from the API plus extra days off from the config */
    public get ferien(): Ferien[] {
        return [
            ...(this.data.ferien ?? []),
            ...config.ferien.map(([from, to]) => ({ from, to, name: 'Ferien' })),
        ];
    }

    public person(id: string | null | undefined): Person | undefined {
        return id ? this.data.people.find((p) => p.id === id) : undefined;
    }

    public shiftAt(date: string, slot: number): Shift | undefined {
        return this.data.shifts.find((s) => s.date === date && s.slot === slot);
    }

    public closedReason(date: string): string | undefined {
        return this.data.closures.find((c) => c.date === date)?.reason;
    }

    /* Local state */

    public setMe(id: string | null): void {
        this.meId = id;
        storage.set(config.storageKeys.me, id);
        publish('store.updated');
    }

    /** Read only: shows one group, or all days ('alle') */
    public setViewGroup(key: string | null): void {
        this.viewGroup = key ?? 'alle';
        storage.set(config.storageKeys.group, this.viewGroup);
        publish('store.updated');
    }

    /** Removes code, person and schedule from this device, then asks for the code */
    public logout(): void {
        for (const key of ['code', 'me', 'group', 'schedule'] as const) {
            storage.set(config.storageKeys[key], null);
        }
        this.meId = null;
        this.viewGroup = null;
        this.activeFilter = 'all';
        this.reset();
        publish('store.unauthorized');
    }

    /** Change log, admins only */
    public async log(grp = ''): Promise<LogEntry[]> {
        const query = grp ? `?grp=${encodeURIComponent(grp)}` : '';
        const { log } = await this.api.json<{ log: LogEntry[] }>('GET', `log${query}`);
        return log;
    }

    public setFilter(filter: Filter): void {
        this.activeFilter = filter;
        publish('store.updated');
    }

    /* Server state */

    public get hasCode(): boolean {
        return Boolean(storage.get(config.storageKeys.code));
    }

    /**
     * Tries an access code; keeps it only if the server accepts it
     */
    public async login(code: string): Promise<void> {
        storage.set(config.storageKeys.code, code);
        try {
            this.receive(await this.api.request('GET', 'state'));
        } catch (error) {
            storage.set(config.storageKeys.code, null);
            throw error;
        }
    }

    public async load(): Promise<boolean> {
        if (!this.hasCode) {
            publish('store.unauthorized');
            return false;
        }

        if (!this.loaded) this.restore();

        const { writes } = this;
        try {
            const data = await this.api.request('GET', 'state');
            // A change was saved in the meantime, its answer is newer than this one
            if (writes === this.writes) this.receive(data);
            return true;
        } catch (error) {
            if (this.isRejected(error)) return false;

            cError(error);
            const offline = this.isOffline(error);
            // With a saved schedule on screen the status line says it all
            if (!offline || !this.loaded) this.toast(error);
            this.setConnection(offline ? 'offline' : 'stale');
            return false;
        }
    }

    /**
     * Runs an API call and applies the returned state
     * Handles 401 (code), shows other errors as toast.
     */
    public async run(method: string, path: string, payload?: unknown): Promise<boolean> {
        try {
            return await this.submit(method, path, payload);
        } catch (error) {
            cError(error);
            this.toast(error);
            return false;
        }
    }

    /**
     * Like run(), but throws errors other than 401,
     * so an open sheet can show them inline (a toast would sit behind it)
     */
    public async submit(
        method: string,
        path: string,
        payload?: unknown,
        headers?: Record<string, string>,
    ): Promise<boolean> {
        try {
            const data = await this.api.request(method, path, payload, headers);
            this.writes++;
            this.receive(data);
            return true;
        } catch (error) {
            if (this.isRejected(error)) return false;
            if (this.isOffline(error)) this.setConnection('offline');
            // Someone else was faster: show the current schedule
            if (error instanceof ApiError && [404, 409].includes(error.status)) this.load();
            throw error;
        }
    }

    /* Helpers */

    protected toast(error: unknown): void {
        publish('toast.show', {
            message: error instanceof Error ? error.message : 'Das hat nicht geklappt.',
        });
    }

    protected isOffline(error: unknown): boolean {
        return error instanceof ApiError && error.status === 0;
    }

    /** Access code no longer valid: ask again and remove the names from this device */
    protected isRejected(error: unknown): boolean {
        if (!(error instanceof ApiError) || error.status !== 401) return false;

        storage.set(config.storageKeys.code, null);
        storage.set(config.storageKeys.schedule, null);
        this.reset();
        publish('store.unauthorized', { error: 'Der Code stimmt nicht mehr.' });
        return true;
    }

    protected reset(): void {
        this.data = { people: [], shifts: [], closures: [] };
        this.loaded = false;
        this.syncedAt = null;
        this.state = 'ok';
        publish('store.updated');
    }

    protected setConnection(state: Connection): void {
        this.state = state;
        publish('store.updated');
    }

    /** Shows the last known schedule until the server answers */
    protected restore(): void {
        const json = storage.get(config.storageKeys.schedule);
        if (!json) return;

        try {
            const { savedAt, data } = JSON.parse(json) as SavedSchedule;
            this.syncedAt = savedAt;
            this.apply(data);
        } catch (error) {
            cError(error);
            storage.set(config.storageKeys.schedule, null);
        }
    }

    /** Fresh schedule from the server */
    protected receive(data: ScheduleData): void {
        this.syncedAt = Date.now();
        this.state = 'ok';
        const saved: SavedSchedule = { savedAt: this.syncedAt, data };
        storage.set(config.storageKeys.schedule, JSON.stringify(saved));
        this.apply(data);
    }

    protected apply(data: ScheduleData): void {
        // People always in alphabetical order (German rules: Ä next to A, case ignored)
        data.people.sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
        this.data = data;
        this.loaded = true;
        // Person removed, or an admin person without the admin password
        const me = this.person(this.meId);
        if (this.meId && (!me || (me.admin && !data.admin))) {
            this.meId = null;
            storage.set(config.storageKeys.me, null);
        }
        publish('store.updated');
    }
}
