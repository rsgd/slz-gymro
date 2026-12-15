import Api, { ApiError } from '@ts/slz/api';
import { config } from '@ts/slz/config';
import { storage } from '@ts/humans/storage';
import { cError, publish } from '@ts/humans/helper';
import type { Ferien, Filter, Person, ScheduleData, Shift } from '@ts/slz/types';

/**
 * Store - Single source of truth for the schedule state
 *
 * Holds server data, the device person ("me") and the active filter.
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

    public get people(): Person[] {
        return this.data.people;
    }

    public get me(): Person | undefined {
        return this.person(this.meId);
    }

    public get filter(): Filter {
        return this.activeFilter;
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
            this.apply(await this.api.request('GET', 'state'));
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
        return this.run('GET', 'state');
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
            publish('toast.show', {
                message: error instanceof Error ? error.message : 'Das hat nicht geklappt.',
            });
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
            this.apply(await this.api.request(method, path, payload, headers));
            return true;
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                storage.set(config.storageKeys.code, null);
                publish('store.unauthorized', { error: 'Der Code stimmt nicht mehr.' });
                return false;
            }
            throw error;
        }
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
