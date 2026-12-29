import {
  COURSE_CATALOG,
  DEFAULT_COURSE,
  type CourseName,
  type MathTask,
} from '../types';
import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  APP_SUBJECT,
  fetchSharedTasks,
  insertSharedTasks,
  deleteSharedTask,
  type TeacherAuthInfo,
} from './supabase';
import { normalizeTask } from './taskParser';

const CACHE_KEY = 'np_ma_shared_tasks_cache_v1';
const CACHE_META_KEY = 'np_ma_shared_tasks_meta_v1';
const PUBLIC_TOTAL_META_KEY = 'np_ma_public_total_meta_v1';
const STUDENT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dagar
const SIGNATURE_CHECK_COOLDOWN_MS = 5 * 60 * 1000; // 5 minuter mellan kontroller
const LEGACY_LOCAL_KEY = 'np_ma_custom_tasks_v1';
const PIN_SESSION_KEY = 'np_ma_teacher_pin_v1';
const AUTH_SESSION_KEY = 'np_ma_teacher_auth_v1';
const GEMINI_KEY_STORAGE = 'np_ma_gemini_api_key_v1';
const COURSE_CACHE_META_KEY = 'np_ma_course_cache_meta_v2';
const IDB_NAME = 'np_ma_tasks_db_v1';
const IDB_STORE_NAME = 'cache';
const IDB_PUBLIC_TASKS_KEY = 'public_tasks';
const IDB_COURSE_KEY_PREFIX = 'public_tasks:';

let memoryPublicTasks: MathTask[] = [];
const memoryCourseTasks = new Map<CourseName, MathTask[]>();

function getCourseIdbKey(course: CourseName): string {
  return `${IDB_COURSE_KEY_PREFIX}${course}`;
}

function openTasksDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB saknas'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Kunde inte öppna IndexedDB'));
  });
}

async function readPublicTasksFromIdb(
  key: string = IDB_PUBLIC_TASKS_KEY
): Promise<MathTask[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openTasksDb();
    return await new Promise<MathTask[]>((resolve, reject) => {
      const tx = db!.transaction(IDB_STORE_NAME, 'readonly');
      const req = tx.objectStore(IDB_STORE_NAME).get(key);
      req.onsuccess = () => {
        const result = req.result;
        resolve(Array.isArray(result) ? result.map(normalizeTask) : []);
      };
      req.onerror = () =>
        reject(req.error ?? new Error('Läsfel i IndexedDB'));
    });
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

async function writePublicTasksToIdb(
  tasks: MathTask[],
  key: string = IDB_PUBLIC_TASKS_KEY
): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openTasksDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).put(tasks, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Skrivfel i IndexedDB'));
      tx.onabort = () =>
        reject(tx.error ?? new Error('Avbruten skrivning i IndexedDB'));
    });
  } catch {
    // Ignorera lagringsfel om webbläsaren blockerar IndexedDB
  } finally {
    db?.close();
  }
}

async function writePublicCourseTasksBatchToIdb(
  entries: Array<{ course: CourseName; tasks: MathTask[] }>
): Promise<void> {
  if (entries.length === 0) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openTasksDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      for (const entry of entries) {
        store.put(entry.tasks, getCourseIdbKey(entry.course));
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Skrivfel i IndexedDB'));
      tx.onabort = () =>
        reject(tx.error ?? new Error('Avbruten skrivning i IndexedDB'));
    });
  } catch {
    // Ignorera lagringsfel om webbläsaren blockerar IndexedDB
  } finally {
    db?.close();
  }
}

export function getCachedTasks(): MathTask[] {
  return memoryPublicTasks;
}

export async function getCachedTasksAsync(): Promise<MathTask[]> {
  if (memoryPublicTasks.length > 0) {
    return memoryPublicTasks;
  }
  const stored = await readPublicTasksFromIdb();
  if (stored.length > 0) {
    memoryPublicTasks = stored;
  }
  return stored;
}

export function setCachedTasks(tasks: MathTask[]): void {
  const publicOnly = tasks.map(normalizeTask).filter((t) => !t.isExamOnly);
  memoryPublicTasks = publicOnly;
  void writePublicTasksToIdb(publicOnly);
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem('math_app_tasks_cache_student_v1');
  } catch {
    // Ignorera lagringsfel
  }
}

export async function setCachedTasksAsync(tasks: MathTask[]): Promise<void> {
  const publicOnly = tasks.map(normalizeTask).filter((t) => !t.isExamOnly);
  memoryPublicTasks = publicOnly;
  await writePublicTasksToIdb(publicOnly);
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem('math_app_tasks_cache_student_v1');
  } catch {
    // Ignorera lagringsfel
  }
}

export function getLegacyLocalTasks(): MathTask[] {
  try {
    const raw = localStorage.getItem(LEGACY_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeTask) : [];
  } catch {
    return [];
  }
}

export function clearLegacyLocalTasks(): void {
  try {
    localStorage.removeItem(LEGACY_LOCAL_KEY);
  } catch {
    // Ignorera
  }
}

export function getStoredTeacherPin(): string {
  try {
    return sessionStorage.getItem(PIN_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredTeacherPin(pin: string): void {
  try {
    if (pin.trim()) {
      sessionStorage.setItem(PIN_SESSION_KEY, pin.trim());
    } else {
      sessionStorage.removeItem(PIN_SESSION_KEY);
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // Ignorera
  }
}

export function getStoredTeacherAuth(): TeacherAuthInfo | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TeacherAuthInfo>;
    if (!parsed || typeof parsed.teacherName !== 'string') return null;
    const role = parsed.role === 'admin' ? 'admin' : 'teacher';
    const subject =
      role === 'admin' || parsed.subject === 'all'
        ? 'all'
        : parsed.subject === 'fy'
          ? 'fy'
          : APP_SUBJECT;
    return {
      id: String(parsed.id || ''),
      teacherName: parsed.teacherName,
      role,
      subject,
    };
  } catch {
    return null;
  }
}

export function setStoredTeacherAuth(auth: TeacherAuthInfo | null): void {
  try {
    if (auth) {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(auth));
    } else {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // Ignorera
  }
}

export function getStoredGeminiKey(): string {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredGeminiKey(key: string): void {
  try {
    if (key.trim()) {
      localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
    }
  } catch {
    // Ignorera
  }
}

interface CacheMeta {
  syncedAt: number;
  checkedAt?: number;
  totalCount: number;
  latestId: string;
}

type CourseMetaMap = Partial<Record<CourseName, CacheMeta>>;

function readCourseMetaMap(): CourseMetaMap {
  try {
    const raw = localStorage.getItem(COURSE_CACHE_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as CourseMetaMap)
      : {};
  } catch {
    return {};
  }
}

function writeCourseMetaMap(map: CourseMetaMap): void {
  try {
    localStorage.setItem(COURSE_CACHE_META_KEY, JSON.stringify(map));
  } catch {
    // Ignorera lagringsfel
  }
}

function savePublicCacheMeta(tasks: MathTask[]): void {
  const now = Date.now();
  const publicTasks = tasks.filter((t) => !t.isExamOnly);
  const meta: CacheMeta = {
    syncedAt: now,
    checkedAt: now,
    totalCount: publicTasks.length,
    latestId: publicTasks[0]?.id || '',
  };
  try {
    localStorage.setItem(CACHE_META_KEY, JSON.stringify(meta));
    localStorage.setItem(
      PUBLIC_TOTAL_META_KEY,
      JSON.stringify({ totalCount: publicTasks.length, checkedAt: now })
    );
  } catch {
    // Ignorera lagringsfel
  }
}

async function savePublicCourseBucketsAsync(tasks: MathTask[]): Promise<void> {
  const publicOnly = tasks.map(normalizeTask).filter((t) => !t.isExamOnly);
  const grouped = new Map<CourseName, MathTask[]>();
  for (const c of COURSE_CATALOG) {
    grouped.set(c.id, []);
  }
  for (const task of publicOnly) {
    const courseId = (task.course || DEFAULT_COURSE) as CourseName;
    const targetCourses = new Set<CourseName>([courseId]);
    if (Array.isArray(task.extraCourses)) {
      for (const extra of task.extraCourses) {
        if (typeof extra === 'string' && extra.trim().length > 0) {
          targetCourses.add(extra as CourseName);
        }
      }
    }
    for (const target of targetCourses) {
      const list = grouped.get(target) ?? [];
      list.push(task);
      grouped.set(target, list);
    }
  }

  const now = Date.now();
  const metaMap = readCourseMetaMap();
  const entries: Array<{ course: CourseName; tasks: MathTask[] }> = [];
  for (const [courseId, list] of grouped.entries()) {
    memoryCourseTasks.set(courseId, list);
    entries.push({ course: courseId, tasks: list });
    metaMap[courseId] = {
      syncedAt: now,
      checkedAt: now,
      totalCount: list.length,
      latestId: list[0]?.id || '',
    };
  }

  await writePublicCourseTasksBatchToIdb(entries);
  writeCourseMetaMap(metaMap);
}

export function getCachedCourseTasks(course: CourseName): MathTask[] {
  return memoryCourseTasks.get(course) ?? [];
}

export async function getCachedCourseTasksAsync(
  course: CourseName
): Promise<MathTask[]> {
  const mem = memoryCourseTasks.get(course);
  if (mem && mem.length > 0) {
    return mem;
  }
  const stored = await readPublicTasksFromIdb(getCourseIdbKey(course));
  if (stored.length > 0) {
    memoryCourseTasks.set(course, stored);
  }
  return stored;
}

export function getCachedCourseCounts(): Record<string, number> {
  const metaMap = readCourseMetaMap();
  const counts: Record<string, number> = {};
  for (const c of COURSE_CATALOG) {
    const count = metaMap[c.id]?.totalCount;
    if (typeof count === 'number') {
      counts[c.id] = count;
    }
  }
  return counts;
}

async function fetchPublicBankSignature(
  course?: CourseName
): Promise<{
  totalCount: number;
  latestId: string;
} | null> {
  try {
    const filterQuery = course
      ? (() => {
          const escapeFilterValue = (v: string) =>
            v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          const quotedCourse = `"${escapeFilterValue(course)}"`;
          const arrayLiteral = `"${escapeFilterValue(`{${quotedCourse}}`)}"`;
          return `&and=${encodeURIComponent(
            `(or(course.eq.${quotedCourse},extra_courses.cs.${arrayLiteral}),or(is_exam_only.eq.false,is_exam_only.is.null))`
          )}`;
        })()
      : '&or=(is_exam_only.eq.false,is_exam_only.is.null)';
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/tasks?select=id&subject=eq.${APP_SUBJECT}${filterQuery}&order=created_at.desc,id.desc&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Prefer: 'count=exact',
        },
      }
    );
    if (!res.ok) return null;

    const rows: Array<{ id: string }> = await res.json();
    const contentRange = res.headers.get('content-range') || '';
    const totalStr = contentRange.split('/')[1];
    const totalCount = Number(totalStr);

    if (!Number.isFinite(totalCount)) return null;
    return {
      totalCount,
      latestId: rows[0]?.id || '',
    };
  } catch {
    return null;
  }
}

export async function fetchPublicCourseCounts(
  forceRefresh = false
): Promise<Record<string, number>> {
  const metaMap = readCourseMetaMap();
  const now = Date.now();
  const counts: Record<string, number> = {};
  const coursesToCheck: CourseName[] = [];

  for (const c of COURSE_CATALOG) {
    const meta = metaMap[c.id];
    if (typeof meta?.totalCount === 'number') {
      counts[c.id] = meta.totalCount;
    }
    const recentlyChecked =
      typeof meta?.checkedAt === 'number' &&
      now - meta.checkedAt < SIGNATURE_CHECK_COOLDOWN_MS;
    if (forceRefresh || !meta || !recentlyChecked) {
      coursesToCheck.push(c.id);
    }
  }

  if (coursesToCheck.length > 0) {
    const results = await Promise.all(
      coursesToCheck.map(async (courseId) => ({
        courseId,
        sig: await fetchPublicBankSignature(courseId),
      }))
    );

    let changed = false;
    for (const { courseId, sig } of results) {
      if (!sig) continue;
      counts[courseId] = sig.totalCount;
      const prev = metaMap[courseId];
      const stillMatches =
        prev &&
        prev.totalCount === sig.totalCount &&
        prev.latestId === sig.latestId;
      metaMap[courseId] = {
        syncedAt: stillMatches ? prev.syncedAt : 0,
        checkedAt: now,
        totalCount: sig.totalCount,
        latestId: sig.latestId,
      };
      changed = true;
    }
    if (changed) {
      writeCourseMetaMap(metaMap);
    }
  }

  return counts;
}

interface PublicTotalMeta {
  totalCount: number;
  checkedAt: number;
}

function readPublicTotalMeta(): PublicTotalMeta | null {
  try {
    const raw = localStorage.getItem(PUBLIC_TOTAL_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PublicTotalMeta>;
    if (
      typeof parsed.totalCount === 'number' &&
      Number.isFinite(parsed.totalCount) &&
      parsed.totalCount >= 0
    ) {
      return {
        totalCount: parsed.totalCount,
        checkedAt:
          typeof parsed.checkedAt === 'number' ? parsed.checkedAt : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getCachedPublicTotalCount(): number | null {
  const meta = readPublicTotalMeta();
  if (meta) return meta.totalCount;
  try {
    const raw = localStorage.getItem(CACHE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheMeta>;
    return typeof parsed.totalCount === 'number' &&
      Number.isFinite(parsed.totalCount) &&
      parsed.totalCount >= 0
      ? parsed.totalCount
      : null;
  } catch {
    return null;
  }
}

export async function fetchPublicTotalCount(
  forceRefresh = false
): Promise<number | null> {
  const meta = readPublicTotalMeta();
  const cached = getCachedPublicTotalCount();
  const now = Date.now();

  if (
    !forceRefresh &&
    meta &&
    now - meta.checkedAt < SIGNATURE_CHECK_COOLDOWN_MS
  ) {
    return meta.totalCount;
  }

  const sig = await fetchPublicBankSignature();
  if (!sig) return cached;

  try {
    localStorage.setItem(
      PUBLIC_TOTAL_META_KEY,
      JSON.stringify({ totalCount: sig.totalCount, checkedAt: now })
    );
  } catch {
    // Ignorera lagringsfel
  }

  return sig.totalCount;
}

export async function syncCourseTasksFromCloud(
  course: CourseName,
  forceRefresh = false
): Promise<{
  tasks: MathTask[];
  online: boolean;
  error?: string;
}> {
  const cached = await getCachedCourseTasksAsync(course);
  const metaMap = readCourseMetaMap();
  const meta = metaMap[course];

  if (!forceRefresh && meta) {
    const now = Date.now();
    const hasCachedData = cached.length > 0 || meta.totalCount === 0;
    const isFresh =
      hasCachedData &&
      typeof meta.syncedAt === 'number' &&
      meta.syncedAt > 0 &&
      now - meta.syncedAt < STUDENT_CACHE_TTL_MS;

    if (isFresh) {
      if (
        typeof meta.checkedAt === 'number' &&
        now - meta.checkedAt < SIGNATURE_CHECK_COOLDOWN_MS
      ) {
        return { tasks: cached, online: true };
      }

      const sig = await fetchPublicBankSignature(course);
      if (
        sig &&
        sig.totalCount === meta.totalCount &&
        sig.latestId === meta.latestId
      ) {
        metaMap[course] = { ...meta, checkedAt: now };
        writeCourseMetaMap(metaMap);
        return { tasks: cached, online: true };
      }
    }
  }

  try {
    const cloudTasks = (await fetchSharedTasks(undefined, course))
      .map(normalizeTask)
      .filter((t) => !t.isExamOnly);

    memoryCourseTasks.set(course, cloudTasks);
    await writePublicTasksToIdb(cloudTasks, getCourseIdbKey(course));

    const now = Date.now();
    const latestMeta = readCourseMetaMap();
    latestMeta[course] = {
      syncedAt: now,
      checkedAt: now,
      totalCount: cloudTasks.length,
      latestId: cloudTasks[0]?.id || '',
    };
    writeCourseMetaMap(latestMeta);

    return { tasks: cloudTasks, online: true };
  } catch (err) {
    return {
      tasks: cached,
      online: false,
      error: err instanceof Error ? err.message : 'Offline-läge',
    };
  }
}

export async function syncTasksFromCloud(
  teacherPin?: string,
  forceRefresh = false
): Promise<{
  tasks: MathTask[];
  online: boolean;
  error?: string;
}> {
  const activePin = (teacherPin ?? getStoredTeacherPin()).trim();
  const cached = await getCachedTasksAsync();

  // För elever (utan lärarkod): kontrollera först om cachen i IndexedDB redan är aktuell
  if (!forceRefresh && !activePin && cached.length > 0) {
    try {
      const rawMeta = localStorage.getItem(CACHE_META_KEY);
      if (rawMeta) {
        const meta = JSON.parse(rawMeta) as Partial<CacheMeta>;
        const now = Date.now();
        const isFresh =
          typeof meta.syncedAt === 'number' &&
          now - meta.syncedAt < STUDENT_CACHE_TTL_MS;

        if (isFresh) {
          if (
            typeof meta.checkedAt === 'number' &&
            now - meta.checkedAt < SIGNATURE_CHECK_COOLDOWN_MS
          ) {
            return { tasks: cached, online: true };
          }

          const sig = await fetchPublicBankSignature();
          if (
            sig &&
            sig.totalCount === meta.totalCount &&
            sig.latestId === meta.latestId
          ) {
            localStorage.setItem(
              CACHE_META_KEY,
              JSON.stringify({ ...meta, checkedAt: now })
            );
            return { tasks: cached, online: true };
          }
        }
      }
    } catch {
      // Fortsätt till full synk om cache-metadata inte kan läsas
    }
  }

  try {
    const cloudTasks = (await fetchSharedTasks(activePin || undefined)).map(
      normalizeTask
    );
    await setCachedTasksAsync(cloudTasks);
    savePublicCacheMeta(cloudTasks);
    await savePublicCourseBucketsAsync(cloudTasks);

    return { tasks: cloudTasks, online: true };
  } catch (err) {
    return {
      tasks: cached,
      online: false,
      error: err instanceof Error ? err.message : 'Offline-läge',
    };
  }
}

export async function saveTasksToCloud(
  newTasks: MathTask[],
  teacherPin: string
): Promise<MathTask[]> {
  const normalizedNew = newTasks.map(normalizeTask);
  await insertSharedTasks(normalizedNew, teacherPin);

  // Uppdatera cachen lokalt istället för att hämta om alla 9 000+ rader från Supabase
  const existing = await getCachedTasksAsync();
  const incomingMap = new Map(normalizedNew.map((t) => [t.id, t]));
  const kept = existing.filter((t) => !incomingMap.has(t.id));
  const updated = [...normalizedNew, ...kept];

  await setCachedTasksAsync(updated);
  savePublicCacheMeta(updated);
  await savePublicCourseBucketsAsync(updated);
  return updated;
}

export async function removeTaskFromCloud(
  id: string,
  teacherPin: string
): Promise<MathTask[]> {
  await deleteSharedTask(id, teacherPin);

  // Ta bort uppgiften lokalt istället för att hämta om hela databasen
  const existing = await getCachedTasksAsync();
  const updated = existing.filter((t) => t.id !== id);

  await setCachedTasksAsync(updated);
  savePublicCacheMeta(updated);
  await savePublicCourseBucketsAsync(updated);
  return updated;
}