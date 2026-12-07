import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { Lead } from '../types/crm';
import { formatShortDateTime, STATUS_META } from '../utils/phone';

interface LeadDetailModalProps {
  lead: Lead | null;
  onClose: () => void;
  onCallAndLog: (lead: Lead) => void;
}

export function LeadDetailModal({
  lead,
  onClose,
  onCallAndLog,
}: LeadDetailModalProps) {
  if (!lead) return null;
  const statusMeta = STATUS_META[lead.status] || STATUS_META.NEW;

  return (
    <Modal
      visible={Boolean(lead)}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.code}>
                {lead.leadCode} • {lead.source}
              </Text>
              <Text style={styles.name}>{lead.name}</Text>
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: statusMeta.bg,
                      borderColor: statusMeta.border,
                    },
                  ]}
                >
                  <Text style={[styles.statusText, { color: statusMeta.text }]}>
                    {statusMeta.label}
                  </Text>
                </View>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body}>
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>Phone</Text>
              <Text style={styles.infoValue}>{lead.phone}</Text>
              {lead.email ? (
                <>
                  <Text style={[styles.infoLabel, { marginTop: 8 }]}>Email</Text>
                  <Text style={styles.infoEmail}>{lead.email}</Text>
                </>
              ) : null}
            </View>

            <View style={styles.grid}>
              <View style={styles.gridBox}>
                <Text style={styles.infoLabel}>Property Interest</Text>
                <Text style={styles.gridVal}>{lead.propertyInterest}</Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.infoLabel}>Budget</Text>
                <Text style={[styles.gridVal, { color: '#047857' }]}>
                  {lead.budget}
                </Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.infoLabel}>Location</Text>
                <Text style={styles.gridVal}>{lead.location}</Text>
              </View>
              <View style={styles.gridBox}>
                <Text style={styles.infoLabel}>Next Follow-up</Text>
                <Text style={styles.gridVal}>
                  {lead.nextFollowUp
                    ? formatShortDateTime(lead.nextFollowUp)
                    : 'Not scheduled'}
                </Text>
              </View>
            </View>

            {Array.isArray(lead.extraData) && lead.extraData.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  Imported CSV Fields ({lead.extraData.length})
                </Text>
                {lead.extraData.map((item, idx) => (
                  <View key={`${item.key}-${idx}`} style={styles.extraRow}>
                    <Text style={styles.extraLabel}>{item.label}</Text>
                    <Text style={styles.extraVal}>
                      {item.value || 'Not provided'}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                Call History ({lead.callLogs.length})
              </Text>
              {lead.callLogs.length === 0 ? (
                <Text style={styles.emptyLogs}>No calls recorded yet.</Text>
              ) : (
                lead.callLogs.map((log) => (
                  <View key={log.id} style={styles.logCard}>
                    <View style={styles.logTop}>
                      <Text style={styles.logAgent}>{log.agentName}</Text>
                      <Text style={styles.logMeta}>
                        {formatShortDateTime(log.calledAt)} • {log.duration}
                      </Text>
                    </View>
                    <Text style={styles.logType}>
                      {log.callType || 'MANUAL'} •{' '}
                      {STATUS_META[log.statusAfter]?.label || log.statusAfter}
                    </Text>
                    <Text style={styles.logNote}>{log.note}</Text>
                  </View>
                ))
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.closeFooterBtn} onPress={onClose}>
              <Text style={styles.closeFooterText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.callFooterBtn}
              onPress={() => {
                const target = lead;
                onClose();
                onCallAndLog(target);
              }}
            >
              <Text style={styles.callFooterText}>Call & Auto-Track</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '90%',
  },
  header: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  code: {
    fontSize: 11,
    fontWeight: '700',
    color: '#a5b4fc',
  },
  name: {
    fontSize: 19,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 6,
  },
  closeText: {
    color: '#cbd5e1',
    fontSize: 18,
  },
  body: {
    padding: 18,
  },
  infoCard: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
  },
  infoValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 2,
  },
  infoEmail: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4f46e5',
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  gridBox: {
    width: '48.5%',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 10,
  },
  gridVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    marginTop: 3,
  },
  section: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  extraRow: {
    backgroundColor: '#eef2ff',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  extraLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  extraVal: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 2,
  },
  emptyLogs: {
    fontSize: 12,
    color: '#94a3b8',
    fontStyle: 'italic',
    paddingVertical: 10,
  },
  logCard: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  logAgent: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
  },
  logMeta: {
    fontSize: 10,
    color: '#64748b',
  },
  logType: {
    fontSize: 10,
    fontWeight: '700',
    color: '#4338ca',
    marginTop: 3,
  },
  logNote: {
    fontSize: 12,
    color: '#334155',
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  closeFooterBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
  },
  closeFooterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  callFooterBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center',
  },
  callFooterText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
});
