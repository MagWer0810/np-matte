import type { MathTask } from '../types';
import {
  fetchSharedTasks,
  insertSharedTasks,
  deleteSharedTask,
  type TeacherAuthInfo,
} from './supabase';
import { normalizeTask } from './taskParser';

const CACHE_KEY = 'np_ma_shared_tasks_cache_v1';
const LEGACY_LOCAL_KEY = 'np_ma_custom_tasks_v1';
const PIN_SESSION_KEY = 'np_ma_teacher_pin_v1';
const AUTH_SESSION_KEY = 'np_ma_teacher_auth_v1';
const GEMINI_KEY_STORAGE = 'np_ma_gemini_api_key_v1';

export function getCachedTasks(): MathTask[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed.map(normalizeTask) : [];
    const hasPin = Boolean(getStoredTeacherPin());
    return hasPin ? list : list.filter((t) => !t.isExamOnly);
  } catch {
    return [];
  }
}

export function setCachedTasks(tasks: MathTask[]): void {
  try {
    // Spara aldrig dolda provbanksuppgifter i webbläsarens lokala cache
    const publicOnly = tasks.map(normalizeTask).filter((t) => !t.isExamOnly);
    localStorage.setItem(CACHE_KEY, JSON.stringify(publicOnly));
  } catch {
    // Ignorera lagringsfel om kvot är full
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
    return {
      id: String(parsed.id || ''),
      teacherName: parsed.teacherName,
      role: parsed.role === 'admin' ? 'admin' : 'teacher',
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

export async function syncTasksFromCloud(teacherPin?: string): Promise<{
  tasks: MathTask[];
  online: boolean;
  error?: string;
}> {
  try {
    const activePin = (teacherPin ?? getStoredTeacherPin()).trim();
    const cloudTasks = (await fetchSharedTasks(activePin || undefined)).map(
      normalizeTask
    );
    setCachedTasks(cloudTasks);
    return { tasks: cloudTasks, online: true };
  } catch (err) {
    const cached = getCachedTasks();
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
  await insertSharedTasks(newTasks.map(normalizeTask), teacherPin);
  const updated = (await fetchSharedTasks(teacherPin)).map(normalizeTask);
  setCachedTasks(updated);
  return updated;
}

export async function removeTaskFromCloud(
  id: string,
  teacherPin: string
): Promise<MathTask[]> {
  await deleteSharedTask(id, teacherPin);
  const updated = (await fetchSharedTasks(teacherPin)).map(normalizeTask);
  setCachedTasks(updated);
  return updated;
}