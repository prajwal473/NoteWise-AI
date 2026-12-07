import { apiRequest } from './client';
import type {
  DifficultyLevel,
  Flashcard,
  HealthResponse,
  IngestResponse,
  QuizGenerateResponse,
  QuizGradeResponse,
  QuizQuestion,
  RegenerateSectionRequest,
  RegenerateSectionResponse,
  StudyGenerateRequest,
  StudyGenerateResponse,
} from '../types/study';

export const studyApi = {
  getHealth(): Promise<HealthResponse> {
    return apiRequest<HealthResponse>('/api/health', { method: 'GET' });
  },

  extractNotes(params: { file?: File; text?: string }): Promise<IngestResponse> {
    const formData = new FormData();
    if (params.file) {
      formData.append('file', params.file);
    } else if (params.text !== undefined) {
      formData.append('text', params.text);
    }
    return apiRequest<IngestResponse>('/api/ingest/extract', {
      method: 'POST',
      body: formData,
    });
  },

  generateStudyPack(payload: StudyGenerateRequest): Promise<StudyGenerateResponse> {
    return apiRequest<StudyGenerateResponse>('/api/study/generate', {
      method: 'POST',
      body: JSON.stringify({
        prompt_strategy: 'clear',
        ...payload,
      }),
    });
  },

  regenerateSection(payload: RegenerateSectionRequest): Promise<RegenerateSectionResponse> {
    return apiRequest<RegenerateSectionResponse>('/api/study/regenerate-section', {
      method: 'POST',
      body: JSON.stringify({
        prompt_strategy: 'clear',
        ...payload,
      }),
    });
  },

  generateQuiz(payload: {
    text: string;
    difficulty: DifficultyLevel;
    num_questions?: number;
    flashcards?: Flashcard[];
  }): Promise<QuizGenerateResponse> {
    return apiRequest<QuizGenerateResponse>('/api/quiz/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  gradeQuiz(payload: {
    questions: QuizQuestion[];
    answers: Record<string, number>;
  }): Promise<QuizGradeResponse> {
    return apiRequest<QuizGradeResponse>('/api/quiz/grade', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
