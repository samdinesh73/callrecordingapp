import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Lead, LeadsKpis, LeadStatus, User } from '../types/crm';

const TOKEN_KEY = 'lmr_mobile_token_v1';
const API_URL_KEY = 'lmr_mobile_api_url_v1';

const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:5000/api';

export async function getApiBaseUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(API_URL_KEY);
    return saved || DEFAULT_API_URL;
  } catch {
    return DEFAULT_API_URL;
  }
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const cleaned = url.trim().replace(/\/+$/, '');
  try {
    await AsyncStorage.setItem(API_URL_KEY, cleaned);
  } catch {
    // ignore storage write error
  }
  return cleaned;
}

export async function getStoredToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setStoredToken(token: string | null): Promise<void> {
  try {
    if (token) {
      await AsyncStorage.setItem(TOKEN_KEY, token);
    } else {
      await AsyncStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage write error
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const [baseUrl, token] = await Promise.all([
    getApiBaseUrl(),
    getStoredToken(),
  ]);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore non-json errors
    }
    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}

export async function login(
  email: string,
  password: string
): Promise<{ token: string; user: User }> {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchMe(): Promise<{ user: User }> {
  return apiRequest('/auth/me');
}

export async function fetchLeads(): Promise<{
  leads: Lead[];
  kpis: LeadsKpis;
}> {
  return apiRequest('/leads');
}

export async function fetchLeadById(leadId: number): Promise<{ lead: Lead }> {
  return apiRequest(`/leads/${leadId}`);
}

export async function logLeadCall(
  leadId: number,
  payload: {
    status: LeadStatus;
    nextFollowUp?: string | null;
    note: string;
    duration?: string;
    callType?: string;
    phoneNumber?: string;
    deviceCallId?: string;
    calledAt?: string;
  }
): Promise<{ lead: Lead; alreadySynced?: boolean }> {
  return apiRequest(`/leads/${leadId}/calls`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchSyncedDeviceIds(): Promise<{
  deviceCallIds: string[];
}> {
  return apiRequest('/leads/synced-device-ids');
}

export interface SyncDeviceCallPayload {
  deviceCallId: string;
  phoneNumber: string;
  callType: string;
  duration: string;
  calledAt: string;
  leadId?: number;
  status?: LeadStatus;
  nextFollowUp?: string | null;
  note?: string;
}

export async function syncDeviceCalls(calls: SyncDeviceCallPayload[]): Promise<{
  syncedCount: number;
  skippedDuplicate: number;
  unmatchedCount: number;
}> {
  return apiRequest('/leads/sync-device-calls', {
    method: 'POST',
    body: JSON.stringify({ calls }),
  });
}
