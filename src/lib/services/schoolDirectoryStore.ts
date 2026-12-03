import {
  createTursoStudent,
  createTursoTeacher,
  deleteTursoStudent,
  deleteTursoTeacher,
  fetchTursoStudents,
  fetchTursoTeachers,
  updateTursoStudent,
  updateTursoTeacher,
} from './tursoCoreClient';

export type SchoolDirectoryTable =
  | 'SchoolTeachers'
  | 'SchoolStudents'
  | 'StudentsBox'
  | 'SchoolClasses'
  | 'SchoolInfo';

const PK_MAP: Record<SchoolDirectoryTable, string> = {
  SchoolTeachers: 'teacher_id',
  SchoolStudents: 'student_id',
  StudentsBox: 'AddNo',
  SchoolClasses: 'class_id',
  SchoolInfo: 'school_info_id',
};

const LOCAL_STORAGE_KEY = 'schoolgrid_school_directory_v2';

type LocalStore = Record<SchoolDirectoryTable, Array<Record<string, unknown>>>;

export function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string; status?: number };
  const code = String(err.code ?? '').toUpperCase();
  const message = String(err.message ?? '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    err.status === 404 ||
    message.includes('could not find the table') ||
    message.includes('does not exist') ||
    message.includes('schema cache')
  );
}

function readLocalStore(): LocalStore {
  const empty: LocalStore = {
    SchoolTeachers: [],
    SchoolStudents: [],
    StudentsBox: [],
    SchoolClasses: [],
    SchoolInfo: [],
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return empty;
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalStore>;
    return {
      SchoolTeachers: Array.isArray(parsed.SchoolTeachers) ? parsed.SchoolTeachers : [],
      SchoolStudents: Array.isArray(parsed.SchoolStudents) ? parsed.SchoolStudents : [],
      StudentsBox: Array.isArray(parsed.StudentsBox) ? parsed.StudentsBox : [],
      SchoolClasses: Array.isArray(parsed.SchoolClasses) ? parsed.SchoolClasses : [],
      SchoolInfo: Array.isArray(parsed.SchoolInfo) ? parsed.SchoolInfo : [],
    };
  } catch {
    return empty;
  }
}

function writeLocalStore(store: LocalStore): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function makeLocalId(table: SchoolDirectoryTable): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${table.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listSchoolRecords<T extends object>(
  table: SchoolDirectoryTable,
  schoolId: string
): Promise<{ data: T[]; error: string | null }> {
  if (table === 'SchoolTeachers') {
    const res = await fetchTursoTeachers(schoolId);
    if (!res.error && res.data) {
      return { data: res.data as unknown as T[], error: null };
    }
    return { data: [], error: res.error };
  }
  if (table === 'StudentsBox' || table === 'SchoolStudents') {
    const res = await fetchTursoStudents(schoolId);
    if (!res.error && res.data) {
      return { data: res.data as unknown as T[], error: null };
    }
    return { data: [], error: res.error };
  }

  const store = readLocalStore();
  return {
    data: store[table].filter((r) => r.school_id === schoolId) as unknown as T[],
    error: null,
  };
}

export async function listAllSchoolRecords<T extends object>(
  table: SchoolDirectoryTable
): Promise<{ data: T[]; error: string | null }> {
  if (table === 'SchoolTeachers') {
    const res = await fetchTursoTeachers();
    if (!res.error && res.data) {
      return { data: res.data as unknown as T[], error: null };
    }
    return { data: [], error: res.error };
  }
  if (table === 'StudentsBox' || table === 'SchoolStudents') {
    const res = await fetchTursoStudents();
    if (!res.error && res.data) {
      return { data: res.data as unknown as T[], error: null };
    }
    return { data: [], error: res.error };
  }

  const store = readLocalStore();
  return { data: store[table] as unknown as T[], error: null };
}

export async function createSchoolRecords<T extends object>(
  table: SchoolDirectoryTable,
  rows: Array<Record<string, unknown>>
): Promise<{ data: T[]; error: string | null }> {
  if (table === 'SchoolTeachers') {
    const created: T[] = [];
    for (const row of rows) {
      const res = await createTursoTeacher(row);
      if (res.error) return { data: created, error: res.error };
      if (res.data) created.push(res.data as unknown as T);
    }
    return { data: created, error: null };
  }
  if (table === 'StudentsBox' || table === 'SchoolStudents') {
    const created: T[] = [];
    for (const row of rows) {
      const res = await createTursoStudent(row);
      if (res.error) return { data: created, error: res.error };
      if (res.data) created.push(res.data as unknown as T);
    }
    return { data: created, error: null };
  }

  const pk = PK_MAP[table];
  const store = readLocalStore();
  const created = rows.map((item) => ({
    [pk]: item[pk] ?? makeLocalId(table),
    created_at: item.created_at ?? new Date().toISOString(),
    ...item,
  }));
  store[table] = [...created, ...store[table]];
  writeLocalStore(store);
  return { data: created as unknown as T[], error: null };
}

export async function updateSchoolRecord<T extends object>(
  table: SchoolDirectoryTable,
  recordId: string,
  payload: Record<string, unknown>
): Promise<{ data: T | null; error: string | null }> {
  if (table === 'SchoolTeachers') {
    const res = await updateTursoTeacher(recordId, payload);
    return { data: (res.data as unknown as T | null) ?? null, error: res.error };
  }
  if (table === 'StudentsBox' || table === 'SchoolStudents') {
    const res = await updateTursoStudent(recordId, payload);
    return { data: (res.data as unknown as T | null) ?? null, error: res.error };
  }

  const pk = PK_MAP[table];
  const store = readLocalStore();
  let updated: Record<string, unknown> | null = null;
  store[table] = store[table].map((row) => {
    if (row[pk] === recordId) {
      updated = { ...row, ...payload };
      return updated;
    }
    return row;
  });
  writeLocalStore(store);
  return { data: updated as unknown as T | null, error: null };
}

export async function deleteSchoolRecord(
  table: SchoolDirectoryTable,
  recordId: string
): Promise<{ error: string | null }> {
  if (table === 'SchoolTeachers') {
    const res = await deleteTursoTeacher(recordId);
    return { error: res.error };
  }
  if (table === 'StudentsBox' || table === 'SchoolStudents') {
    const res = await deleteTursoStudent(recordId);
    return { error: res.error };
  }

  const pk = PK_MAP[table];
  const store = readLocalStore();
  store[table] = store[table].filter((row) => row[pk] !== recordId);
  writeLocalStore(store);
  return { error: null };
}
