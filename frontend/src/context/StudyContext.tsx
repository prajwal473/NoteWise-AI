import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { studyApi } from '../api/studyApi';
import type {
  DifficultyLevel,
  HealthResponse,
  RegenerateSectionResponse,
  SourceType,
  StudyGenerateResponse,
  StudySession,
} from '../types/study';
import { createSessionId, loadSessions, persistSessions } from '../utils/storage';

interface StudyContextValue {
  sessions: StudySession[];
  activeSession: StudySession | null;
  health: HealthResponse | null;
  healthError: string | null;
  saveNewSession: (params: {
    title: string;
    sourceType: SourceType;
    filename: string | null;
    sourceText: string;
    difficulty: DifficultyLevel;
    studyResponse: StudyGenerateResponse;
  }) => StudySession;
  selectSession: (id: string) => void;
  applySectionUpdate: (sessionId: string, update: RegenerateSectionResponse) => void;
  deleteSession: (id: string) => void;
  clearHistory: () => void;
}

const StudyContext = createContext<StudyContextValue | undefined>(undefined);

export function StudyProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<StudySession[]>(() => loadSessions());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const initial = loadSessions();
    return initial[0]?.id ?? null;
  });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    studyApi
      .getHealth()
      .then((res) => {
        if (active) {
          setHealth(res);
          setHealthError(null);
        }
      })
      .catch(() => {
        if (active) {
          setHealth(null);
          setHealthError('Backend offline');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    persistSessions(sessions);
  }, [sessions]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const saveNewSession = useCallback(
    (params: {
      title: string;
      sourceType: SourceType;
      filename: string | null;
      sourceText: string;
      difficulty: DifficultyLevel;
      studyResponse: StudyGenerateResponse;
    }): StudySession => {
      const now = new Date().toISOString();
      const newSession: StudySession = {
        id: createSessionId(),
        createdAt: now,
        updatedAt: now,
        title: params.title,
        sourceType: params.sourceType,
        filename: params.filename,
        sourceText: params.sourceText,
        difficulty: params.difficulty,
        studyResponse: params.studyResponse,
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newSession.id);
      return newSession;
    },
    []
  );

  const selectSession = useCallback((id: string) => {
    setActiveSessionId(id);
  }, []);

  const applySectionUpdate = useCallback((sessionId: string, update: RegenerateSectionResponse) => {
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== sessionId) return session;
        const currentPack = session.studyResponse.study_pack;
        const updatedPack = {
          ...currentPack,
          ...(update.simplified_notes ? { simplified_notes: update.simplified_notes } : {}),
          ...(update.key_terms ? { key_terms: update.key_terms } : {}),
          ...(update.flashcards ? { flashcards: update.flashcards } : {}),
          ...(update.five_line_summary ? { five_line_summary: update.five_line_summary } : {}),
        };
        return {
          ...session,
          updatedAt: new Date().toISOString(),
          studyResponse: {
            ...session.studyResponse,
            study_pack: updatedPack,
          },
        };
      })
    );
  }, []);

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setActiveSessionId((currentId) => (currentId === id ? (next[0]?.id ?? null) : currentId));
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setSessions([]);
    setActiveSessionId(null);
  }, []);

  const value = useMemo(
    () => ({
      sessions,
      activeSession,
      health,
      healthError,
      saveNewSession,
      selectSession,
      applySectionUpdate,
      deleteSession,
      clearHistory,
    }),
    [
      sessions,
      activeSession,
      health,
      healthError,
      saveNewSession,
      selectSession,
      applySectionUpdate,
      deleteSession,
      clearHistory,
    ]
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudy must be used within a StudyProvider.');
  }
  return ctx;
}
