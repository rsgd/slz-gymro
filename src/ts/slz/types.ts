export interface Person {
    id: string;
    name: string;
    color: number;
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
}

/** Last known schedule on this device */
export interface SavedSchedule {
    savedAt: number;
    data: ScheduleData;
}

/** ok = up to date, offline = no connection, stale = the server answered with an error */
export type Connection = 'ok' | 'offline' | 'stale';

export type Filter = 'all' | 'mine' | 'open';

export type SheetName = 'code' | 'shift' | 'change' | 'day' | 'who' | 'people' | 'edit' | 'remove';

export interface SheetContext {
    date?: string;
    slot?: number;
    personId?: string;
    /** Who had the shift when the sheet was opened, the API refuses the change if that is outdated */
    expectedId?: string | null;
    error?: string;
    /** Sheet "Wer bist du?" right after entering the access code */
    firstVisit?: boolean;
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
