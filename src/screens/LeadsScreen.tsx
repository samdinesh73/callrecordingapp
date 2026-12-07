import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  type DeviceCallRecord,
  findMatchingRecording,
  getLatestCallForNumber,
  openPhoneDialer,
  requestCallPermissions,
} from '../../modules/lmr-call-log';
import {
  getRecordingStorageConfig,
  syncDeviceCalls,
  uploadCallRecording,
} from '../services/api';
import type { Lead, LeadsKpis } from '../types/crm';
import {
  formatShortDateTime,
  isTodayIso,
  STATUS_META,
} from '../utils/phone';
import { LeadDetailModal } from '../components/LeadDetailModal';
import { DispositionModal } from '../components/DispositionModal';

type QueueTab = 'PRIORITY' | 'TODAY' | 'NEW' | 'ALL';

interface LeadsScreenProps {
  leads: Lead[];
  kpis: LeadsKpis;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
}

export function LeadsScreen({
  leads,
  kpis,
  refreshing,
  onRefresh,
}: LeadsScreenProps) {
  const [tab, setTab] = useState<QueueTab>('PRIORITY');
  const [search, setSearch] = useState('');
  const [detailLead, setDetailLead] = useState<Lead | null>(null);

  const [dispositionLead, setDispositionLead] = useState<Lead | null>(null);
  const [detectedCall, setDetectedCall] = useState<DeviceCallRecord | null>(
    null
  );
  const [autoUploadedName, setAutoUploadedName] = useState<string | null>(null);

  // Track active outbound call so returning to app auto-reads Android Call Log
  const pendingDialRef = useRef<{ lead: Lead; startedAt: number } | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active' && pendingDialRef.current) {
        const { lead, startedAt } = pendingDialRef.current;
        pendingDialRef.current = null;

        const wait = (ms: number) =>
          new Promise((resolve) => setTimeout(resolve, ms));

        // Retry reading Android CallLog.Calls (some devices commit after 1-2s)
        let record: DeviceCallRecord | null = null;
        for (const delay of [1000, 1500]) {
          await wait(delay);
          try {
            record = await getLatestCallForNumber(lead.phone, startedAt);
            if (record) break;
          } catch {
            record = null;
          }
        }

        // Immediately persist call metadata + auto-upload matching audio recording
        let uploadedRecordingName: string | null = null;
        if (record) {
          try {
            const syncRes = await syncDeviceCalls([
              {
                deviceCallId: record.deviceCallId,
                phoneNumber: record.phoneNumber || lead.phone,
                callType: record.callType,
                duration: record.durationFormatted,
                calledAt: record.calledAtIso,
                leadId: lead.id,
              },
            ]);
            const callLogId = syncRes.createdLogs?.[0]?.id;
            const storageCfg = await getRecordingStorageConfig();

            if (callLogId && storageCfg.autoUpload) {
              // Give system dialer 1s to finish flushing .m4a file
              await wait(1000);
              const matchedRec = await findMatchingRecording(
                lead.phone,
                record.timestampMs,
                storageCfg.location
              );
              if (matchedRec) {
                await uploadCallRecording(callLogId, matchedRec);
                uploadedRecordingName = matchedRec.name;
              }
            }

            onRefresh().catch(() => {});
          } catch {
            // DispositionModal below still allows manual/retry sync
          }
        }

        setAutoUploadedName(uploadedRecordingName);
        setDetectedCall(record);
        setDispositionLead(lead);
      }
    });

    return () => sub.remove();
  }, [onRefresh]);

  async function handleCallAndTrack(lead: Lead) {
    await requestCallPermissions();
    pendingDialRef.current = {
      lead,
      startedAt: Date.now(),
    };
    await openPhoneDialer(lead.phone);
  }

  const filteredLeads = useMemo(() => {
    const q = search.toLowerCase().trim();
    return leads.filter((l) => {
      if (q) {
        const matched =
          l.name.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          (l.email && l.email.toLowerCase().includes(q)) ||
          l.propertyInterest.toLowerCase().includes(q) ||
          l.location.toLowerCase().includes(q);
        if (!matched) return false;
      }

      if (tab === 'PRIORITY') {
        return l.status !== 'CLOSED' && l.status !== 'NOT_INTERESTED';
      }
      if (tab === 'TODAY') {
        return isTodayIso(l.nextFollowUp) && l.status !== 'CLOSED';
      }
      if (tab === 'NEW') {
        return l.status === 'NEW';
      }
      return true;
    });
  }, [leads, search, tab]);

  return (
    <View style={styles.container}>
      {/* Stats Bar */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statVal}>{kpis.dueToday ?? 0}</Text>
          <Text style={styles.statLabel}>Due Today</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statVal, { color: '#4f46e5' }]}>
            {kpis.newLeads ?? leads.filter((l) => l.status === 'NEW').length}
          </Text>
          <Text style={styles.statLabel}>Fresh</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statVal, { color: '#059669' }]}>
            {kpis.callsToday ?? 0}
          </Text>
          <Text style={styles.statLabel}>Calls Today</Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabsRow}>
        {(
          [
            { key: 'PRIORITY', label: 'Priority' },
            { key: 'TODAY', label: 'Due Today' },
            { key: 'NEW', label: 'New' },
            { key: 'ALL', label: 'All' },
          ] as { key: QueueTab; label: string }[]
        ).map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tabPill, tab === t.key && styles.tabPillActive]}
            onPress={() => setTab(t.key)}
          >
            <Text
              style={[
                styles.tabText,
                tab === t.key && styles.tabTextActive,
              ]}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={styles.searchInput}
        value={search}
        onChangeText={setSearch}
        placeholder="Search name, phone, location..."
        placeholderTextColor="#94a3b8"
      />

      <FlatList
        data={filteredLeads}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No leads in this queue</Text>
            <Text style={styles.emptySub}>
              Pull down to refresh or switch tabs above.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const meta = STATUS_META[item.status] || STATUS_META.NEW;
          const latest = item.callLogs?.[0];
          return (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.card}
              onPress={() => setDetailLead(item)}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardName}>{item.name}</Text>
                  <Text style={styles.cardPhone}>
                    {item.phone} • {item.source}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor: meta.bg,
                      borderColor: meta.border,
                    },
                  ]}
                >
                  <Text style={[styles.statusText, { color: meta.text }]}>
                    {meta.label}
                  </Text>
                </View>
              </View>

              <Text style={styles.cardMeta}>
                {item.propertyInterest} •{' '}
                <Text style={{ color: '#047857', fontWeight: '700' }}>
                  {item.budget}
                </Text>{' '}
                • {item.location}
              </Text>

              {item.nextFollowUp ? (
                <Text style={styles.followUpText}>
                  Follow-up: {formatShortDateTime(item.nextFollowUp)}
                </Text>
              ) : null}

              {latest ? (
                <Text style={styles.lastNote} numberOfLines={2}>
                  Last note: &ldquo;{latest.note}&rdquo;
                </Text>
              ) : null}

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={styles.logManualBtn}
                  onPress={() => {
                    setDetectedCall(null);
                    setDispositionLead(item);
                  }}
                >
                  <Text style={styles.logManualText}>
                    Log Note ({item.callLogs.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.callBtn}
                  onPress={() => handleCallAndTrack(item)}
                >
                  <Text style={styles.callBtnText}>Call & Auto-Track</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <LeadDetailModal
        lead={detailLead}
        onClose={() => setDetailLead(null)}
        onCallAndLog={handleCallAndTrack}
      />

      <DispositionModal
        visible={Boolean(dispositionLead)}
        lead={dispositionLead}
        detectedCall={detectedCall}
        autoUploadedRecordingName={autoUploadedName}
        onClose={() => {
          setDispositionLead(null);
          setDetectedCall(null);
          setAutoUploadedName(null);
        }}
        onSaved={onRefresh}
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
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  statVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#d97706',
  },
  statLabel: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
  },
  tabPillActive: {
    backgroundColor: '#4f46e5',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  tabTextActive: {
    color: '#ffffff',
  },
  searchInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    marginBottom: 10,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  cardPhone: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardMeta: {
    fontSize: 12,
    color: '#334155',
    marginTop: 8,
  },
  followUpText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4338ca',
    marginTop: 5,
  },
  lastNote: {
    fontSize: 11,
    color: '#475569',
    marginTop: 6,
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: 8,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  logManualBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
  },
  logManualText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  callBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#059669',
    alignItems: 'center',
  },
  callBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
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
    marginTop: 4,
  },
});
