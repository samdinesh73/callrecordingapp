import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  fetchLeads,
  fetchMe,
  getStoredToken,
  setStoredToken,
} from './src/services/api';
import type { Lead, LeadsKpis, User } from './src/types/crm';
import { LoginScreen } from './src/screens/LoginScreen';
import { LeadsScreen } from './src/screens/LeadsScreen';
import { CallSyncScreen } from './src/screens/CallSyncScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

interface ErrorBoundaryState {
  errorMessage: string | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { errorMessage: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <SafeAreaView style={styles.errorContainer}>
          <StatusBar style="dark" />
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>LMR Call Tracker Error</Text>
            <Text style={styles.errorBody}>{this.state.errorMessage}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => this.setState({ errorMessage: null })}
            >
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

function MainApp() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [kpis, setKpis] = useState<LeadsKpis>({ dueToday: 0 });
  const [activeTab, setActiveTab] = useState<'LEADS' | 'CALL_SYNC' | 'SETTINGS'>('LEADS');

  const loadData = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetchLeads();
      setLeads(res.leads);
      setKpis(res.kpis);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const token = await getStoredToken();
        if (!token) {
          return;
        }
        const me = await fetchMe();
        setUser(me.user);
        await loadData();
      } catch {
        await setStoredToken(null).catch(() => {});
        setUser(null);
      } finally {
        setBooting(false);
      }
    }
    init();
  }, [loadData]);

  async function handleLoginSuccess(token: string, loggedUser: User) {
    await setStoredToken(token);
    setUser(loggedUser);
    try {
      await loadData();
    } catch {
      // Allow workspace to render even if initial refresh fails
    }
  }

  async function handleLogout() {
    await setStoredToken(null);
    setUser(null);
    setLeads([]);
  }

  if (booting) {
    return (
      <SafeAreaView style={styles.bootContainer}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#4f46e5" />
        <Text style={styles.bootText}>Loading LMR Call Tracker...</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <>
        <StatusBar style="light" />
        <LoginScreen onSuccess={handleLoginSuccess} />
      </>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>LMR Property Developers</Text>
          <Text style={styles.agentInfo}>
            {user.name} • {user.role}
          </Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flex: 1 }}>
        {activeTab === 'LEADS' ? (
          <LeadsScreen
            leads={leads}
            kpis={kpis}
            refreshing={refreshing}
            onRefresh={loadData}
          />
        ) : activeTab === 'CALL_SYNC' ? (
          <CallSyncScreen leads={leads} onRefreshLeads={loadData} />
        ) : (
          <SettingsScreen />
        )}
      </View>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[
            styles.bottomTab,
            activeTab === 'LEADS' && styles.bottomTabActive,
          ]}
          onPress={() => setActiveTab('LEADS')}
        >
          <Text
            style={[
              styles.bottomTabText,
              activeTab === 'LEADS' && styles.bottomTabTextActive,
            ]}
          >
            Leads ({leads.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.bottomTab,
            activeTab === 'CALL_SYNC' && styles.bottomTabActive,
          ]}
          onPress={() => setActiveTab('CALL_SYNC')}
        >
          <Text
            style={[
              styles.bottomTabText,
              activeTab === 'CALL_SYNC' && styles.bottomTabTextActive,
            ]}
          >
            Call Sync
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.bottomTab,
            activeTab === 'SETTINGS' && styles.bottomTabActive,
          ]}
          onPress={() => setActiveTab('SETTINGS')}
        >
          <Text
            style={[
              styles.bottomTabText,
              activeTab === 'SETTINGS' && styles.bottomTabTextActive,
            ]}
          >
            Settings
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MainApp />
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#fef2f2',
  },
  errorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#b91c1c',
    marginBottom: 8,
  },
  errorBody: {
    fontSize: 13,
    color: '#334155',
    marginBottom: 14,
  },
  retryBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  retryText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  bootContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  bootText: {
    marginTop: 10,
    fontSize: 13,
    color: '#64748b',
  },
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 0,
  },
  header: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  brand: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  agentInfo: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
    marginTop: 1,
  },
  logoutBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  logoutText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    padding: 8,
    gap: 8,
  },
  bottomTab: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
  },
  bottomTabActive: {
    backgroundColor: '#4f46e5',
  },
  bottomTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  bottomTabTextActive: {
    color: '#ffffff',
  },
});
