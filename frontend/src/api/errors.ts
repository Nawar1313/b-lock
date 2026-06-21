import { AxiosError } from 'axios';

/**
 * Extract a human-readable error string from any thrown value, preferring
 * the API's `{ "error": "..." }` shape, falling back to generic messages.
 * Used by toast.error() in mutation onError handlers.
 */
export function apiError(e: unknown, fallback = 'حدث خطأ غير متوقع'): string {
  if (e instanceof AxiosError) {
    const data = e.response?.data as { error?: string; message?: string } | undefined;
    return data?.error || data?.message || e.message || fallback;
  }
  if (e instanceof Error) return e.message || fallback;
  return fallback;
}
