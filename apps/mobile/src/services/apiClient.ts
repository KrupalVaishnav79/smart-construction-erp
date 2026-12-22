import AsyncStorage from "@react-native-async-storage/async-storage";

const TOKEN_KEY = "erp_mobile_token";
const API_URL_KEY = "erp_mobile_api_url";
const OFFLINE_QUEUE_KEY = "erp_mobile_offline_queue";

export interface OfflineAction {
  id: string;
  endpoint: string;
  method: "POST";
  body: Record<string, unknown>;
  label: string;
  createdAt: string;
}

export async function getApiBaseUrl(): Promise<string> {
  const saved = await AsyncStorage.getItem(API_URL_KEY);
  return saved || "http://10.0.2.2:4000";
}

export async function setApiBaseUrl(url: string): Promise<void> {
  await AsyncStorage.setItem(API_URL_KEY, url.replace(/\/$/, ""));
}

export async function getAuthToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function setAuthToken(token: string | null): Promise<void> {
  if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function mobileRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const [baseUrl, token] = await Promise.all([getApiBaseUrl(), getAuthToken()]);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function getOfflineQueue(): Promise<OfflineAction[]> {
  const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
  return raw ? (JSON.parse(raw) as OfflineAction[]) : [];
}

export async function enqueueOfflineAction(
  action: Omit<OfflineAction, "id" | "createdAt">,
): Promise<OfflineAction[]> {
  const queue = await getOfflineQueue();
  const next: OfflineAction[] = [
    ...queue,
    {
      ...action,
      id: `off_${Date.now()}`,
      createdAt: new Date().toISOString(),
    },
  ];
  await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  return next;
}

export async function flushOfflineQueue(): Promise<{
  synced: number;
  remaining: number;
}> {
  const queue = await getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const failed: OfflineAction[] = [];
  let synced = 0;
  for (const item of queue) {
    try {
      await mobileRequest(item.endpoint, {
        method: item.method,
        body: JSON.stringify(item.body),
      });
      synced += 1;
    } catch {
      failed.push(item);
    }
  }
  await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(failed));
  return { synced, remaining: failed.length };
}
