import type { ApiErrorPayload } from '../types/study';

const DEFAULT_API_BASE_URL = 'http://localhost:8000';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  const base = (configured || DEFAULT_API_BASE_URL).trim();
  return base.replace(/\/+$/, '');
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly errorCode: string;
  public readonly details: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    errorCode = 'API_ERROR',
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.details = details;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;

  const headers = new Headers(init.headers);
  if (!isFormData && init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError(
      'Unable to reach the NoteWise AI backend server. Ensure FastAPI is running and reachable.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (!response.ok) {
    if (isJson) {
      const payload = (await response.json()) as Partial<ApiErrorPayload>;
      throw new ApiError(
        payload.message || `Request failed with status ${response.status}.`,
        response.status,
        payload.error_code || 'API_ERROR',
        payload.details || {}
      );
    }
    throw new ApiError(`Request failed with status ${response.status}.`, response.status, 'HTTP_ERROR');
  }

  return (await response.json()) as T;
}
