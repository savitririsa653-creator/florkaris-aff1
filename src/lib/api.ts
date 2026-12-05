import { handleLocalRequest } from './localBackend';
import { handleSupabaseRequest, isSupabaseConfigured } from './supabaseBackend';

export type StorageBackendMode = 'server' | 'supabase' | 'local';

const STATIC_FALLBACK_KEY = 'florkaris_use_local_fallback';

let detectedLocalFallback = false;

try {
  if (typeof window !== 'undefined' && window.sessionStorage.getItem(STATIC_FALLBACK_KEY) === '1') {
    detectedLocalFallback = true;
  }
} catch {
  // ignore sessionStorage access errors
}

export function getStorageMode(): StorageBackendMode {
  if (isSupabaseConfigured()) return 'supabase';
  if (detectedLocalFallback) return 'local';
  return 'server';
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function wrapLocalError(err: unknown): never {
  if (err && typeof err === 'object' && '__localError' in err) {
    const e = err as unknown as { message: string; status: number; data: Record<string, unknown> };
    throw new ApiError(e.message, e.status, e.data);
  }
  throw err;
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  if (isSupabaseConfigured()) {
    try {
      return await handleSupabaseRequest<T>(url, options);
    } catch (err) {
      wrapLocalError(err);
    }
  }

  if (detectedLocalFallback) {
    try {
      return await handleLocalRequest<T>(url, options);
    } catch (err) {
      wrapLocalError(err);
    }
  }

  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();

  // If deployed to static hosting (e.g. Vercel without server.ts or Supabase env vars),
  // /api/* returns 404 NOT_FOUND or HTML fallback instead of JSON.
  const isStaticHostMissingApi =
    url.startsWith('/api/') &&
    (res.status === 404 || !contentType.includes('application/json'));

  if (isStaticHostMissingApi) {
    detectedLocalFallback = true;
    try {
      window.sessionStorage.setItem(STATIC_FALLBACK_KEY, '1');
    } catch {
      // ignore
    }
    try {
      return await handleLocalRequest<T>(url, options);
    } catch (err) {
      wrapLocalError(err);
    }
  }

  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { error: text };
    }
  }

  if (!res.ok) {
    throw new ApiError(
      String(parsed.error || `Request failed (${res.status})`),
      res.status,
      parsed
    );
  }

  return parsed as T;
}

export function sanitizeExternalUrl(raw: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getLocalWibToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}
