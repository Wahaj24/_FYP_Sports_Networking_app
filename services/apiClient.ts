import { supabase } from "@/utils/supabase";

type ApiResult<T> = {
  data: T | null;
  error: Error | null;
  status?: number;
  raw?: any;
};

const API_BASE = process.env.EXPO_PUBLIC_API_URL;

export function hasApiBase() {
  return Boolean(API_BASE);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResult<T> | null> {
  if (!API_BASE) return null;

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    try {
      controller.abort();
    } catch (e) {}
  }, 3500);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const text = await response.text();
    let payload: any = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch (err) {
        payload = { raw: text };
      }
    }

    if (!response.ok) {
      const message =
        payload?.error?.message || payload?.message || response.statusText;
      return {
        data: null,
        error: new Error(message),
        status: response.status,
        raw: payload,
      };
    }

    return {
      data: (payload?.data ?? payload) as T,
      error: null,
      status: response.status,
      raw: payload,
    };
  } catch (err) {
    // Silence common network errors if backend is known to be optional/offline
    // but keep it for debugging in dev if needed.
    // console.log(`[API] Optional backend offline for ${path}`);
    return null; // Return null so the caller can fall back to Supabase
  }
}
