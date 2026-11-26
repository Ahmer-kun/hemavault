import { apiOrigin } from '../env';
import type { Envelope } from './types';

export const AUTH_UNAUTHORIZED_EVENT = 'hemavault:unauthorized';

const CSRF_HEADER = 'X-CSRF-Token';
const DEFAULT_TIMEOUT_MS = 20_000;
const REPORT_TIMEOUT_MS = 60_000;

let csrfTokenInMemory: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfTokenInMemory = token;
}

export function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function getCsrfToken(): string | null {
  return csrfTokenInMemory ?? readCookie('blood_ops_csrf');
}

export interface ApiErrorBody {
  code?: unknown;
  message?: unknown;
  details?: unknown;
  requestId?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  readonly requestId: string | null;

  constructor(input: {
    status: number;
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId?: string | null;
  }) {
    super(input.message);
    this.name = 'ApiError';
    this.status = input.status;
    this.code = input.code;
    this.details = input.details ?? {};
    this.requestId = input.requestId ?? null;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isValidation(): boolean {
    return this.status === 400 || this.status === 422;
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  timeoutMs?: number;
  suppressAuthEvent?: boolean;
  headers?: Record<string, string>;
}

export interface DownloadResult {
  blob: Blob;
  fileName: string;
  rowCount: number | null;
}

function buildQuery(query: RequestOptions['query']): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

function requestUrl(path: string, query?: RequestOptions['query']): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${apiOrigin}/api/v1${normalized}${buildQuery(query)}`;
}

function dispatchUnauthorized(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
}

export async function parseErrorResponse(res: Response): Promise<ApiError> {
  let payload: { error?: ApiErrorBody } | null = null;
  try {
    payload = (await res.json()) as { error?: ApiErrorBody };
  } catch {
    payload = null;
  }
  const error = payload?.error;
  const code = typeof error?.code === 'string' ? error.code : `HTTP_${res.status}`;
  const message =
    typeof error?.message === 'string' && error.message.trim().length > 0
      ? error.message
      : `The request failed with status ${res.status}.`;
  const details =
    error?.details && typeof error.details === 'object' && !Array.isArray(error.details)
      ? (error.details as Record<string, unknown>)
      : {};
  const requestId = typeof error?.requestId === 'string' ? error.requestId : null;
  return new ApiError({ status: res.status, code, message, details, requestId });
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };
  const isMutation = method !== 'GET';
  if (isMutation) {
    const csrf = getCsrfToken();
    if (csrf) headers[CSRF_HEADER] = csrf;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onAbort, { once: true });
  }

  let res: Response;
  try {
    res = await fetch(requestUrl(path, options.query), {
      method,
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (cause) {
    const aborted = cause instanceof DOMException && cause.name === 'AbortError';
    throw new ApiError({
      status: 0,
      code: aborted ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
      message: aborted
        ? 'The request took too long. Check your connection and try again.'
        : 'The service could not be reached. Check your connection and try again.',
    });
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onAbort);
  }

  if (!res.ok) {
    const error = await parseErrorResponse(res);
    if (error.isUnauthorized && !options.suppressAuthEvent) dispatchUnauthorized();
    throw error;
  }

  if (res.status === 204) return undefined as T;

  const payload = (await res.json()) as Envelope<T> | T;
  if (payload && typeof payload === 'object' && 'data' in payload && 'meta' in payload) {
    return (payload as Envelope<T>).data;
  }
  return payload as T;
}

export async function apiDownload(
  path: string,
  query: Record<string, string | number | boolean | null | undefined>,
): Promise<DownloadResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(requestUrl(path, query), {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'text/csv' },
      signal: controller.signal,
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'The export could not be downloaded. Check your connection and try again.',
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    const error = await parseErrorResponse(res);
    if (error.isUnauthorized) dispatchUnauthorized();
    throw error;
  }

  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const rawCount = res.headers.get('X-Report-Row-Count');
  const parsedCount = rawCount === null ? null : Number.parseInt(rawCount, 10);
  return {
    blob: await res.blob(),
    fileName: match?.[1] ?? 'report.csv',
    rowCount: parsedCount !== null && Number.isFinite(parsedCount) ? parsedCount : null,
  };
}

/**
 * Extracts field-level messages from a structured API error. The backend shape is
 * not guaranteed beyond `{ code, message, details }`, so this remains defensive.
 */
export function fieldErrorsFrom(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const result: Record<string, string> = {};
  const details = error.details;
  for (const [key, value] of Object.entries(details)) {
    if (key === 'message' || key === 'error' || key === 'statusCode') continue;
    if (typeof value === 'string') result[key] = value;
    else if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
      result[key] = value.join(' ');
    }
  }
  const nested = details.message;
  if (Object.keys(result).length === 0 && Array.isArray(nested)) {
    const messages = nested.filter((item): item is string => typeof item === 'string');
    if (messages.length > 0) result._form = messages.join(' ');
  } else if (Object.keys(result).length === 0 && typeof nested === 'string') {
    result._form = nested;
  }
  return result;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'CSRF_VIOLATION') {
      return 'Your security token is no longer valid. Reload the page and sign in again.';
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
