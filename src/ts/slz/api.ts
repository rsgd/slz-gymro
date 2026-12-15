import { config } from '@ts/slz/config';
import { storage } from '@ts/humans/storage';
import type { ScheduleData } from '@ts/slz/types';

export class ApiError extends Error {
    public readonly status: number;

    public constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

/**
 * Api - Thin client for the Pages Functions API under /api
 *
 * Every request carries the access code stored on the device.
 * Every write returns the full schedule state.
 * Failures are thrown as ApiError with a German message; status 0 = no connection.
 */
export default class Api {
    static #instance: Api;

    protected config = {
        base: '/api/',
        readTimeout: 10000, // a dead connection counts as offline
        fallbackError: 'Das hat nicht geklappt.',
        networkError: 'Keine Verbindung. Bitte versuch es noch mal.',
    };

    protected constructor() {}

    public static getInstance(): Api {
        if (!Api.#instance) {
            Api.#instance = new Api();
        }
        return Api.#instance;
    }

    public async request(
        method: string,
        path: string,
        payload?: unknown,
        headers: Record<string, string> = {},
    ): Promise<ScheduleData> {
        const response = await this.send(path, {
            method,
            headers: {
                'x-access-code': storage.get(config.storageKeys.code) ?? '',
                ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
                ...headers,
            },
            body: payload === undefined ? undefined : JSON.stringify(payload),
        });

        let body: { error?: string } & Partial<ScheduleData> = {};
        try {
            body = await response.json();
        } catch {
            // Empty response
        }

        if (!response.ok) {
            throw new ApiError(response.status, body.error ?? this.config.fallbackError);
        }

        // Not our API, e.g. the login page of a public wifi
        if (!body.people) throw new ApiError(0, this.config.networkError);

        return body as ScheduleData;
    }

    /** The browser's own network errors are technical and in English */
    protected async send(path: string, init: RequestInit): Promise<Response> {
        try {
            // Only reads: an aborted write may have been saved already
            const signal =
                init.method === 'GET' ? AbortSignal.timeout?.(this.config.readTimeout) : undefined;
            return await fetch(this.config.base + path, { ...init, signal });
        } catch {
            throw new ApiError(0, this.config.networkError);
        }
    }
}
