import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  type DeviceCallRecord,
  getRecentDeviceCalls,
  hasCallLogPermission,
  isNativeCallLogAvailable,
  requestCallPermissions,
} from '../../modules/lmr-call-log';
import { fetchSyncedDeviceIds, syncDeviceCalls } from '../services/api';
import type { Lead } from '../types/crm';
import { formatShortDateTime, normalizePhoneTail } from '../utils/phone';
import { DispositionModal } from '../components/DispositionModal';

interface MatchedCallItem {
  call: DeviceCallRecord;
  lead: Lead | null;
  synced: boolean;
}

interface CallSyncScreenProps {
  leads: Lead[];
  onRefreshLeads: () => Promise<void>;
}

export function CallSyncScreen({ leads, onRefreshLeads }: CallSyncScreenProps) {
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [deviceCalls, setDeviceCalls] = useState<DeviceCallRecord[]>([]);
  const [syncedIds, setSyncedIds] = useState<Set<string>>(new Set());

  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [selectedCall, setSelectedCall] = useState<DeviceCallRecord | null>(
    null
  );

  const nativeAvailable = isNativeCallLogAvailable();

  const leadByTail = useMemo(() => {
    const map = new Map<string, Lead>();
    for (const l of leads) {
      const tail = normalizePhoneTail(l.phone);
      if (tail && !map.has(tail)) {
        map.set(tail, l);
      }
    }
    return map;
  }, [leads]);

  const scanPhoneCallLogs = useCallback(async () => {
    setScanning(true);
    try {
      const hasPerm = await hasCallLogPermission();
      setPermissionGranted(hasPerm);

      const syncedRes = await fetchSyncedDeviceIds();
      setSyncedIds(new Set(syncedRes.deviceCallIds));

      if (hasPerm && nativeAvailable) {
        const calls = await getRecentDeviceCalls(80);
        setDeviceCalls(calls);
      }
    } catch (err) {
      Alert.alert(
        'Scan Error',
        err instanceof Error ? err.message : 'Unable to read phone call logs.'
      );
    } finally {
      setScanning(false);
    }
  }, [nativeAvailable]);

  useEffect(() => {
    scanPhoneCallLogs();
  }, [scanPhoneCallLogs]);

  async function handleRequestPermission() {
    const granted = await requestCallPermissions();
    setPermissionGranted(granted);
    if (granted) {
      await scanPhoneCallLogs();
    } else {
      Alert.alert(
        'Permission Needed',
        'Please allow Call Log & Phone permissions in Android Settings so LMR Call Tracker can auto-read call duration.'
      );
    }
  }

  const matchedItems: MatchedCallItem[] = useMemo(() => {
    return deviceCalls.map((call) => {
      const tail = normalizePhoneTail(call.phoneNumber);
      const lead = tail ? leadByTail.get(tail) || null : null;
      return {
        call,
        lead,
        synced: syncedIds.has(call.deviceCallId),
      };
    });
  }, [deviceCalls, leadByTail, syncedIds]);

  const pendingMatchedCalls = useMemo(
    () => matchedItems.filter((item) => item.lead && !item.synced),
    [matchedItems]
  );

  async function handleAutoSyncAll() {
    if (pendingMatchedCalls.length === 0) return;
    setSyncingAll(true);
    try {
      const payload = pendingMatchedCalls.map((item) => ({
        deviceCallId: item.call.deviceCallId,
        phoneNumber: item.call.phoneNumber,
        callType: item.call.callType,
        duration: item.call.durationFormatted,
        calledAt: item.call.calledAtIso,
        leadId: item.lead?.id,
      }));

      const res = await syncDeviceCalls(payload);
      Alert.alert(
        'Sync Complete',
        `Synced ${res.syncedCount} call(s) to LMR CRM.${
          res.skippedDuplicate > 0
            ? ` (${res.skippedDuplicate} already synced)`
            : ''
        }`
      );
      await onRefreshLeads();
      await scanPhoneCallLogs();
    } catch (err) {
      Alert.alert(
        'Sync Error',
        err instanceof Error ? err.message : 'Failed to batch sync calls.'
      );
    } finally {
      setSyncingAll(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Android Call Log Auto-Sync</Text>
        <Text style={styles.bannerSub}>
          Automatically matches calls on your phone against assigned LMR leads
          and syncs exact duration & timestamps to Admin.
        </Text>

        {!nativeAvailable && (
          <View style={styles.warnBox}>
            <Text style={styles.warnText}>
              Native Android Call Log module requires an Android APK / Dev Build
              (not Expo Go). Run `eas build -p android --profile preview` or
              `npx expo run:android`.
            </Text>
          </View>
        )}

        <View style={styles.bannerActions}>
          {!permissionGranted && nativeAvailable ? (
            <TouchableOpacity
              style={styles.permBtn}
              onPress={handleRequestPermission}
            >
              <Text style={styles.permBtnText}>Allow Call Log Access</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.scanBtn}
              onPress={scanPhoneCallLogs}
              disabled={scanning}
            >
              {scanning ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.scanBtnText}>Scan Phone Call Log</Text>
              )}
            </TouchableOpacity>
          )}

          {pendingMatchedCalls.length > 0 && (
            <TouchableOpacity
              style={styles.syncAllBtn}
              onPress={handleAutoSyncAll}
              disabled={syncingAll}
            >
              {syncingAll ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.syncAllText}>
                  Auto-Sync Pending ({pendingMatchedCalls.length})
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      <FlatList
        data={matchedItems}
        keyExtractor={(item) => item.call.deviceCallId}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No device calls scanned yet</Text>
            <Text style={styles.emptySub}>
              Tap &ldquo;Scan Phone Call Log&rdquo; after granting Call Log
              permission on your Android device.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const { call, lead, synced } = item;
          return (
            <View
              style={[
                styles.card,
                lead && !synced ? styles.cardMatchedPending : null,
              ]}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.leadName}>
                    {lead
                      ? lead.name
                      : call.cachedName || 'Unmatched Phone Number'}
                  </Text>
                  <Text style={styles.phoneText}>
                    {call.phoneNumber || 'Unknown'} •{' '}
                    {formatShortDateTime(call.calledAtIso)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.typeBadge,
                    synced
                      ? styles.badgeSynced
                      : lead
                      ? styles.badgePending
                      : styles.badgeUnmatched,
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {synced
                      ? 'Synced'
                      : lead
                      ? 'Ready to Sync'
                      : 'Not in Leads'}
                  </Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaChip}>Type: {call.callType}</Text>
                <Text style={styles.metaChip}>
                  Duration: {call.durationFormatted} ({call.durationSeconds}s)
                </Text>
              </View>

              {lead && !synced && (
                <TouchableOpacity
                  style={styles.logOneBtn}
                  onPress={() => {
                    setSelectedLead(lead);
                    setSelectedCall(call);
                  }}
                >
                  <Text style={styles.logOneText}>
                    Add Status & Note → Sync to CRM
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
      />

      <DispositionModal
        visible={Boolean(selectedLead)}
        lead={selectedLead}
        detectedCall={selectedCall}
        onClose={() => {
          setSelectedLead(null);
          setSelectedCall(null);
        }}
        onSaved={async () => {
          await onRefreshLeads();
          await scanPhoneCallLogs();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  banner: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  bannerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
  },
  bannerSub: {
    fontSize: 12,
    color: '#cbd5e1',
    marginTop: 4,
    lineHeight: 17,
  },
  warnBox: {
    marginTop: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: 'rgba(245, 158, 11, 0.5)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  warnText: {
    fontSize: 11,
    color: '#fde68a',
    lineHeight: 16,
  },
  bannerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  permBtn: {
    backgroundColor: '#d97706',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  permBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12,
  },
  scanBtn: {
    backgroundColor: '#4f46e5',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  scanBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12,
  },
  syncAllBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  syncAllText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 10,
  },
  cardMatchedPending: {
    borderColor: '#a5b4fc',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  leadName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  phoneText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  typeBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeSynced: {
    backgroundColor: '#ecfdf5',
  },
  badgePending: {
    backgroundColor: '#eef2ff',
  },
  badgeUnmatched: {
    backgroundColor: '#f1f5f9',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
  metaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  metaChip: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  logOneBtn: {
    marginTop: 10,
    backgroundColor: '#4f46e5',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  logOneText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyBox: {
    padding: 36,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
  },
  emptySub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
  },
});
