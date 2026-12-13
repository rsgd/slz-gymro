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
}

export type Filter = 'all' | 'mine' | 'open';

export type SheetName = 'code' | 'shift' | 'change' | 'day' | 'who' | 'people' | 'edit' | 'remove';

export interface SheetContext {
    date?: string;
    slot?: number;
    personId?: string;
    error?: string;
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
