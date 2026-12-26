// Shared helper for all staff Edge Function calls (create-staff,
// reset-staff-password, toggle-staff-status, delete-staff).
//
// Returns { ok: true, data } on success, or { ok: false, message } with a
// user-facing message mapped from the error type.
//
// Every message is intended to be shown in the existing toast (addToast).
// The caller is responsible for disabling the submit button while a request
// is in flight and for keeping the form open and filled in after a failure.
import { supabase } from './supabase';

export interface StaffFunctionResult<T = unknown> {
  ok: true;
  data: T;
}
export interface StaffFunctionError {
  ok: false;
  message: string;
}
export type StaffFunctionOutcome<T = unknown> = StaffFunctionResult<T> | StaffFunctionError;

// Timeout after which an in-flight staff function call is treated as stalled.
const STAFF_FUNCTION_TIMEOUT_MS = 20_000;

function isOnline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine !== false;
}

// Extract a readable message from an already-parsed JSON body.
function extractMessage(parsed: any): string {
  if (parsed == null) return 'Something went wrong on the server. Try again.';
  if (typeof parsed === 'string') return parsed;
  if (typeof parsed === 'object' && !Array.isArray(parsed)) {
    if (parsed.error) return String(parsed.error);
    if (parsed.message) return String(parsed.message);
    const asText = JSON.stringify(parsed);
    if (asText && asText !== '{}' && asText.length > 2) return asText;
  }
  return String(parsed);
}

// Parse a JSON string, returning the object or the raw string on failure.
function parseJsonOrString(s: string): any {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}

// Map a supabase-js FunctionsHttpError (non-2xx) to a user-facing message.
// Reads error.context.json() and shows its "error" text.
async function mapInvokeError(error: any): Promise<string> {
  // FunctionsHttpError carries the response body in error.context (object or
  // raw string), plus error.message / error.status.
  const context = error?.context;

  if (context != null) {
    if (typeof context.json === 'function') {
      try {
        const parsed = await context.json();
        return extractMessage(parsed);
      } catch {
        /* fall through to string handling */
      }
    }

    if (typeof context === 'string') {
      return extractMessage(parseJsonOrString(context));
    }

    if (typeof context === 'object' && !Array.isArray(context)) {
      return extractMessage(context);
    }
  }

  // No usable context — fall back to the generic message, but never expose a
  // raw stack or internal detail.
  if (error?.message) {
    const msg = String(error.message);
    if (msg.includes('non-2xx') || msg.includes('Edge Function')) {
      return 'Something went wrong on the server. Try again.';
    }
    return msg;
  }

  return 'Something went wrong on the server. Try again.';
}

export async function invokeStaffFunction<T = unknown>(
  name: string,
  body: unknown,
): Promise<StaffFunctionOutcome<T>> {
  if (!isOnline()) {
    return { ok: false, message: "Can't reach the server. Check your internet connection and try again." };
  }

  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    controller = new AbortController();
    timer = setTimeout(() => controller?.abort(), STAFF_FUNCTION_TIMEOUT_MS);

    const result = await supabase.functions.invoke(name, {
      body: body as Record<string, unknown>,
      signal: controller?.signal,
    }) as { data: unknown; error: unknown };

    const { data, error } = result;

    if (!error) {
      return { ok: true, data: data as T };
    }

    return { ok: false, message: await mapInvokeError(error) };
  } catch (err: any) {
    const name_ = err?.name || '';
    const message = err?.message || String(err);

    // Abort / timeout → 20s stalled message.
    if (name_ === 'AbortError' || message === 'STAFF_FUNCTION_TIMEOUT' || message.includes('failed to fetch')) {
      return {
        ok: false,
        message: "Can't reach the server. Check your internet connection and try again.",
      };
    }

    // Supabase FunctionsRelayError surfaces as a distinct error name.
    if (name_ === 'FunctionsRelayError' || message.includes('RelayError')) {
      return {
        ok: false,
        message: 'The server is temporarily unavailable. Try again in a moment.',
      };
    }

    // If offline, surface the network message.
    if (!isOnline()) {
      return {
        ok: false,
        message: "Can't reach the server. Check your internet connection and try again.",
      };
    }

    return { ok: false, message: "Something went wrong on the server. Try again." };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
