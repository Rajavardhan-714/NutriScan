import { createClient } from './supabase';

let supabaseClient: ReturnType<typeof createClient> | null = null;

function getSupabase() {
  if (!supabaseClient) {
    supabaseClient = createClient();
  }
  return supabaseClient;
}

export interface ApiFetchOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

/**
 * apiFetch: Thin wrapper around native fetch that automatically injects
 * the Supabase session access token as a Bearer authorization header.
 *
 * If a 401 Unauthorized response is encountered, it dispatches an 'auth:required'
 * window CustomEvent so that the AuthProvider can prompt the user with the AuthSheet,
 * unless skipAuthRedirect is set to true (used by curator admin routes).
 */
export async function apiFetch(input: RequestInfo | URL, init?: ApiFetchOptions): Promise<Response> {
  const supabase = getSupabase();
  let token: string | null = null;

  try {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token ?? null;
  } catch (err) {
    console.error('Failed to get Supabase session in apiFetch:', err);
  }

  const { skipAuthRedirect, ...fetchInit } = init || {};
  const headers = new Headers(fetchInit.headers || {});

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(input, {
    ...fetchInit,
    headers,
  });

  if (response.status === 401 && !skipAuthRedirect) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('auth:required', { detail: { reason: 'session_expired' } })
      );
    }
  }

  return response;
}
