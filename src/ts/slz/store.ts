import Api, { ApiError } from '@ts/slz/api';
import { config } from '@ts/slz/config';
import { storage } from '@ts/humans/storage';
import { cError, publish } from '@ts/humans/helper';
import type {
    Connection,
    Ferien,
    Filter,
    Person,
    SavedSchedule,
    ScheduleData,
    Shift,
} from '@ts/slz/types';

/**
 * Store - Single source of truth for the schedule state
 *
 * Holds server data, the device person ("me") and the active filter.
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
        return this.activeFilter;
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
        this.data = { people: [], shifts: [], closures: [] };
        this.loaded = false;
        this.syncedAt = null;
        this.state = 'ok';
        publish('store.updated');
        publish('store.unauthorized', { error: 'Der Code stimmt nicht mehr.' });
        return true;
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
        if (this.meId && !this.person(this.meId)) {
            this.meId = null;
            storage.set(config.storageKeys.me, null);
        }
        publish('store.updated');
    }
}
