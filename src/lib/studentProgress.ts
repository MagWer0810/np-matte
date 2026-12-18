import type { CourseName, MathTask } from '../types';
import { getTaskSubtopic } from './subtopicClassifier';
import {
  fetchRemoteStudentProgress,
  saveRemoteStudentProgress,
} from './supabase';
import {
  EXAM_HISTORY_UPDATED_EVENT,
  getAllExamHistory,
  type ExamHistoryEntry,
} from './examHistory';

export type TaskProgressStatus = 'done' | 'review';
export type ProgressFilter = 'ALL' | 'UNSOLVED' | 'DONE' | 'REVIEW';

export interface SubtopicWeakness {
  subtopic: string;
  topic: string;
  total: number;
  done: number;
  review: number;
  unsolved: number;
  completionPct: number;
  reason: string;
}

export interface DailyStudyLog {
  goal: number;
  countsByDate: Record<string, number>;
}

const PROGRESS_STORAGE_KEY = 'np_ma_student_progress_v1';
const STUDY_CODE_STORAGE_KEY = 'np_ma_study_code_v1';
const DAILY_LOG_STORAGE_KEY = 'np_ma_daily_study_log_v1';
const EXAM_HISTORY_STORAGE_KEY = 'np_ma_exam_history_v1';

export const PROGRESS_UPDATED_EVENT = 'np_ma_progress_updated';
export const STUDY_CODE_UPDATED_EVENT = 'np_ma_study_code_updated';
export const DAILY_LOG_UPDATED_EVENT = 'np_ma_daily_log_updated';

// Tecken utan förväxlingsrisk (inga 0/O eller 1/I/L)
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let pendingPushTimer: number | null = null;
let isPushing = false;
let isApplyingRemoteSync = false;
let inFlightLinkCode: string | null = null;
let inFlightLinkPromise: Promise<{ code: string; totalCount: number }> | null =
  null;

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeStudyCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
}

export function generateRandomStudyCode(): string {
  let code = '';
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    return code;
  }

  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function getActiveStudyCode(): string | null {
  try {
    const raw = localStorage.getItem(STUDY_CODE_STORAGE_KEY);
    if (!raw) return null;
    const normalized = normalizeStudyCode(raw);
    return normalized.length === 6 ? normalized : null;
  } catch {
    return null;
  }
}

function setActiveStudyCodeStorage(code: string | null): void {
  try {
    if (!code) {
      localStorage.removeItem(STUDY_CODE_STORAGE_KEY);
    } else {
      localStorage.setItem(STUDY_CODE_STORAGE_KEY, normalizeStudyCode(code));
    }
    window.dispatchEvent(new Event(STUDY_CODE_UPDATED_EVENT));
  } catch {
    // Ignorera lagringsfel
  }
}

export function getDailyStudyLog(): DailyStudyLog {
  try {
    const raw = localStorage.getItem(DAILY_LOG_STORAGE_KEY);
    if (!raw) return { goal: 5, countsByDate: {} };
    const parsed = JSON.parse(raw);
    return {
      goal: Math.max(1, Math.min(50, Number(parsed?.goal) || 5)),
      countsByDate:
        parsed?.countsByDate && typeof parsed.countsByDate === 'object'
          ? parsed.countsByDate
          : {},
    };
  } catch {
    return { goal: 5, countsByDate: {} };
  }
}

export function saveDailyStudyLog(log: DailyStudyLog): void {
  try {
    const normalized: DailyStudyLog = {
      goal: Math.max(1, Math.min(50, Number(log.goal) || 5)),
      countsByDate: log.countsByDate ?? {},
    };
    localStorage.setItem(DAILY_LOG_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new Event(DAILY_LOG_UPDATED_EVENT));
    scheduleRemotePush();
  } catch {
    // Ignorera lagringsfel
  }
}

export function updateDailyStudyGoal(newGoal: number): DailyStudyLog {
  const current = getDailyStudyLog();
  const next: DailyStudyLog = {
    ...current,
    goal: Math.max(1, Math.min(50, Number(newGoal) || 5)),
  };
  saveDailyStudyLog(next);
  return next;
}

export function incrementTodayStudyCount(delta = 1): DailyStudyLog {
  const current = getDailyStudyLog();
  const todayKey = getTodayDateKey();
  const nextCount = Math.max(0, (current.countsByDate[todayKey] ?? 0) + delta);
  const next: DailyStudyLog = {
    ...current,
    countsByDate: {
      ...current.countsByDate,
      [todayKey]: nextCount,
    },
  };
  saveDailyStudyLog(next);
  return next;
}

function sanitizeRemoteExamHistory(
  raw: unknown[] | undefined
): ExamHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is ExamHistoryEntry => {
      if (!item || typeof item !== 'object') return false;
      const e = item as Partial<ExamHistoryEntry>;
      return (
        typeof e.id === 'string' &&
        typeof e.completedAt === 'string' &&
        typeof e.course === 'string' &&
        typeof e.title === 'string' &&
        typeof e.grade === 'string'
      );
    })
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .slice(0, 100);
}

function mergeTaskProgressMaps(
  remoteTasks: Record<string, TaskProgressStatus> | undefined,
  localTasks: Record<string, TaskProgressStatus>
): Record<string, TaskProgressStatus> {
  const merged: Record<string, TaskProgressStatus> = {
    ...(remoteTasks ?? {}),
  };
  for (const [taskId, localStatus] of Object.entries(localTasks)) {
    const remoteStatus = merged[taskId];
    if (remoteStatus === 'done' || localStatus === 'done') {
      merged[taskId] = 'done';
    } else if (localStatus === 'review' || remoteStatus === 'review') {
      merged[taskId] = 'review';
    }
  }
  return merged;
}

function mergeDailyLogs(
  remote: DailyStudyLog | undefined,
  local: DailyStudyLog
): DailyStudyLog {
  if (!remote) return local;

  const hasLocalActivity =
    local.goal !== 5 || Object.keys(local.countsByDate).length > 0;
  const resolvedGoal = hasLocalActivity ? local.goal : remote.goal;

  const allDates = new Set([
    ...Object.keys(remote.countsByDate ?? {}),
    ...Object.keys(local.countsByDate ?? {}),
  ]);
  const mergedCounts: Record<string, number> = {};
  for (const dateKey of allDates) {
    const rVal = Number(remote.countsByDate?.[dateKey]) || 0;
    const lVal = Number(local.countsByDate?.[dateKey]) || 0;
    const best = Math.max(rVal, lVal);
    if (best > 0) {
      mergedCounts[dateKey] = best;
    }
  }

  return {
    goal: resolvedGoal,
    countsByDate: mergedCounts,
  };
}

function mergeExamHistories(
  remoteList: ExamHistoryEntry[],
  localList: ExamHistoryEntry[]
): ExamHistoryEntry[] {
  const byId = new Map<string, ExamHistoryEntry>();
  for (const item of remoteList) {
    byId.set(item.id, item);
  }
  for (const item of localList) {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
    } else {
      const existingPts =
        existing.earnedE + existing.earnedC + existing.earnedA;
      const localPts = item.earnedE + item.earnedC + item.earnedA;
      if (localPts >= existingPts) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .slice(0, 100);
}

function buildCurrentSyncPayload() {
  return {
    tasks: getAllTaskProgress(),
    dailyLog: getDailyStudyLog(),
    examHistory: getAllExamHistory(),
  };
}

function scheduleRemotePush(): void {
  if (isApplyingRemoteSync) return;
  const code = getActiveStudyCode();
  if (!code || typeof window === 'undefined') return;

  if (pendingPushTimer !== null) {
    window.clearTimeout(pendingPushTimer);
  }

  pendingPushTimer = window.setTimeout(async () => {
    pendingPushTimer = null;
    const latestCode = getActiveStudyCode();
    if (!latestCode) return;

    isPushing = true;
    try {
      await saveRemoteStudentProgress(latestCode, buildCurrentSyncPayload());
    } catch {
      // Ignorera tillfälliga nätverksfel; nästa synk tar med lokal status
    } finally {
      isPushing = false;
    }
  }, 550);
}

if (typeof window !== 'undefined') {
  window.addEventListener(EXAM_HISTORY_UPDATED_EVENT, () => {
    if (!isApplyingRemoteSync) {
      scheduleRemotePush();
    }
  });
}

export function getAllTaskProgress(): Record<string, TaskProgressStatus> {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, TaskProgressStatus>;
  } catch {
    return {};
  }
}

export function getTaskProgress(taskId: string): TaskProgressStatus | null {
  const all = getAllTaskProgress();
  return all[taskId] ?? null;
}

export function setTaskProgress(
  taskId: string,
  status: TaskProgressStatus | null
): void {
  try {
    const all = getAllTaskProgress();
    const prevStatus = all[taskId] ?? null;

    if (status === null) {
      delete all[taskId];
    } else {
      all[taskId] = status;
    }
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(PROGRESS_UPDATED_EVENT));

    if (prevStatus !== 'done' && status === 'done') {
      incrementTodayStudyCount(1);
    } else {
      scheduleRemotePush();
    }
  } catch {
    // Ignorera lagringsfel (t.ex. privat surfläge med fullt minne)
  }
}

export function clearCourseTaskProgress(taskIds: string[]): void {
  try {
    const all = getAllTaskProgress();
    for (const id of taskIds) {
      delete all[id];
    }
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(PROGRESS_UPDATED_EVENT));
    scheduleRemotePush();
  } catch {
    // Ignorera lagringsfel
  }
}

/**
 * Identifierar de 2–3 svagaste momenten i en kurs baserat på repetitionsmarkeringar
 * och lägst andel avklarade uppgifter.
 */
export function getCourseWeaknesses(
  tasks: MathTask[],
  progressMap?: Record<string, TaskProgressStatus>,
  maxCount = 3,
  activeCourse?: CourseName
): SubtopicWeakness[] {
  if (tasks.length === 0) return [];
  const progress = progressMap ?? getAllTaskProgress();

  const hasAnyActivity = tasks.some(
    (t) => progress[t.id] === 'done' || progress[t.id] === 'review'
  );
  if (!hasAnyActivity) return [];

  const grouped = new Map<
    string,
    {
      subtopic: string;
      topic: string;
      total: number;
      done: number;
      review: number;
    }
  >();

  for (const task of tasks) {
    const sub = getTaskSubtopic(task, activeCourse) || task.topic;
    const existing = grouped.get(sub) ?? {
      subtopic: sub,
      topic: task.topic,
      total: 0,
      done: 0,
      review: 0,
    };

    existing.total++;
    const st = progress[task.id];
    if (st === 'done') existing.done++;
    else if (st === 'review') existing.review++;

    grouped.set(sub, existing);
  }

  const candidates: SubtopicWeakness[] = [];
  for (const item of grouped.values()) {
    const unsolved = Math.max(0, item.total - item.done);
    if (unsolved === 0 && item.review === 0) continue;

    const completionPct =
      item.total > 0 ? Math.round((item.done / item.total) * 100) : 0;

    let reason = '';
    if (item.review > 0 && item.done === 0) {
      reason = `${item.review} markerad${item.review > 1 ? 'e' : ''} för repetition · 0/${item.total} klara`;
    } else if (item.review > 0) {
      reason = `${item.review} att repetera · ${completionPct}% klara (${item.done}/${item.total})`;
    } else {
      reason = `${item.done} av ${item.total} klara (${completionPct}%)`;
    }

    candidates.push({
      subtopic: item.subtopic,
      topic: item.topic,
      total: item.total,
      done: item.done,
      review: item.review,
      unsolved,
      completionPct,
      reason,
    });
  }

  candidates.sort((a, b) => {
    if (b.review !== a.review) return b.review - a.review;
    if (a.completionPct !== b.completionPct) {
      return a.completionPct - b.completionPct;
    }
    return b.unsolved - a.unsolved;
  });

  return candidates.slice(0, maxCount);
}

/**
 * Skapar en ny 6-ställig anonym studiekod och laddar upp enhetens nuvarande framsteg,
 * dagliga mål, streak och provhistorik.
 */
export async function createAndLinkStudyCode(): Promise<string> {
  let candidate = generateRandomStudyCode();

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await fetchRemoteStudentProgress(candidate);
    if (existing === null) break;
    candidate = generateRandomStudyCode();
  }

  await saveRemoteStudentProgress(candidate, buildCurrentSyncPayload());
  setActiveStudyCodeStorage(candidate);
  return candidate;
}

/**
 * Kopplar enheten till en befintlig studiekod och slår ihop lokala + molnlagrade framsteg,
 * dagligt mål/streak samt provhistorik.
 */
export async function linkExistingStudyCode(
  rawCode: string,
  options?: { allowCreateIfMissing?: boolean }
): Promise<{ code: string; totalCount: number }> {
  const code = normalizeStudyCode(rawCode);
  if (code.length !== 6) {
    throw new Error('Ange en studiekod med exakt 6 tecken.');
  }

  if (inFlightLinkPromise && inFlightLinkCode === code) {
    return inFlightLinkPromise;
  }

  const runLink = async (): Promise<{ code: string; totalCount: number }> => {
    // Spara koden direkt vid QR-/URL-koppling så UI aldrig ber om koden under tiden molnet svarar
    if (options?.allowCreateIfMissing) {
      setActiveStudyCodeStorage(code);
    }

    const remote = await fetchRemoteStudentProgress(code);
    if (remote === null && !options?.allowCreateIfMissing) {
      throw new Error(
        'Hittade ingen studiekod som matchar. Kontrollera att du skrivit rätt 6 tecken.'
      );
    }

    const localTasks = getAllTaskProgress();
    const mergedTasks = mergeTaskProgressMaps(remote?.tasks, localTasks);

    const localLog = getDailyStudyLog();
    const mergedLog = mergeDailyLogs(remote?.dailyLog, localLog);

    const remoteHistory = sanitizeRemoteExamHistory(remote?.examHistory);
    const localHistory = getAllExamHistory();
    const mergedHistory = mergeExamHistories(remoteHistory, localHistory);

    isApplyingRemoteSync = true;
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(mergedTasks));
      localStorage.setItem(DAILY_LOG_STORAGE_KEY, JSON.stringify(mergedLog));
      localStorage.setItem(
        EXAM_HISTORY_STORAGE_KEY,
        JSON.stringify(mergedHistory)
      );
      setActiveStudyCodeStorage(code);
      window.dispatchEvent(new Event(PROGRESS_UPDATED_EVENT));
      window.dispatchEvent(new Event(DAILY_LOG_UPDATED_EVENT));
      window.dispatchEvent(new Event(EXAM_HISTORY_UPDATED_EVENT));
    } finally {
      isApplyingRemoteSync = false;
    }

    await saveRemoteStudentProgress(code, {
      tasks: mergedTasks,
      dailyLog: mergedLog,
      examHistory: mergedHistory,
    });

    return {
      code,
      totalCount: Object.keys(mergedTasks).length,
    };
  };

  inFlightLinkCode = code;
  inFlightLinkPromise = runLink().finally(() => {
    if (inFlightLinkCode === code) {
      inFlightLinkCode = null;
      inFlightLinkPromise = null;
    }
  });

  return inFlightLinkPromise;
}

/**
 * Synkar (hämtar och slår ihop åt båda håll) framsteg, dagligt mål och provhistorik med molnet.
 */
export async function syncNowWithStudyCode(): Promise<boolean> {
  const code = getActiveStudyCode();
  if (!code) return false;
  if (pendingPushTimer !== null || isPushing) return true;

  const remote = await fetchRemoteStudentProgress(code);
  const localTasks = getAllTaskProgress();
  const localLog = getDailyStudyLog();
  const localHistory = getAllExamHistory();

  if (remote === null) {
    await saveRemoteStudentProgress(code, {
      tasks: localTasks,
      dailyLog: localLog,
      examHistory: localHistory,
    });
    return true;
  }

  const remoteHistory = sanitizeRemoteExamHistory(remote.examHistory);
  const mergedTasks = mergeTaskProgressMaps(remote.tasks, localTasks);
  const mergedLog = mergeDailyLogs(remote.dailyLog, localLog);
  const mergedHistory = mergeExamHistories(remoteHistory, localHistory);

  const localTasksChanged =
    JSON.stringify(localTasks) !== JSON.stringify(mergedTasks);
  const localLogChanged =
    JSON.stringify(localLog) !== JSON.stringify(mergedLog);
  const localHistoryChanged =
    JSON.stringify(localHistory) !== JSON.stringify(mergedHistory);

  const remoteNeedsPush =
    JSON.stringify(remote.tasks ?? {}) !== JSON.stringify(mergedTasks) ||
    JSON.stringify(remote.dailyLog ?? {}) !== JSON.stringify(mergedLog) ||
    JSON.stringify(remoteHistory) !== JSON.stringify(mergedHistory);

  if (localTasksChanged || localLogChanged || localHistoryChanged) {
    isApplyingRemoteSync = true;
    try {
      if (localTasksChanged) {
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(mergedTasks));
        window.dispatchEvent(new Event(PROGRESS_UPDATED_EVENT));
      }
      if (localLogChanged) {
        localStorage.setItem(DAILY_LOG_STORAGE_KEY, JSON.stringify(mergedLog));
        window.dispatchEvent(new Event(DAILY_LOG_UPDATED_EVENT));
      }
      if (localHistoryChanged) {
        localStorage.setItem(
          EXAM_HISTORY_STORAGE_KEY,
          JSON.stringify(mergedHistory)
        );
        window.dispatchEvent(new Event(EXAM_HISTORY_UPDATED_EVENT));
      }
    } finally {
      isApplyingRemoteSync = false;
    }
  }

  if (remoteNeedsPush) {
    await saveRemoteStudentProgress(code, {
      tasks: mergedTasks,
      dailyLog: mergedLog,
      examHistory: mergedHistory,
    });
  }

  return true;
}

export function unlinkStudyCode(): void {
  if (pendingPushTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingPushTimer);
    pendingPushTimer = null;
  }
  setActiveStudyCodeStorage(null);
}