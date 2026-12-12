import type { CourseName } from '../types';

export type ExamGrade = 'F' | 'E' | 'D' | 'C' | 'B' | 'A';

export interface ExamHistoryEntry {
  id: string;
  completedAt: string;
  course: CourseName;
  title: string;
  earnedE: number;
  earnedC: number;
  earnedA: number;
  maxE: number;
  maxC: number;
  maxA: number;
  grade: ExamGrade;
  taskCount: number;
  durationMinutes?: number;
}

export type NewExamHistoryInput = Omit<
  ExamHistoryEntry,
  'id' | 'completedAt'
> & {
  id?: string;
  completedAt?: string;
};

const EXAM_HISTORY_STORAGE_KEY = 'np_ma_exam_history_v1';
export const EXAM_HISTORY_UPDATED_EVENT = 'np_ma_exam_history_updated';

function createEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `exam_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getAllExamHistory(): ExamHistoryEntry[] {
  try {
    const raw = localStorage.getItem(EXAM_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as ExamHistoryEntry[]).sort((a, b) =>
      b.completedAt.localeCompare(a.completedAt)
    );
  } catch {
    return [];
  }
}

export function getCourseExamHistory(course: CourseName): ExamHistoryEntry[] {
  return getAllExamHistory().filter((entry) => entry.course === course);
}

export function addExamHistoryEntry(
  input: NewExamHistoryInput
): ExamHistoryEntry {
  const entry: ExamHistoryEntry = {
    ...input,
    id: input.id ?? createEntryId(),
    completedAt: input.completedAt ?? new Date().toISOString(),
  };

  try {
    const existing = getAllExamHistory();
    const withoutDuplicate = existing.filter((item) => item.id !== entry.id);
    const updated = [entry, ...withoutDuplicate].slice(0, 100);
    localStorage.setItem(EXAM_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(EXAM_HISTORY_UPDATED_EVENT));
  } catch {
    // Ignorera lagringsfel (t.ex. privat surfläge)
  }

  return entry;
}

export function removeExamHistoryEntry(id: string): void {
  try {
    const existing = getAllExamHistory();
    const updated = existing.filter((entry) => entry.id !== id);
    localStorage.setItem(EXAM_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(EXAM_HISTORY_UPDATED_EVENT));
  } catch {
    // Ignorera lagringsfel
  }
}

export function clearCourseExamHistory(course: CourseName): void {
  try {
    const existing = getAllExamHistory();
    const updated = existing.filter((entry) => entry.course !== course);
    localStorage.setItem(EXAM_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(EXAM_HISTORY_UPDATED_EVENT));
  } catch {
    // Ignorera lagringsfel
  }
}