import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  type DeviceCallRecord,
  pickAudioFile,
  type RecordingFileCandidate,
} from '../../modules/lmr-call-log';
import { logLeadCall, uploadCallRecording } from '../services/api';
import type { Lead, LeadStatus } from '../types/crm';

interface DispositionModalProps {
  visible: boolean;
  lead: Lead | null;
  detectedCall: DeviceCallRecord | null;
  initialRecording?: RecordingFileCandidate | null;
  autoUploadedRecordingName?: string | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const STATUS_OPTIONS: { value: LeadStatus; label: string }[] = [
  { value: 'FOLLOW_UP', label: 'Follow-up' },
  { value: 'INTERESTED', label: 'Interested' },
  { value: 'SITE_VISIT', label: 'Site Visit' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'NOT_INTERESTED', label: 'Not Interested' },
];

const QUICK_NOTES = [
  'Client requested LMR brochure & floor plan on WhatsApp.',
  'Confirmed site visit for this weekend.',
  'Call not answered / busy. Will retry later.',
  'Discussed plot size and payment plan.',
];

function buildFollowUpIso(preset: 'TODAY_5PM' | 'TOMORROW_11AM' | 'IN_3_DAYS' | 'NONE'): string | null {
  if (preset === 'NONE') return null;
  const d = new Date();
  if (preset === 'TODAY_5PM') {
    d.setHours(17, 0, 0, 0);
  } else if (preset === 'TOMORROW_11AM') {
    d.setDate(d.getDate() + 1);
    d.setHours(11, 0, 0, 0);
  } else if (preset === 'IN_3_DAYS') {
    d.setDate(d.getDate() + 3);
    d.setHours(11, 0, 0, 0);
  }
  return d.toISOString();
}

export function DispositionModal({
  visible,
  lead,
  detectedCall,
  initialRecording = null,
  autoUploadedRecordingName = null,
  onClose,
  onSaved,
}: DispositionModalProps) {
  const [status, setStatus] = useState<LeadStatus>('FOLLOW_UP');
  const [followUpPreset, setFollowUpPreset] = useState<
    'TODAY_5PM' | 'TOMORROW_11AM' | 'IN_3_DAYS' | 'NONE'
  >('TOMORROW_11AM');
  const [duration, setDuration] = useState('01:00');
  const [note, setNote] = useState('');
  const [attachedAudio, setAttachedAudio] =
    useState<RecordingFileCandidate | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setStatus(lead.status === 'NEW' ? 'FOLLOW_UP' : lead.status);
    setFollowUpPreset(
      lead.status === 'CLOSED' || lead.status === 'NOT_INTERESTED'
        ? 'NONE'
        : 'TOMORROW_11AM'
    );
    setAttachedAudio(initialRecording || null);
    if (detectedCall) {
      setDuration(detectedCall.durationFormatted || '00:00');
      if (detectedCall.callType === 'MISSED') {
        setNote('Missed / unanswered call.');
      } else {
        setNote('');
      }
    } else {
      setDuration('01:00');
      setNote('');
    }
  }, [lead, detectedCall, initialRecording, visible]);

  if (!lead) return null;

  async function handleSave() {
    if (!lead) return;
    if (!note.trim()) {
      Alert.alert('Note required', 'Please enter or tap a quick call note.');
      return;
    }

    setSaving(true);
    try {
      const nextFollowUp =
        status === 'CLOSED' || status === 'NOT_INTERESTED'
          ? null
          : buildFollowUpIso(followUpPreset);

      const res = await logLeadCall(lead.id, {
        status,
        nextFollowUp,
        note: note.trim(),
        duration: duration.trim() || '00:00',
        callType: detectedCall ? detectedCall.callType : 'OUTGOING',
        phoneNumber: detectedCall?.phoneNumber || lead.phone,
        deviceCallId: detectedCall?.deviceCallId,
        calledAt: detectedCall?.calledAtIso,
      });

      if (attachedAudio && res.callLogId) {
        await uploadCallRecording(res.callLogId, attachedAudio);
      }

      await onSaved();
      onClose();
    } catch (err) {
      Alert.alert(
        'Sync Failed',
        err instanceof Error ? err.message : 'Unable to save call log.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>
                {detectedCall
                  ? `Auto-Detected ${detectedCall.callType} Call`
                  : 'Log Telecaller Call'}
              </Text>
              <Text style={styles.title}>{lead.name}</Text>
              <Text style={styles.sub}>{lead.phone}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {detectedCall && (
              <View style={styles.detectedBanner}>
                <Text style={styles.detectedTitle}>
                  Captured & Synced from Android Call Log
                </Text>
                <Text style={styles.detectedSub}>
                  Type: {detectedCall.callType} • Duration:{' '}
                  {detectedCall.durationFormatted} ({detectedCall.durationSeconds}s)
                </Text>
              </View>
            )}

            <Text style={styles.label}>Lead Stage / Status</Text>
            <View style={styles.chipGrid}>
              {STATUS_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  onPress={() => setStatus(opt.value)}
                  style={[
                    styles.choiceChip,
                    status === opt.value && styles.choiceChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.choiceChipText,
                      status === opt.value && styles.choiceChipTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {status !== 'CLOSED' && status !== 'NOT_INTERESTED' && (
              <>
                <Text style={styles.label}>Next Follow-up Schedule</Text>
                <View style={styles.chipGrid}>
                  {[
                    { key: 'TODAY_5PM' as const, label: 'Today 5 PM' },
                    { key: 'TOMORROW_11AM' as const, label: 'Tomorrow 11 AM' },
                    { key: 'IN_3_DAYS' as const, label: 'In 3 Days' },
                    { key: 'NONE' as const, label: 'None' },
                  ].map((p) => (
                    <TouchableOpacity
                      key={p.key}
                      onPress={() => setFollowUpPreset(p.key)}
                      style={[
                        styles.choiceChip,
                        followUpPreset === p.key && styles.choiceChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceChipText,
                          followUpPreset === p.key &&
                            styles.choiceChipTextActive,
                        ]}
                      >
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <Text style={styles.label}>Call Duration (MM:SS)</Text>
            <TextInput
              style={styles.input}
              value={duration}
              onChangeText={setDuration}
              placeholder="01:30"
              placeholderTextColor="#94a3b8"
            />

            <Text style={styles.label}>Call Recording Audio</Text>
            {autoUploadedRecordingName ? (
              <View style={styles.recordingAttachedBox}>
                <Text style={styles.recordingAttachedTitle}>
                  Auto-Uploaded to Server: {autoUploadedRecordingName}
                </Text>
              </View>
            ) : attachedAudio ? (
              <View style={styles.recordingAttachedBox}>
                <Text style={styles.recordingAttachedTitle}>
                  Ready to Upload: {attachedAudio.name} (
                  {Math.max(1, Math.round(attachedAudio.size / 1024))} KB)
                </Text>
                <TouchableOpacity onPress={() => setAttachedAudio(null)}>
                  <Text style={styles.removeAudioText}>Remove</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.attachAudioBtn}
                onPress={async () => {
                  try {
                    const picked = await pickAudioFile();
                    if (picked) setAttachedAudio(picked);
                  } catch (err) {
                    Alert.alert(
                      'Audio Picker Error',
                      err instanceof Error
                        ? err.message
                        : 'Could not pick audio file.'
                    );
                  }
                }}
              >
                <Text style={styles.attachAudioText}>
                  + Attach Recording File (.m4a / .mp3)
                </Text>
              </TouchableOpacity>
            )}

            <Text style={styles.label}>Quick Notes</Text>
            <View style={styles.quickNotesWrap}>
              {QUICK_NOTES.map((snippet) => (
                <TouchableOpacity
                  key={snippet}
                  style={styles.quickNoteChip}
                  onPress={() =>
                    setNote((prev) =>
                      prev.trim() ? `${prev.trim()} ${snippet}` : snippet
                    )
                  }
                >
                  <Text style={styles.quickNoteText}>+ {snippet}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Call Discussion Notes *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              multiline
              numberOfLines={3}
              value={note}
              onChangeText={setNote}
              placeholder="Summarize client requirements, budget & site visit feedback..."
              placeholderTextColor="#94a3b8"
            />
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.saveText}>Sync Call Log to CRM</Text>
              )}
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
    alignItems: 'center',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: '#a5b4fc',
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 2,
  },
  sub: {
    fontSize: 12,
    color: '#cbd5e1',
  },
  closeBtn: {
    padding: 8,
  },
  closeText: {
    color: '#cbd5e1',
    fontSize: 18,
  },
  body: {
    padding: 18,
  },
  detectedBanner: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  detectedTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065f46',
  },
  detectedSub: {
    fontSize: 12,
    color: '#047857',
    marginTop: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 8,
    marginTop: 6,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  choiceChipActive: {
    backgroundColor: '#4f46e5',
    borderColor: '#4f46e5',
  },
  choiceChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  choiceChipTextActive: {
    color: '#ffffff',
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    marginBottom: 12,
  },
  textArea: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  quickNotesWrap: {
    gap: 6,
    marginBottom: 12,
  },
  quickNoteChip: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  quickNoteText: {
    fontSize: 11,
    color: '#475569',
  },
  attachAudioBtn: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  attachAudioText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4338ca',
  },
  recordingAttachedBox: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  recordingAttachedTitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#065f46',
  },
  removeAudioText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#dc2626',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#4f46e5',
    alignItems: 'center',
  },
  saveText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
});
