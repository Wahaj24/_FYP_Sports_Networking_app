import { Platform } from 'react-native';
import { supabase } from '@/utils/supabase';

type ApiResult<T> = {
  data: T | null;
  error: Error | null;
  status?: number;
  raw?: any;
};

const API_BASE = process.env.EXPO_PUBLIC_API_URL;

function getApiBase() {
  if (!API_BASE) return '';

  if (Platform.OS === 'android') {
    if (API_BASE.includes('localhost')) {
      return API_BASE.replace('localhost', '10.0.2.2');
    }
    if (API_BASE.includes('127.0.0.1')) {
      return API_BASE.replace('127.0.0.1', '10.0.2.2');
    }
  }

  return API_BASE;
}

export function hasApiBase() {
  return Boolean(getApiBase());
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResult<T> | null> {
  const apiBase = getApiBase();
  if (!apiBase) return null;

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

  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...options,
      headers,
    });
  } catch (err: any) {
    return {
      data: null,
      error: new Error(err?.message || 'Network request failed'),
      raw: err,
    };
  }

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
}
