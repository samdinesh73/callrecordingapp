import { NativeModulesProxy } from 'expo-modules-core';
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

const nativeModule: NativeLmrCallLog | undefined =
  (NativeModulesProxy as Record<string, unknown>)?.LmrCallLog as
    | NativeLmrCallLog
    | undefined;

export function isNativeCallLogAvailable(): boolean {
  return Platform.OS === 'android' && Boolean(nativeModule);
}

export async function requestCallPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const results = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
    PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
    PermissionsAndroid.PERMISSIONS.CALL_PHONE,
  ]);
  return (
    results[PermissionsAndroid.PERMISSIONS.READ_CALL_LOG] ===
    PermissionsAndroid.RESULTS.GRANTED
  );
}

export async function hasCallLogPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  if (nativeModule) {
    return nativeModule.hasCallLogPermission();
  }
  return PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.READ_CALL_LOG
  );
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
