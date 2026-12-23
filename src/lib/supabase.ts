import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  type CourseName,
  type MathTask,
} from '../types';

export const SUPABASE_URL = 'https://tjlragzuunkmfrrjcods.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_IXMFK0OjtHSvpIuP1a1CZA_CgwKzsNK';

const TASKS_ENDPOINT = `${SUPABASE_URL}/rest/v1/tasks`;
const EXAM_SETS_ENDPOINT = `${SUPABASE_URL}/rest/v1/exam_sets`;
const EXAM_RESULTS_ENDPOINT = `${SUPABASE_URL}/rest/v1/exam_results`;
const VISITS_ENDPOINT = `${SUPABASE_URL}/rest/v1/site_visits`;
const INCREMENT_VISIT_RPC = `${SUPABASE_URL}/rest/v1/rpc/increment_visit`;
const REPORTS_ENDPOINT = `${SUPABASE_URL}/rest/v1/task_reports`;
const DELETE_REPORT_RPC = `${SUPABASE_URL}/rest/v1/rpc/delete_task_report`;
const STUDENT_PROGRESS_GET_RPC = `${SUPABASE_URL}/rest/v1/rpc/get_student_progress`;
const STUDENT_PROGRESS_UPSERT_RPC = `${SUPABASE_URL}/rest/v1/rpc/upsert_student_progress`;
const VERIFY_TEACHER_CODE_RPC = `${SUPABASE_URL}/rest/v1/rpc/verify_teacher_code`;
const VERIFY_TERM_CODE_RPC = `${SUPABASE_URL}/rest/v1/rpc/verify_term_code`;
export type AppSubject = 'ma' | 'fy';
export type TeacherSubject = AppSubject | 'all';
export const APP_SUBJECT: AppSubject = 'ma';

const TEACHER_CODES_ENDPOINT = `${SUPABASE_URL}/rest/v1/teacher_codes`;
const TEACHER_LOGIN_LOGS_ENDPOINT = `${SUPABASE_URL}/rest/v1/teacher_login_logs`;
const TERM_CODES_ENDPOINT = `${SUPABASE_URL}/rest/v1/term_codes`;
const TERM_CLASS_STORAGE_KEY = 'np_ma_term_class_v1';
const VISIT_SESSION_KEY = 'math_app_visit_counted';
const PAGE_SIZE = 1000;
const EXAM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function getStoredTermClass(): string {
  try {
    return localStorage.getItem(TERM_CLASS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredTermClass(className: string): void {
  try {
    const clean = className.trim().toUpperCase();
    if (clean) {
      localStorage.setItem(TERM_CLASS_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(TERM_CLASS_STORAGE_KEY);
    }
  } catch {
    // Ignorera lagringsfel
  }
}

interface SupabaseTaskRow {
  id: string;
  subject?: AppSubject;
  course?: CourseName;
  extra_courses?: CourseName[];
  is_exam_only?: boolean;
  data: MathTask;
  created_at?: string;
}

export type ExamCalculatorMode = 'auto' | 'allowed' | 'forbidden';

export type TeacherRole = 'admin' | 'teacher';

export interface TeacherAuthInfo {
  id: string;
  teacherName: string;
  role: TeacherRole;
  subject?: TeacherSubject;
}

interface SupabaseTeacherCodeRow {
  id: string;
  teacher_name: string;
  code: string;
  role: string;
  subject?: string;
  active: boolean;
  created_at: string;
  last_login_at?: string | null;
  login_count?: number | null;
}

export interface TeacherCodeRecord {
  id: string;
  teacherName: string;
  code: string;
  role: TeacherRole;
  subject: TeacherSubject;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
  loginCount: number;
}

interface SupabaseTermCodeRow {
  id: string;
  code: string;
  subject: string;
  class_name: string;
  term: string;
  active: boolean;
  created_at: string;
}

export interface TermCodeRecord {
  id: string;
  code: string;
  subject: AppSubject;
  className: string;
  term: string;
  active: boolean;
  createdAt: string;
}

export interface TeacherLoginLog {
  id: string;
  teacherName: string;
  loggedInAt: string;
}

export interface PublishedExamSet {
  code: string;
  title: string;
  course: CourseName;
  shortIds: string[];
  durationMinutes: number;
  calculatorMode: ExamCalculatorMode;
  lockAnswers: boolean;
  createdBy?: string;
  createdAt?: string;
}

interface SupabaseExamSetRow {
  code: string;
  title?: string;
  course?: string;
  short_ids?: string[] | string;
  duration_minutes?: number;
  calculator_mode?: string;
  lock_answers?: boolean;
  created_by?: string;
  created_at?: string;
}

export interface CourseVisitStat {
  course: string;
  totalVisits: number;
  todayVisits: number;
}

export interface ClassVisitStat {
  className: string;
  totalVisits: number;
  todayVisits: number;
}

export interface SiteVisitStats {
  totalVisits: number;
  todayVisits: number;
  byCourse: CourseVisitStat[];
  byClass?: ClassVisitStat[];
  unattributedVisits: number;
}

export interface TaskReport {
  id: string;
  task_id: string;
  short_id: string;
  course: string;
  topic: string;
  reason: string;
  comment: string;
  created_at: string;
  task_prompt?: string;
  task_short_answer?: string;
  taskPrompt?: string;
  taskShortAnswer?: string;
}

export interface RemoteStudentSyncPayload {
  tasks: Record<string, 'done' | 'review'>;
  dailyLog?: {
    goal: number;
    countsByDate: Record<string, number>;
  };
  examHistory?: unknown[];
}

function normalizeExtraCourses(
  raw: unknown,
  primaryCourse: CourseName
): CourseName[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter(
        (c): c is CourseName =>
          typeof c === 'string' && c.trim().length > 0 && c !== primaryCourse
      )
    )
  );
}

function mapRowToTask(row: SupabaseTaskRow): MathTask {
  const resolvedCourse = (row.course || row.data?.course || DEFAULT_COURSE) as CourseName;
  const extraCourses = normalizeExtraCourses(
    Array.isArray(row.extra_courses) ? row.extra_courses : row.data?.extraCourses,
    resolvedCourse
  );
  const isExamOnly = Boolean(row.is_exam_only ?? row.data?.isExamOnly);
  return {
    ...row.data,
    id: row.id,
    course: resolvedCourse,
    extraCourses,
    isExamOnly,
    source: 'supabase',
    createdAt: row.created_at,
  };
}

function generateExamCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i++) {
    code += EXAM_CODE_ALPHABET[bytes[i] % EXAM_CODE_ALPHABET.length];
  }
  return code;
}

function mapRowToExamSet(row: SupabaseExamSetRow): PublishedExamSet {
  let parsedIds: string[] = [];
  if (Array.isArray(row.short_ids)) {
    parsedIds = row.short_ids.filter((x): x is string => typeof x === 'string');
  } else if (typeof row.short_ids === 'string') {
    try {
      const json = JSON.parse(row.short_ids);
      if (Array.isArray(json)) {
        parsedIds = json.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      parsedIds = [];
    }
  }

  const rawCalc = row.calculator_mode;
  const calculatorMode: ExamCalculatorMode =
    rawCalc === 'allowed' || rawCalc === 'forbidden' ? rawCalc : 'auto';

  return {
    code: String(row.code || '').toUpperCase(),
    title: row.title || '',
    course: (row.course || DEFAULT_COURSE) as CourseName,
    shortIds: parsedIds,
    durationMinutes: Math.max(5, Number(row.duration_minutes) || 90),
    calculatorMode,
    lockAnswers: row.lock_answers !== false,
    createdBy: row.created_by || '',
    createdAt: row.created_at,
  };
}

export async function verifyTeacherPin(
  teacherPin: string
): Promise<TeacherAuthInfo> {
  const pin = teacherPin.trim();
  if (!pin) {
    throw new Error('Ange din lärarkod.');
  }

  let res: Response;
  try {
    res = await fetch(VERIFY_TEACHER_CODE_RPC, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_code: pin, p_subject: APP_SUBJECT }),
    });
  } catch {
    throw new Error('Kunde inte ansluta till Supabase för att kontrollera koden.');
  }

  if (!res.ok) {
    const errText = await res.text();
    if (
      res.status === 400 ||
      res.status === 401 ||
      res.status === 403 ||
      errText.includes('Fel lärarkod')
    ) {
      throw new Error(
        'Fel lärarkod – kontrollera att koden stämmer, är aktiv och gäller för matematik.'
      );
    }
    throw new Error(`Kunde inte verifiera lärarkod (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const role: TeacherRole = data?.role === 'admin' ? 'admin' : 'teacher';
  const rawSubject = data?.subject;
  const subject: TeacherSubject =
    role === 'admin' || rawSubject === 'all'
      ? 'all'
      : rawSubject === 'fy'
        ? 'fy'
        : 'ma';

  return {
    id: String(data?.id || ''),
    teacherName: String(data?.teacherName || 'Lärare'),
    role,
    subject,
  };
}

export class TermCodeInvalidError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TermCodeInvalidError';
  }
}

export async function verifyTermCode(rawCode: string): Promise<boolean> {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!cleanCode) {
    throw new TermCodeInvalidError('Ange terminskoden du fått av din lärare.');
  }

  let res: Response;
  try {
    res = await fetch(VERIFY_TERM_CODE_RPC, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_code: cleanCode, p_subject: APP_SUBJECT }),
    });
  } catch {
    throw new Error(
      'Kunde inte ansluta till Supabase för att kontrollera koden.'
    );
  }

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        'Funktionen verify_term_code saknas i Supabase. Kontrollera SQL-funktionen.'
      );
    }
    throw new Error(`Kunde inte kontrollera terminskoden (${res.status}).`);
  }

  let result: unknown;
  try {
    result = await res.json();
  } catch {
    throw new Error(
      'Kunde inte läsa svaret från servern. Kontrollera nätverket och försök igen.'
    );
  }

  if (result === true) {
    setStoredTermClass('OKÄND');
    return true;
  }

  if (
    typeof result === 'object' &&
    result !== null &&
    (result as { valid?: boolean }).valid === true
  ) {
    const className = (result as { className?: unknown }).className;
    setStoredTermClass(
      typeof className === 'string' && className.trim() ? className : 'OKÄND'
    );
    return true;
  }

  // Tillåt även att lärare låser upp med sin personliga lärarkod
  try {
    await verifyTeacherPin(rawCode.trim());
    setStoredTermClass('LÄRARE');
    return true;
  } catch (err) {
    if (
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      err instanceof TypeError ||
      (err instanceof Error &&
        /fetch|network|nätverk|anslut|timeout|50[0234]/i.test(err.message))
    ) {
      throw new Error(
        'Kunde inte nå servern för att kontrollera koden. Försök igen.'
      );
    }
    throw new TermCodeInvalidError(
      'Fel terminskod – kontrollera koden med din lärare.'
    );
  }
}

export async function fetchTeacherCodes(
  adminPin: string
): Promise<TeacherCodeRecord[]> {
  const res = await fetch(
    `${TEACHER_CODES_ENDPOINT}?select=id,teacher_name,code,role,subject,active,created_at,last_login_at,login_count&order=created_at.asc`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'x-teacher-pin': adminPin.trim(),
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte hämta lärarkoder.');
  }

  const rows: SupabaseTeacherCodeRow[] = await res.json();
  return Array.isArray(rows)
    ? rows.map((r) => {
        const role: TeacherRole = r.role === 'admin' ? 'admin' : 'teacher';
        const subject: TeacherSubject =
          role === 'admin' || r.subject === 'all'
            ? 'all'
            : r.subject === 'fy'
              ? 'fy'
              : 'ma';
        return {
          id: r.id,
          teacherName: r.teacher_name,
          code: r.code,
          role,
          subject,
          active: Boolean(r.active),
          createdAt: r.created_at,
          lastLoginAt: r.last_login_at ?? null,
          loginCount: Number(r.login_count ?? 0),
        };
      })
    : [];
}

export async function fetchTeacherLoginLogs(
  adminPin: string,
  limit = 25
): Promise<TeacherLoginLog[]> {
  const res = await fetch(
    `${TEACHER_LOGIN_LOGS_ENDPOINT}?select=id,teacher_name,logged_in_at&order=logged_in_at.desc&limit=${limit}`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'x-teacher-pin': adminPin.trim(),
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte hämta inloggningslogg.');
  }

  const rows: Array<{ id: string; teacher_name: string; logged_in_at: string }> =
    await res.json();

  return Array.isArray(rows)
    ? rows.map((r) => ({
        id: r.id,
        teacherName: r.teacher_name,
        loggedInAt: r.logged_in_at,
      }))
    : [];
}

export async function createTeacherCode(
  payload: {
    teacherName: string;
    code: string;
    role?: TeacherRole;
    subject?: TeacherSubject;
  },
  adminPin: string
): Promise<TeacherCodeRecord> {
  const cleanName = payload.teacherName.trim();
  const cleanCode = payload.code.trim();
  if (!cleanName || !cleanCode) {
    throw new Error('Ange både lärarens namn och en personlig kod.');
  }

  const role: TeacherRole = payload.role === 'admin' ? 'admin' : 'teacher';
  const subject: TeacherSubject =
    role === 'admin'
      ? 'all'
      : payload.subject === 'fy' || payload.subject === 'all'
        ? payload.subject
        : APP_SUBJECT;

  const res = await fetch(TEACHER_CODES_ENDPOINT, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      'x-teacher-pin': adminPin.trim(),
    },
    body: JSON.stringify([
      {
        teacher_name: cleanName,
        code: cleanCode,
        role,
        subject,
        active: true,
      },
    ]),
  });

  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 409 || errText.includes('duplicate')) {
      throw new Error('Den koden används redan. Välj en annan kod.');
    }
    throw new Error(`Kunde inte skapa lärarkod (${res.status}): ${errText}`);
  }

  const rows: SupabaseTeacherCodeRow[] = await res.json();
  const created = rows[0];
  const createdRole: TeacherRole = created.role === 'admin' ? 'admin' : 'teacher';
  const createdSubject: TeacherSubject =
    createdRole === 'admin' || created.subject === 'all'
      ? 'all'
      : created.subject === 'fy'
        ? 'fy'
        : 'ma';

  return {
    id: created.id,
    teacherName: created.teacher_name,
    code: created.code,
    role: createdRole,
    subject: createdSubject,
    active: Boolean(created.active),
    createdAt: created.created_at,
    lastLoginAt: created.last_login_at ?? null,
    loginCount: Number(created.login_count ?? 0),
  };
}

export async function deleteTeacherCode(
  id: string,
  adminPin: string
): Promise<void> {
  const res = await fetch(
    `${TEACHER_CODES_ENDPOINT}?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'x-teacher-pin': adminPin.trim(),
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte ta bort lärarkoden.');
  }
}
export async function fetchTermCodes(
  adminPin: string,
  subject?: AppSubject
): Promise<TermCodeRecord[]> {
  const filter = subject ? `&subject=eq.${subject}` : '';
  const res = await fetch(
    `${TERM_CODES_ENDPOINT}?select=id,code,subject,class_name,term,active,created_at${filter}&order=subject.asc,class_name.asc,created_at.desc`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'x-teacher-pin': adminPin.trim(),
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte hämta terminskoder.');
  }

  const rows: SupabaseTermCodeRow[] = await res.json();
  return Array.isArray(rows)
    ? rows.map((r) => ({
        id: r.id,
        code: r.code,
        subject: r.subject === 'fy' ? 'fy' : 'ma',
        className: r.class_name,
        term: r.term || '',
        active: Boolean(r.active),
        createdAt: r.created_at,
      }))
    : [];
}

export async function createTermCode(
  payload: {
    code: string;
    subject: AppSubject;
    className: string;
    term?: string;
  },
  adminPin: string
): Promise<TermCodeRecord> {
  const cleanCode = payload.code.trim().toUpperCase();
  const cleanClass = payload.className.trim().toUpperCase();
  const cleanTerm = (payload.term || '').trim().toUpperCase();

  if (cleanCode.length < 2 || !cleanClass) {
    throw new Error('Ange en kod (minst 2 tecken) och ett klassnamn.');
  }

  const res = await fetch(TERM_CODES_ENDPOINT, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      'x-teacher-pin': adminPin.trim(),
    },
    body: JSON.stringify([
      {
        code: cleanCode,
        subject: payload.subject === 'fy' ? 'fy' : 'ma',
        class_name: cleanClass,
        term: cleanTerm,
        active: true,
      },
    ]),
  });

  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 409 || errText.includes('duplicate')) {
      throw new Error('Den terminskoden finns redan för valt ämne.');
    }
    throw new Error(`Kunde inte skapa terminskod (${res.status}): ${errText}`);
  }

  const rows: SupabaseTermCodeRow[] = await res.json();
  const created = rows[0];
  return {
    id: created.id,
    code: created.code,
    subject: created.subject === 'fy' ? 'fy' : 'ma',
    className: created.class_name,
    term: created.term || '',
    active: Boolean(created.active),
    createdAt: created.created_at,
  };
}

export async function setTermCodeActive(
  id: string,
  active: boolean,
  adminPin: string
): Promise<void> {
  const res = await fetch(
    `${TERM_CODES_ENDPOINT}?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
        'x-teacher-pin': adminPin.trim(),
      },
      body: JSON.stringify({ active }),
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte uppdatera terminskodens status.');
  }
}

export async function deleteTermCode(
  id: string,
  adminPin: string
): Promise<void> {
  const res = await fetch(
    `${TERM_CODES_ENDPOINT}?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'x-teacher-pin': adminPin.trim(),
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte ta bort terminskoden.');
  }
}

const TASKS_CACHE_KEY = 'np_ma_shared_tasks_cache_v1';
const TASKS_CACHE_META_KEY = 'np_ma_shared_tasks_meta_v1';
const TASKS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 timmar

function getCourseCacheKey(course?: CourseName): string {
  return course ? `${TASKS_CACHE_KEY}:${course}` : TASKS_CACHE_KEY;
}

export function clearSharedTasksCache(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(TASKS_CACHE_KEY) || k.startsWith(TASKS_CACHE_META_KEY))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignorera lagringsfel
  }
}

export async function fetchSharedTasks(
  teacherPin?: string,
  course?: CourseName
): Promise<MathTask[]> {
  const trimmedPin = teacherPin?.trim() || '';
  const cacheKey = getCourseCacheKey(course);

  // Försök läsa från cache först (om det inte är en lärare som hämtar färskt)
  if (!trimmedPin) {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const cached = JSON.parse(raw) as { timestamp: number; tasks: MathTask[] };
        if (
          cached?.timestamp &&
          Date.now() - cached.timestamp < TASKS_CACHE_TTL_MS &&
          Array.isArray(cached.tasks)
        ) {
          return cached.tasks;
        }
      }
    } catch {
      // Om cachen är korrupt, fortsätt bara och hämta från Supabase
    }
  }

  const allRows: SupabaseTaskRow[] = [];
  let offset = 0;
  const courseFilter = course
    ? (() => {
        const escapeOr = (v: string) =>
          v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const quotedCourse = `"${escapeOr(course)}"`;
        const arrayLiteral = `"${escapeOr(`{${quotedCourse}}`)}"`;
        return `&or=${encodeURIComponent(`(course.eq.${quotedCourse},extra_courses.cs.${arrayLiteral})`)}`;
      })()
    : '';

  while (true) {
    const headers: Record<string, string> = {
      apikey: SUPABASE_ANON_KEY,
      Range: `${offset}-${offset + PAGE_SIZE - 1}`,
    };
    if (trimmedPin) {
      headers['x-teacher-pin'] = trimmedPin;
    }

    const res = await fetch(
      `${TASKS_ENDPOINT}?select=id,course,extra_courses,is_exam_only,data,created_at&subject=eq.${APP_SUBJECT}${courseFilter}&order=created_at.desc,id.desc`,
      {
        method: 'GET',
        headers,
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Kunde inte hämta uppgifter från databasen (${res.status}): ${errText}`);
    }

    const batch: SupabaseTaskRow[] = await res.json();
    allRows.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }
    offset += PAGE_SIZE;
  }

  const tasks = allRows.map(mapRowToTask);

  // Spara i cache i 24h så eleven slipper ladda ner allt igen vid omladdning
  if (!trimmedPin) {
    try {
      localStorage.setItem(
        cacheKey,
        JSON.stringify({ timestamp: Date.now(), tasks })
      );
    } catch {
      // Ignorera om localStorage skulle vara fullt
    }
  }

  return tasks;
}

export async function insertSharedTasks(
  tasks: MathTask[],
  teacherPin: string
): Promise<MathTask[]> {
  if (!teacherPin.trim()) {
    throw new Error('Ange din lärarkod först för att spara uppgifter i databasen.');
  }

  const payload = tasks.map((task) => {
    const resolvedCourse = task.course || DEFAULT_COURSE;
    const extraCourses = normalizeExtraCourses(task.extraCourses, resolvedCourse);
    const isExamOnly = Boolean(task.isExamOnly);
    return {
      id: task.id,
      subject: APP_SUBJECT,
      course: resolvedCourse,
      extra_courses: extraCourses,
      is_exam_only: isExamOnly,
      data: {
        ...task,
        course: resolvedCourse,
        extraCourses,
        isExamOnly,
        source: 'supabase',
      },
    };
  });

  const res = await fetch(TASKS_ENDPOINT, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=representation,resolution=merge-duplicates',
      'x-teacher-pin': teacherPin.trim(),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        'Fel lärarkod – kontrollera att koden matchar den du angav i Supabase.'
      );
    }
    const errText = await res.text();
    if (errText.includes('row-level security')) {
      throw new Error(
        'Fel lärarkod – kontrollera att koden matchar den du angav i Supabase.'
      );
    }
    throw new Error(`Kunde inte spara i databasen (${res.status}): ${errText}`);
  }

  const rows: SupabaseTaskRow[] = await res.json();
  clearSharedTasksCache();
  return rows.map(mapRowToTask);
}

export async function deleteSharedTask(
  id: string,
  teacherPin: string
): Promise<void> {
  if (!teacherPin.trim()) {
    throw new Error('Ange din lärarkod först för att ta bort uppgifter.');
  }

  const res = await fetch(
    `${TASKS_ENDPOINT}?id=eq.${encodeURIComponent(id)}&subject=eq.${APP_SUBJECT}`,
    {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Prefer: 'return=representation',
        'x-teacher-pin': teacherPin.trim(),
      },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Kunde inte ta bort uppgift (${res.status}): ${errText}`);
  }

  const deletedRows: SupabaseTaskRow[] = await res.json();
  if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
    throw new Error(
      'Fel lärarkod – uppgiften togs inte bort. Kontrollera din lärarkod.'
    );
  }
  clearSharedTasksCache();
}

export async function publishExamSet(
  payload: {
    title: string;
    course: CourseName;
    shortIds: string[];
    durationMinutes: number;
    calculatorMode: ExamCalculatorMode;
    lockAnswers: boolean;
    createdBy?: string;
  },
  teacherPin: string
): Promise<PublishedExamSet> {
  if (!teacherPin.trim()) {
    throw new Error('Lås upp lärarläget först för att publicera en provkod.');
  }
  if (payload.shortIds.length === 0) {
    throw new Error('Lägg till minst en uppgift i provhäftet först.');
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateExamCode(6);
    const res = await fetch(EXAM_SETS_ENDPOINT, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
        'x-teacher-pin': teacherPin.trim(),
      },
      body: JSON.stringify([
        {
          code,
          subject: APP_SUBJECT,
          title: payload.title.trim(),
          course: payload.course,
          short_ids: payload.shortIds,
          duration_minutes: Math.max(5, Math.min(300, payload.durationMinutes)),
          calculator_mode: payload.calculatorMode,
          lock_answers: payload.lockAnswers,
          ...(payload.createdBy ? { created_by: payload.createdBy } : {}),
        },
      ]),
    });

    if (res.status === 409) {
      continue;
    }

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 404 || errText.includes('exam_sets')) {
        throw new Error(
          'Tabellen exam_sets saknas i Supabase ännu. Kör SQL-skriptet för exam_sets i Supabase SQL Editor först.'
        );
      }
      if (
        res.status === 401 ||
        res.status === 403 ||
        errText.includes('row-level security')
      ) {
        throw new Error(
          'Fel lärarkod eller saknad policy på tabellen exam_sets i Supabase.'
        );
      }
      throw new Error(`Kunde inte publicera provkod (${res.status}): ${errText}`);
    }

    const rows: SupabaseExamSetRow[] = await res.json();
    if (rows.length > 0) {
      return mapRowToExamSet(rows[0]);
    }
  }

  throw new Error('Kunde inte generera en unik provkod. Försök igen.');
}

export async function fetchExamSetByCode(
  code: string
): Promise<PublishedExamSet | null> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) return null;

  const res = await fetch(
    `${EXAM_SETS_ENDPOINT}?code=eq.${encodeURIComponent(cleanCode)}&subject=eq.${APP_SUBJECT}&select=*`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
      },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 404 || errText.includes('exam_sets')) {
      throw new Error(
        'Tabellen exam_sets är inte aktiverad i databasen ännu.'
      );
    }
    throw new Error(`Kunde inte hämta provet (${res.status}).`);
  }

  const rows: SupabaseExamSetRow[] = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }

  return mapRowToExamSet(rows[0]);
}

export async function fetchRecentExamSets(): Promise<PublishedExamSet[]> {
  const res = await fetch(
    `${EXAM_SETS_ENDPOINT}?subject=eq.${APP_SUBJECT}&select=*&order=created_at.desc&limit=20`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
      },
    }
  );

  if (!res.ok) {
    return [];
  }

  const rows: SupabaseExamSetRow[] = await res.json();
  return Array.isArray(rows) ? rows.map(mapRowToExamSet) : [];
}

export async function deleteExamSet(
  code: string,
  teacherPin: string
): Promise<void> {
  if (!teacherPin.trim()) {
    throw new Error('Lås upp lärarläget först.');
  }

  const res = await fetch(
    `${EXAM_SETS_ENDPOINT}?code=eq.${encodeURIComponent(code.trim().toUpperCase())}&subject=eq.${APP_SUBJECT}`,
    {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Prefer: 'return=representation',
        'x-teacher-pin': teacherPin.trim(),
      },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Kunde inte ta bort provkod (${res.status}): ${errText}`);
  }
}

export async function recordSiteVisit(course?: CourseName): Promise<void> {
  try {
    const resolvedCourse = course || DEFAULT_COURSE;
    const sessionKey = `${VISIT_SESSION_KEY}:${resolvedCourse}`;

    if (
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(sessionKey)
    ) {
      return;
    }

    const res = await fetch(INCREMENT_VISIT_RPC, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_course: resolvedCourse,
        p_subject: APP_SUBJECT,
        p_class_name: getStoredTermClass() || 'OKÄND',
      }),
    });

    if (res.ok && typeof window !== 'undefined') {
      window.sessionStorage.setItem(sessionKey, '1');
    }
  } catch {
    // Ignorera nätverksfel så att besöksräknaren aldrig stör appen
  }
}

export async function fetchSiteVisitStats(): Promise<SiteVisitStats> {
  const res = await fetch(
    `${VISITS_ENDPOINT}?select=visit_date,course,class_name,visits&subject=eq.${APP_SUBJECT}`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte hämta besöksstatistik.');
  }

  const rows: Array<{
    visit_date: string;
    course?: string;
    class_name?: string;
    visits: number;
  }> = await res.json();
  const todayUtc = new Date().toISOString().slice(0, 10);

  let totalVisits = 0;
  let todayVisits = 0;
  let unattributedVisits = 0;

  const courseTotals = new Map<
    string,
    { totalVisits: number; todayVisits: number }
  >();
  const classTotals = new Map<
    string,
    { totalVisits: number; todayVisits: number }
  >();
  for (const c of COURSE_CATALOG) {
    courseTotals.set(c.id, { totalVisits: 0, todayVisits: 0 });
  }

  for (const row of rows) {
    const count = Number(row.visits) || 0;
    totalVisits += count;
    if (row.visit_date === todayUtc) {
      todayVisits += count;
    }

    const courseKey = (row.course || '').trim();
    if (!courseKey || courseKey === 'TOTAL') {
      unattributedVisits += count;
    } else {
      const existing = courseTotals.get(courseKey) ?? {
        totalVisits: 0,
        todayVisits: 0,
      };
      existing.totalVisits += count;
      if (row.visit_date === todayUtc) {
        existing.todayVisits += count;
      }
      courseTotals.set(courseKey, existing);
    }

    const classKey = (row.class_name || 'OKÄND').trim().toUpperCase() || 'OKÄND';
    const existingClass = classTotals.get(classKey) ?? {
      totalVisits: 0,
      todayVisits: 0,
    };
    existingClass.totalVisits += count;
    if (row.visit_date === todayUtc) {
      existingClass.todayVisits += count;
    }
    classTotals.set(classKey, existingClass);
  }

  const byCourse: CourseVisitStat[] = Array.from(courseTotals.entries())
    .map(([course, stats]) => ({
      course,
      totalVisits: stats.totalVisits,
      todayVisits: stats.todayVisits,
    }))
    .sort(
      (a, b) => b.totalVisits - a.totalVisits || b.todayVisits - a.todayVisits
    );

  const byClass: ClassVisitStat[] = Array.from(classTotals.entries())
    .map(([className, stats]) => ({
      className,
      totalVisits: stats.totalVisits,
      todayVisits: stats.todayVisits,
    }))
    .sort(
      (a, b) =>
        b.totalVisits - a.totalVisits ||
        b.todayVisits - a.todayVisits ||
        a.className.localeCompare(b.className, 'sv')
    );

  return { totalVisits, todayVisits, byCourse, byClass, unattributedVisits };
}

const REPORT_SNAPSHOT_MARKER = '\n---UPPGIFT---\n';

function stripSvgForReport(text: string): string {
  return text.replace(/<svg\b[\s\S]*?<\/svg>/gi, '[Figur]').trim();
}

export async function submitTaskReport(payload: {
  taskId: string;
  shortId: string;
  course: string;
  topic: string;
  reason: string;
  comment?: string;
  taskPrompt?: string;
  taskShortAnswer?: string;
}): Promise<void> {
  const userComment = (payload.comment || '').trim().slice(0, 500);
  const cleanPrompt = payload.taskPrompt
    ? stripSvgForReport(payload.taskPrompt).slice(0, 1100)
    : '';
  const cleanAnswer = payload.taskShortAnswer
    ? stripSvgForReport(payload.taskShortAnswer).slice(0, 300)
    : '';

  let storedComment = userComment;
  if (cleanPrompt || cleanAnswer) {
    const snapshotLines = [
      cleanPrompt ? `Fråga: ${cleanPrompt}` : '',
      cleanAnswer ? `Facit: ${cleanAnswer}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    storedComment =
      `${userComment}${REPORT_SNAPSHOT_MARKER}${snapshotLines}`.slice(0, 2000);
  }

  const res = await fetch(REPORTS_ENDPOINT, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify([
      {
        subject: APP_SUBJECT,
        task_id: payload.taskId,
        short_id: payload.shortId,
        course: payload.course,
        topic: payload.topic,
        reason: payload.reason.trim(),
        comment: storedComment,
      },
    ]),
  });

  if (!res.ok) {
    throw new Error('Kunde inte skicka felanmälan just nu.');
  }
}

export async function fetchTaskReports(): Promise<TaskReport[]> {
  const res = await fetch(
    `${REPORTS_ENDPOINT}?select=id,task_id,short_id,course,topic,reason,comment,created_at&subject=eq.${APP_SUBJECT}&order=created_at.desc`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte hämta felrapporter.');
  }

  const rows: TaskReport[] = await res.json();
  return rows.map((row) => {
    const rawComment = row.comment || '';
    const markerIdx = rawComment.indexOf(REPORT_SNAPSHOT_MARKER);
    if (markerIdx === -1) {
      return row;
    }

    const userComment = rawComment.slice(0, markerIdx).trim();
    const snapshotBlock = rawComment
      .slice(markerIdx + REPORT_SNAPSHOT_MARKER.length)
      .trim();

    let taskPrompt = '';
    let taskShortAnswer = '';
    const answerSplit = snapshotBlock.split(/\nFacit:\s*/);
    if (answerSplit.length > 1) {
      taskShortAnswer = answerSplit.slice(1).join('\nFacit: ').trim();
    }
    const promptPart = answerSplit[0] || '';
    if (promptPart.startsWith('Fråga:')) {
      taskPrompt = promptPart.replace(/^Fråga:\s*/, '').trim();
    }

    return {
      ...row,
      comment: userComment,
      task_prompt: taskPrompt || undefined,
      task_short_answer: taskShortAnswer || undefined,
      taskPrompt: taskPrompt || undefined,
      taskShortAnswer: taskShortAnswer || undefined,
    };
  });
}

export async function deleteTaskReport(reportId: string): Promise<void> {
  const res = await fetch(DELETE_REPORT_RPC, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_report_id: reportId }),
  });

  if (!res.ok) {
    throw new Error('Kunde inte ta bort felrapporten.');
  }
}

export async function fetchRemoteStudentProgress(
  studyCode: string
): Promise<RemoteStudentSyncPayload | null> {
  const res = await fetch(STUDENT_PROGRESS_GET_RPC, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_code: studyCode, p_subject: APP_SUBJECT }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Kunde inte hämta framsteg (${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (data === null || typeof data !== 'object') {
    return null;
  }

  const tasks: Record<string, 'done' | 'review'> = {};
  let dailyLog: RemoteStudentSyncPayload['dailyLog'];
  let examHistory: unknown[] | undefined;

  for (const [key, value] of Object.entries(
    data as Record<string, unknown>
  )) {
    if (key === '__daily_log' && value && typeof value === 'object') {
      const rawLog = value as {
        goal?: unknown;
        countsByDate?: Record<string, unknown>;
      };
      const countsByDate: Record<string, number> = {};
      if (rawLog.countsByDate && typeof rawLog.countsByDate === 'object') {
        for (const [dateKey, countVal] of Object.entries(rawLog.countsByDate)) {
          const n = Number(countVal);
          if (Number.isFinite(n) && n > 0) {
            countsByDate[dateKey] = Math.floor(n);
          }
        }
      }
      dailyLog = {
        goal: Math.max(1, Math.min(50, Number(rawLog.goal) || 5)),
        countsByDate,
      };
    } else if (key === '__exam_history' && Array.isArray(value)) {
      examHistory = value;
    } else if (value === 'done' || value === 'review') {
      tasks[key] = value;
    }
  }

  return {
    tasks,
    dailyLog,
    examHistory,
  };
}

export async function saveRemoteStudentProgress(
  studyCode: string,
  payload: RemoteStudentSyncPayload
): Promise<void> {
  const serialized: Record<string, unknown> = {
    ...payload.tasks,
  };

  if (payload.dailyLog) {
    serialized.__daily_log = payload.dailyLog;
  }
  if (payload.examHistory) {
    serialized.__exam_history = payload.examHistory;
  }

  const res = await fetch(STUDENT_PROGRESS_UPSERT_RPC, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_code: studyCode,
      p_progress: serialized,
      p_subject: APP_SUBJECT,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Kunde inte spara framsteg (${res.status}): ${errText}`);
  }
}

export type AiProviderMode = 'edge' | 'gemini' | 'openai';

export interface StoredAiSettings {
  provider: AiProviderMode;
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
}

export interface AiTaskGenerationRequest {
  prompt: string;
  teacherPin: string;
  settings?: StoredAiSettings;
}

const AI_SETTINGS_STORAGE_KEY = 'np_ma_teacher_ai_settings_v1';

export function getStoredAiSettings(): StoredAiSettings {
  const defaults: StoredAiSettings = {
    provider: 'edge',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    openaiApiKey: '',
    openaiModel: 'gpt-4o',
  };
  try {
    const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredAiSettings>;
    return {
      provider:
        parsed.provider === 'gemini' || parsed.provider === 'openai'
          ? parsed.provider
          : 'edge',
      geminiApiKey: String(parsed.geminiApiKey || ''),
      geminiModel: String(parsed.geminiModel || 'gemini-2.5-flash'),
      openaiApiKey: String(parsed.openaiApiKey || ''),
      openaiModel: String(parsed.openaiModel || 'gpt-4o'),
    };
  } catch {
    return defaults;
  }
}

export function setStoredAiSettings(settings: StoredAiSettings): void {
  try {
    localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignorera lagringsfel
  }
}

export async function generateTasksWithAi(
  req: AiTaskGenerationRequest
): Promise<string> {
  const settings = req.settings ?? getStoredAiSettings();

  if (settings.provider === 'gemini') {
    const apiKey = settings.geminiApiKey.trim();
    if (!apiKey) {
      throw new Error(
        'Ange din Gemini API-nyckel under AI-inställningar, eller välj Supabase Edge Function.'
      );
    }
    const model = settings.geminiModel.trim() || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: req.prompt }] }],
          generationConfig: {
            temperature: 0.65,
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API-fel (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const text: string =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || '')
        .join('\n') || '';

    if (!text.trim()) {
      throw new Error('Gemini returnerade ett tomt svar. Försök igen.');
    }
    return text.trim();
  }

  if (settings.provider === 'openai') {
    const apiKey = settings.openaiApiKey.trim();
    if (!apiKey) {
      throw new Error(
        'Ange din OpenAI API-nyckel under AI-inställningar, eller välj Supabase Edge Function.'
      );
    }
    const model = settings.openaiModel.trim() || 'gpt-4o';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.65,
        messages: [
          {
            role: 'system',
            content:
              'Du är en svensk gymnasielärare i matematik som konstruerar uppgifter i exakt efterfrågat Markdown-format utan inledande eller avslutande småprat.',
          },
          { role: 'user', content: req.prompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API-fel (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const text: string = data?.choices?.[0]?.message?.content || '';
    if (!text.trim()) {
      throw new Error('OpenAI returnerade ett tomt svar. Försök igen.');
    }
    return text.trim();
  }

  // Standardläge: Supabase Edge Function (håller API-nyckeln dold på servern)
  const res = await fetch(`${SUPABASE_URL}/functions/v1/generate-tasks`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      'x-teacher-pin': req.teacherPin.trim(),
    },
    body: JSON.stringify({ prompt: req.prompt }),
  });

  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 404) {
      throw new Error(
        'Supabase Edge Function "generate-tasks" är inte upplagd ännu. Öppna "AI-inställningar" nedan och lägg in en egen Gemini/OpenAI-nyckel i webbläsaren, eller deploya funktionen i Supabase.'
      );
    }
    throw new Error(`Kunde inte generera uppgifter (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const markdown: string = data?.markdown || data?.text || '';
  if (!markdown.trim()) {
    throw new Error('Serverfunktionen returnerade inga uppgifter.');
  }
  return markdown.trim();
}
export interface ExamResultRecord {
  id: string;
  examCode: string;
  studentName: string;
  className: string;
  pointsE: number;
  pointsC: number;
  pointsA: number;
  totalPoints: number;
  maxPoints: number;
  grade: string;
  taskScores?: Record<string, number>; // <-- NY RAD
  submittedAt: string;
}

interface SupabaseExamResultRow {
  id: string;
  exam_code: string;
  student_name: string;
  class_name?: string;
  points_e?: number;
  points_c?: number;
  points_a?: number;
  total_points?: number;
  max_points?: number;
  grade?: string;
  task_scores?: Record<string, number>; // <-- NY RAD
  submitted_at: string;
}

function mapRowToExamResult(row: SupabaseExamResultRow): ExamResultRecord {
  return {
    id: row.id,
    examCode: String(row.exam_code || '').toUpperCase(),
    studentName: row.student_name || 'Okänd elev',
    className: row.class_name || '',
    pointsE: Number(row.points_e) || 0,
    pointsC: Number(row.points_c) || 0,
    pointsA: Number(row.points_a) || 0,
    totalPoints: Number(row.total_points) || 0,
    maxPoints: Number(row.max_points) || 0,
    grade: row.grade || '',
    taskScores: row.task_scores || {}, // <-- NY RAD
    submittedAt: row.submitted_at,
  };
}

export async function submitExamResult(payload: {
  examCode: string;
  studentName: string;
  className?: string;
  pointsE: number;
  pointsC: number;
  pointsA: number;
  maxPoints: number;
  grade?: string;
  taskScores?: Record<string, number>; // <-- NY RAD
}): Promise<void> {
  const cleanCode = payload.examCode.trim().toUpperCase();
  const cleanName = payload.studentName.trim();
  if (!cleanCode || !cleanName) return;

  const totalPoints =
    (Number(payload.pointsE) || 0) +
    (Number(payload.pointsC) || 0) +
    (Number(payload.pointsA) || 0);

  const res = await fetch(EXAM_RESULTS_ENDPOINT, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify([
      {
        subject: APP_SUBJECT,
        exam_code: cleanCode,
        student_name: cleanName.slice(0, 120),
        class_name: (payload.className || getStoredTermClass() || '').trim(),
        points_e: Math.max(0, Number(payload.pointsE) || 0),
        points_c: Math.max(0, Number(payload.pointsC) || 0),
        points_a: Math.max(0, Number(payload.pointsA) || 0),
        total_points: Math.max(0, totalPoints),
        max_points: Math.max(0, Number(payload.maxPoints) || 0),
        grade: (payload.grade || '').trim(),
        task_scores: payload.taskScores || {}, // <-- NY RAD
      },
    ]),
  });

  if (!res.ok) {
    throw new Error('Kunde inte spara provresultatet i Supabase.');
  }
}

export async function fetchExamResultsByCode(
  examCode: string,
  teacherPin: string
): Promise<ExamResultRecord[]> {
  const cleanCode = examCode.trim().toUpperCase();
  if (!cleanCode) return [];

  const res = await fetch(
    `${EXAM_RESULTS_ENDPOINT}?exam_code=eq.${encodeURIComponent(cleanCode)}&subject=eq.${APP_SUBJECT}&select=*&order=submitted_at.desc`,
    {
      method: 'GET',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'x-teacher-pin': teacherPin.trim(),
      },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 404 || errText.includes('exam_results')) {
      throw new Error(
        'Tabellen exam_results saknas i Supabase ännu. Kör SQL-skriptet i Supabase SQL Editor först.'
      );
    }
    throw new Error('Kunde inte hämta provresultat.');
  }

  const rows: SupabaseExamResultRow[] = await res.json();
  return Array.isArray(rows) ? rows.map(mapRowToExamResult) : [];
}

export async function deleteExamResult(
  id: string,
  teacherPin: string
): Promise<void> {
  if (!teacherPin.trim()) {
    throw new Error('Lås upp lärarläget först.');
  }

  const res = await fetch(
    `${EXAM_RESULTS_ENDPOINT}?id=eq.${encodeURIComponent(id)}&subject=eq.${APP_SUBJECT}`,
    {
      method: 'DELETE',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'x-teacher-pin': teacherPin.trim(),
      },
    }
  );

  if (!res.ok) {
    throw new Error('Kunde inte ta bort provresultatet.');
  }
}