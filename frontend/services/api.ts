import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra as Record<string, string> | undefined;
const hostUri = Constants.expoConfig?.hostUri || Constants.manifest2?.extra?.expoGo?.debuggerHost;
const lanHost = hostUri?.split(":")[0];
const inferredApiUrl = lanHost ? `http://${lanHost}:4000` : "http://localhost:4000";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  extra?.EXPO_PUBLIC_API_URL ||
  inferredApiUrl;

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload?.error || `Request failed with status ${response.status}`);
  }

  return payload as T;
}
