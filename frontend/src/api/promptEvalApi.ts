import { apiRequest } from './client';
import type {
  EvaluationCatalogResponse,
  EvaluationRun,
  HumanReviewSubmitRequest,
  PromptComparisonResponse,
  PromptRunResponse,
  PromptStrategyInfo,
} from '../types/promptsEval';
import type { DifficultyLevel, PromptStrategyId } from '../types/study';

export const promptEvalApi = {
  getStrategies(): Promise<PromptStrategyInfo[]> {
    return apiRequest<PromptStrategyInfo[]>('/api/prompts/strategies', { method: 'GET' });
  },

  runStrategy(payload: {
    text: string;
    difficulty: DifficultyLevel;
    strategy: PromptStrategyId;
  }): Promise<PromptRunResponse> {
    return apiRequest<PromptRunResponse>('/api/prompts/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  compareBasicVsClear(payload: {
    text: string;
    difficulty: DifficultyLevel;
  }): Promise<PromptComparisonResponse> {
    return apiRequest<PromptComparisonResponse>('/api/prompts/compare', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getEvaluationCatalog(): Promise<EvaluationCatalogResponse> {
    return apiRequest<EvaluationCatalogResponse>('/api/evaluation/subjects', { method: 'GET' });
  },

  getEvaluationRuns(): Promise<EvaluationRun[]> {
    return apiRequest<EvaluationRun[]>('/api/evaluation/runs', { method: 'GET' });
  },

  runEvaluation(payload: {
    difficulty: DifficultyLevel;
    subject_ids?: string[];
  }): Promise<EvaluationRun> {
    return apiRequest<EvaluationRun>('/api/evaluation/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitHumanReview(runId: string, payload: HumanReviewSubmitRequest): Promise<EvaluationRun> {
    return apiRequest<EvaluationRun>(`/api/evaluation/runs/${encodeURIComponent(runId)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
