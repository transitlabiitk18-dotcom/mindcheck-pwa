import { useState, useEffect } from 'react';
import { db, collection, getDocs, query, where } from '../firebase-admin';

export interface DashboardMetrics {
  // 1.1 User Base
  totalUsers: number;
  // 1.2 Consent
  cloudSyncEnabled: number;
  cloudSyncDisabled: number;
  // 1.3 Notifications
  notifRemindersOn: number;
  notifFrequency: Record<string, number>;
  notifTimePreference: Record<string, number>;
  fcmTokenRegistered: number;
  // Activity
  appOpensByDate: Record<string, number>;
  tabVisits: Record<string, number>;
  consentSources: Record<string, number>;
  // Check-ins
  guidedCompleted: number;
  individualCompleted: number;
  // Users list
  users: UserRecord[];
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

export interface UserRecord {
  uid: string;
  cloudSyncEnabled: boolean;
  cloudSyncConsentAt: any;
  fcmToken: boolean;
  fcmRegistered: boolean;
  notificationPrefs: {
    reminders: boolean;
    frequency: string;
    timePreference: string;
    lastNotifiedAt: any;
  };
  updatedAt: any;
}

const EMPTY: DashboardMetrics = {
  totalUsers: 0,
  cloudSyncEnabled: 0,
  cloudSyncDisabled: 0,
  notifRemindersOn: 0,
  notifFrequency: {},
  notifTimePreference: {},
  fcmTokenRegistered: 0,
  appOpensByDate: {},
  tabVisits: {},
  consentSources: {},
  guidedCompleted: 0,
  individualCompleted: 0,
  users: [],
  loading: true,
  error: null,
  lastUpdated: null,
};

export function useMetrics(fromDate?: string) {
  const [metrics, setMetrics] = useState<DashboardMetrics>(EMPTY);

  const load = async () => {
    setMetrics(prev => ({ ...prev, loading: true, error: null }));
    try {
      const { auth } = await import('../firebase-admin');
      console.log('[Admin] current user:', auth.currentUser?.email, auth.currentUser?.uid, 'isAnon:', auth.currentUser?.isAnonymous);
      const usersSnap = await getDocs(collection(db, 'users'));
      console.log('[Admin] users fetched:', usersSnap.size);

      const users: UserRecord[] = [];
      let cloudSyncEnabled = 0;
      let cloudSyncDisabled = 0;
      let notifRemindersOn = 0;
      let fcmTokenRegistered = 0;
      const notifFrequency: Record<string, number> = {};
      const notifTimePreference: Record<string, number> = {};
      const appOpensByDate: Record<string, number> = {};
      const tabVisits: Record<string, number> = {};
      const consentSources: Record<string, number> = {};
      let guidedCompleted = 0;
      let individualCompleted = 0;

      const activityFetches: Promise<void>[] = [];

      for (const userDoc of usersSnap.docs) {
        const data = userDoc.data();
        const consentAt = data.cloudSyncConsentAt?.toDate?.();

        // Filter by date if provided
        if (fromDate && consentAt) {
          if (consentAt < new Date(fromDate + 'T00:00:00Z')) continue;
        }

        users.push({
          uid: userDoc.id,
          cloudSyncEnabled: data.cloudSyncEnabled ?? false,
          cloudSyncConsentAt: consentAt,
          fcmToken: !!data.fcmToken,
          fcmRegistered: data.fcmRegistered ?? false,
          notificationPrefs: data.notificationPrefs ?? {},
          updatedAt: data.updatedAt?.toDate?.(),
        });

        if (data.cloudSyncEnabled) cloudSyncEnabled++;
        else cloudSyncDisabled++;

        if (data.notificationPrefs?.reminders) notifRemindersOn++;
        if (data.fcmToken) fcmTokenRegistered++;

        const freq = data.notificationPrefs?.frequency;
        if (freq) notifFrequency[freq] = (notifFrequency[freq] ?? 0) + 1;

        const time = data.notificationPrefs?.timePreference;
        if (time) notifTimePreference[time] = (notifTimePreference[time] ?? 0) + 1;

        // Fetch activity subcollection
        activityFetches.push(
          getDocs(collection(db, 'users', userDoc.id, 'activity')).then(actSnap => {
            for (const actDoc of actSnap.docs) {
              const a = actDoc.data();
              const date = a.date ?? '';
              if (a.event === 'app_open') {
                appOpensByDate[date] = (appOpensByDate[date] ?? 0) + 1;
              }
              if (a.event === 'tab_visit' && a.metadata?.tab) {
                const tab = a.metadata.tab;
                tabVisits[tab] = (tabVisits[tab] ?? 0) + 1;
              }
              if (a.event === 'first_consent_shown' && a.metadata?.source) {
                const src = a.metadata.source;
                consentSources[src] = (consentSources[src] ?? 0) + 1;
              }
              if (a.event === 'guided_checkin_completed') guidedCompleted++;
              if (a.event === 'individual_checkin_completed') individualCompleted++;
            }
          }).catch(() => undefined)
        );
      }

      await Promise.allSettled(activityFetches);

      setMetrics({
        totalUsers: users.length,
        cloudSyncEnabled,
        cloudSyncDisabled,
        notifRemindersOn,
        notifFrequency,
        notifTimePreference,
        fcmTokenRegistered,
        appOpensByDate,
        tabVisits,
        consentSources,
        guidedCompleted,
        individualCompleted,
        users,
        loading: false,
        error: null,
        lastUpdated: new Date(),
      });
    } catch (err: any) {
      setMetrics(prev => ({ ...prev, loading: false, error: err.message ?? 'Failed to load data' }));
    }
  };

  useEffect(() => { load(); }, [fromDate]);

  return { metrics, reload: load };
}
