const ASK_TEACHER_STORAGE_KEY = 'np_ma_ask_teacher_ids_v1';
export const ASK_TEACHER_UPDATED_EVENT = 'np-ma-ask-teacher-updated';

export function getAskTeacherIds(): string[] {
  try {
    const raw = localStorage.getItem(ASK_TEACHER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function isMarkedAskTeacher(taskId: string): boolean {
  return getAskTeacherIds().includes(taskId);
}

export function toggleAskTeacher(taskId: string): boolean {
  const current = getAskTeacherIds();
  const exists = current.includes(taskId);
  const next = exists
    ? current.filter((id) => id !== taskId)
    : [taskId, ...current];

  try {
    localStorage.setItem(ASK_TEACHER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignorera lagringsfel
  }

  window.dispatchEvent(new Event(ASK_TEACHER_UPDATED_EVENT));
  return !exists;
}

export function removeAskTeacher(taskId: string): void {
  const next = getAskTeacherIds().filter((id) => id !== taskId);
  try {
    localStorage.setItem(ASK_TEACHER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignorera lagringsfel
  }
  window.dispatchEvent(new Event(ASK_TEACHER_UPDATED_EVENT));
}

export function clearAskTeacher(): void {
  try {
    localStorage.removeItem(ASK_TEACHER_STORAGE_KEY);
  } catch {
    // Ignorera lagringsfel
  }
  window.dispatchEvent(new Event(ASK_TEACHER_UPDATED_EVENT));
}