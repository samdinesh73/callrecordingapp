import { Linking, PermissionsAndroid, Platform } from 'react-native';

export interface DeviceCallRecord {
  deviceCallId: string;
  phoneNumber: string;
  cachedName?: string | null;
  callType: 'OUTGOING' | 'INCOMING' | 'MISSED' | 'REJECTED' | 'VOICEMAIL' | 'UNKNOWN';
  durationSeconds: number;
  durationFormatted: string;
  timestampMs: number;
  calledAtIso: string;
}

interface NativeLmrCallLog {
  hasCallLogPermission(): boolean;
  getRecentCalls(limit: number): Promise<DeviceCallRecord[]>;
  getLatestCallForNumber(
    phoneNumber: string,
    sinceTimestampMs: number
  ): Promise<DeviceCallRecord | null>;
  openDialer(phoneNumber: string): Promise<boolean>;
}

let nativeModule: NativeLmrCallLog | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const core = require('expo-modules-core') as {
    requireOptionalNativeModule?: <T>(name: string) => T | null;
  };
  if (typeof core?.requireOptionalNativeModule === 'function') {
    nativeModule = core.requireOptionalNativeModule<NativeLmrCallLog>('LmrCallLog');
  }
} catch {
  nativeModule = null;
}

export function isNativeCallLogAvailable(): boolean {
  return Platform.OS === 'android' && Boolean(nativeModule);
}

export async function requestCallPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const results = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
      PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
      PermissionsAndroid.PERMISSIONS.CALL_PHONE,
    ]);
    return (
      results[PermissionsAndroid.PERMISSIONS.READ_CALL_LOG] ===
      PermissionsAndroid.RESULTS.GRANTED
    );
  } catch {
    return false;
  }
}

export async function hasCallLogPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (nativeModule) {
      return nativeModule.hasCallLogPermission();
    }
    return await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.READ_CALL_LOG
    );
  } catch {
    return false;
  }
}

export async function getRecentDeviceCalls(
  limit = 60
): Promise<DeviceCallRecord[]> {
  if (!nativeModule) return [];
  return nativeModule.getRecentCalls(limit);
}

export async function getLatestCallForNumber(
  phoneNumber: string,
  sinceTimestampMs: number
): Promise<DeviceCallRecord | null> {
  if (!nativeModule) return null;
  return nativeModule.getLatestCallForNumber(phoneNumber, sinceTimestampMs);
}

export async function openPhoneDialer(phoneNumber: string): Promise<void> {
  const cleaned = phoneNumber.replace(/[^+\d]/g, '');
  if (nativeModule) {
    await nativeModule.openDialer(cleaned);
    return;
  }
  await Linking.openURL(`tel:${cleaned}`);
}
