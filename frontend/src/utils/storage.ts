import type { StudySession } from '../types/study';

const STORAGE_KEY = 'notewise_study_sessions_v1';
const MAX_SESSIONS = 25;

export function loadSessions(): StudySession[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StudySession =>
        Boolean(item && typeof item.id === 'string' && item.studyResponse?.study_pack)
    );
  } catch {
    return [];
  }
}

export function persistSessions(sessions: StudySession[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS)));
  } catch {
    // Ignore storage quota errors gracefully so in-memory study state keeps working.
  }
}

export function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
