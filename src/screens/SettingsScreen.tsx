import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  listRecordingsInLocation,
  pickRecordingFolder,
  type RecordingFileCandidate,
  requestAudioPermission,
} from '../../modules/lmr-call-log';
import {
  getApiBaseUrl,
  getRecordingStorageConfig,
  setApiBaseUrl,
  setRecordingStorageConfig,
} from '../services/api';

const PRESET_FOLDERS = [
  {
    label: 'Recordings > Record > Call',
    value: 'Recordings/Record/Call',
  },
  {
    label: 'Recordings > Call',
    value: 'Recordings/Call',
  },
  {
    label: 'MIUI > sound_recorder > call_rec',
    value: 'MIUI/sound_recorder/call_rec',
  },
  {
    label: 'Music > Recordings > Call Recordings',
    value: 'Music/Recordings/Call Recordings',
  },
];

export function SettingsScreen() {
  const [location, setLocation] = useState('Recordings/Record/Call');
  const [label, setLabel] = useState(
    'Phone storage > Recordings > Record > Call'
  );
  const [autoUpload, setAutoUpload] = useState(true);
  const [apiUrl, setApiUrl] = useState('');

  const [testing, setTesting] = useState(false);
  const [previewFiles, setPreviewFiles] = useState<RecordingFileCandidate[]>(
    []
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getRecordingStorageConfig().then((cfg) => {
      setLocation(cfg.location);
      setLabel(cfg.label);
      setAutoUpload(cfg.autoUpload);
    });
    getApiBaseUrl().then(setApiUrl);
  }, []);

  async function handleBrowseFolder() {
    await requestAudioPermission();
    try {
      const picked = await pickRecordingFolder();
      if (picked) {
        setLocation(picked.uri);
        setLabel(`Selected Folder: ${picked.name}`);
        await setRecordingStorageConfig({
          location: picked.uri,
          label: `Selected Folder: ${picked.name}`,
          autoUpload,
        });
        Alert.alert(
          'Folder Selected',
          `Configured "${picked.name}" for automatic call recording detection.`
        );
      }
    } catch (err) {
      Alert.alert(
        'Folder Picker Error',
        err instanceof Error ? err.message : 'Unable to open folder picker.'
      );
    }
  }

  async function handleTestScan() {
    await requestAudioPermission();
    setTesting(true);
    try {
      const files = await listRecordingsInLocation(location, 6);
      setPreviewFiles(files);
      if (files.length === 0) {
        Alert.alert(
          'No Recordings Found Here',
          'No audio files found in this folder yet. If your Android phone blocks path access, tap "Browse Folder on Phone" and pick Recordings > Record > Call directly.'
        );
      }
    } catch (err) {
      Alert.alert(
        'Scan Failed',
        err instanceof Error ? err.message : 'Unable to scan folder.'
      );
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveAll() {
    setSaving(true);
    try {
      await setRecordingStorageConfig({
        location: location.trim() || 'Recordings/Record/Call',
        label: label.trim() || location.trim() || 'Recordings/Record/Call',
        autoUpload,
      });
      if (apiUrl.trim()) {
        await setApiBaseUrl(apiUrl);
      }
      Alert.alert('Settings Saved', 'Storage location & server settings updated.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 28 }}
    >
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Call Recording Storage Location</Text>
        <Text style={styles.sectionSub}>
          Configure where your phone saves call recordings so LMR Call Tracker
          can auto-match and upload them to the Admin dashboard.
        </Text>

        <View style={styles.activeBox}>
          <Text style={styles.activeLabel}>Current Configured Folder</Text>
          <Text style={styles.activeValue}>{label}</Text>
          <Text style={styles.activePath} numberOfLines={2}>
            {location}
          </Text>
        </View>

        <TouchableOpacity style={styles.browseBtn} onPress={handleBrowseFolder}>
          <Text style={styles.browseBtnText}>
            Browse Folder on Phone (Recommended)
          </Text>
        </TouchableOpacity>

        <Text style={styles.fieldLabel}>Or Enter Folder Path Manually</Text>
        <TextInput
          style={styles.input}
          value={location}
          onChangeText={(txt) => {
            setLocation(txt);
            setLabel(txt);
          }}
          placeholder="Recordings/Record/Call"
          placeholderTextColor="#94a3b8"
        />

        <Text style={styles.fieldLabel}>Common Phone Recording Presets</Text>
        <View style={styles.presetWrap}>
          {PRESET_FOLDERS.map((p) => (
            <TouchableOpacity
              key={p.value}
              style={[
                styles.presetChip,
                location === p.value && styles.presetChipActive,
              ]}
              onPress={() => {
                setLocation(p.value);
                setLabel(p.label);
              }}
            >
              <Text
                style={[
                  styles.presetText,
                  location === p.value && styles.presetTextActive,
                ]}
              >
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>
              Auto-upload recording after call
            </Text>
            <Text style={styles.switchSub}>
              Automatically find matching .m4a/.mp3 audio and upload to CRM
            </Text>
          </View>
          <Switch value={autoUpload} onValueChange={setAutoUpload} />
        </View>

        <TouchableOpacity
          style={styles.testBtn}
          onPress={handleTestScan}
          disabled={testing}
        >
          {testing ? (
            <ActivityIndicator size="small" color="#4f46e5" />
          ) : (
            <Text style={styles.testBtnText}>
              Test Scan Configured Folder
            </Text>
          )}
        </TouchableOpacity>

        {previewFiles.length > 0 && (
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle}>
              Found {previewFiles.length} Recent Recording(s):
            </Text>
            {previewFiles.map((f, idx) => (
              <Text key={`${f.name}-${idx}`} style={styles.previewItem}>
                • {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
              </Text>
            ))}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Backend Server URL</Text>
        <Text style={styles.fieldLabel}>API Base URL</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          value={apiUrl}
          onChangeText={setApiUrl}
          placeholder="http://10.148.157.74:5000/api"
          placeholderTextColor="#94a3b8"
        />

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSaveAll}
          disabled={saving}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving...' : 'Save Settings'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  sectionSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
    lineHeight: 17,
  },
  activeBox: {
    marginTop: 12,
    backgroundColor: '#eef2ff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#c7d2fe',
  },
  activeLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#4338ca',
    textTransform: 'uppercase',
  },
  activeValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e1b4b',
    marginTop: 2,
  },
  activePath: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  browseBtn: {
    marginTop: 12,
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  browseBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0f172a',
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  presetChipActive: {
    backgroundColor: '#e0e7ff',
    borderColor: '#6366f1',
  },
  presetText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  presetTextActive: {
    color: '#3730a3',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  switchSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  testBtn: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#c7d2fe',
    backgroundColor: '#eef2ff',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  testBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4338ca',
  },
  previewBox: {
    marginTop: 10,
    backgroundColor: '#ecfdf5',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  previewTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065f46',
    marginBottom: 4,
  },
  previewItem: {
    fontSize: 11,
    color: '#047857',
    marginTop: 2,
  },
  saveBtn: {
    marginTop: 14,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
});
