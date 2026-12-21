export interface Person {
    id: string;
    name: string;
    color: number;
    /** Group key, see config.groups */
    grp: string;
    admin: boolean;
}

export interface Group {
    key: string;
    name: string;
    title: string;
    short: string;
    /** 1 = Monday … 5 = Friday, null = Springer */
    weekday: number | null;
}

/** One entry of the change log (admins only) */
export interface LogEntry {
    at: string;
    grp: string;
    actorId: string | null;
    actorName: string;
    text: string;
}

export interface Shift {
    date: string;
    slot: number;
    personId: string | null;
    freed: number;
}

export interface Closure {
    date: string;
    reason: string;
}

/** School holidays, loaded by the API from openholidaysapi.org */
export interface Ferien {
    from: string;
    to: string;
    name: string;
}

export interface ScheduleData {
    people: Person[];
    shifts: Shift[];
    closures: Closure[];
    ferien?: Ferien[];
    /** Set on the test environment */
    stage?: string | null;
    /** Logged in with the admin password */
    admin?: boolean;
}

/** Last known schedule on this device */
export interface SavedSchedule {
    savedAt: number;
    data: ScheduleData;
}

/** ok = up to date, offline = no connection, stale = the server answered with an error */
export type Connection = 'ok' | 'offline' | 'stale';

export type Filter = 'all' | 'mine' | 'open';

export type SheetName =
    | 'code'
    | 'group'
    | 'who'
    | 'admin-who'
    | 'menu'
    | 'profile'
    | 'shift'
    | 'change'
    | 'day'
    | 'people'
    | 'add'
    | 'edit'
    | 'remove'
    | 'log'
    | 'privacy';

export interface SheetContext {
    date?: string;
    slot?: number;
    personId?: string;
    /** Who had the shift when the sheet was opened, the API refuses the change if that is outdated */
    expectedId?: string | null;
    error?: string;
    /** Group of the sheets "Wer bist du?", "Personen verwalten" and the change log ('' = all) */
    group?: string;
}

export interface SheetRequest {
    name: SheetName;
    context?: SheetContext;
}

/** Payload of `shift.assigned` */
export interface ShiftAssigned {
    date: string;
    slot: number;
    color: number;
}

/** Payload of `shift.freeing`, published right before a shift is freed */
export interface ShiftFreeing {
    date: string;
    slot: number;
    personId: string;
}
