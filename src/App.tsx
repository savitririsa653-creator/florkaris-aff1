import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  CheckCircle2,
  Compass,
  LayoutDashboard,
  Plus,
  Settings,
  Users,
  Video,
} from 'lucide-react';
import { AccountsView } from './components/AccountsView';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallControl';
import { RadarView } from './components/RadarView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { TrackerView } from './components/TrackerView';
import { apiFetch } from './lib/api';
import type {
  AppTab,
  DashboardData,
  RemindersResponse,
  SocialAccount,
  UserProfile,
} from './types';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'FA';
}

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [prefillAccountId, setPrefillAccountId] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [reminders, setReminders] = useState<RemindersResponse | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [accRes, dashRes, remRes] = await Promise.all([
        apiFetch<{ accounts: SocialAccount[] }>('/api/accounts'),
        apiFetch<DashboardData>('/api/dashboard'),
        apiFetch<RemindersResponse>('/api/reminders'),
      ]);
      setAccounts(accRes.accounts);
      setDashboard(dashRes);
      setReminders(remRes);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    apiFetch<{ user: UserProfile }>('/api/auth/me')
      .then((res) => {
        if (mounted) {
          setUser(res.user);
        }
      })
      .catch(() => {
        if (mounted) setUser(null);
      })
      .finally(() => {
        if (mounted) setAuthChecked(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      loadWorkspaceData();
    }
  }, [user, loadWorkspaceData]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') as AppTab | null;
    if (
      tab &&
      ['dashboard', 'accounts', 'tracker', 'radar', 'reports', 'settings'].includes(tab)
    ) {
      setActiveTab(tab);
    }
  }, []);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setAccounts([]);
    setDashboard(null);
    setReminders(null);
  };

  const handleNavigate = (tab: AppTab, accountIdToPrefill?: string) => {
    if (accountIdToPrefill) {
      setPrefillAccountId(accountIdToPrefill);
    }
    setActiveTab(tab);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading Florkaris Aff...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen onAuthenticated={(u) => setUser(u)} />
        <OfflineIndicator />
      </>
    );
  }

  const unreadReminders = reminders?.inAppReminders.filter((r) => !r.is_read) ?? [];

  const navItems: Array<{
    id: AppTab;
    label: string;
    shortLabel: string;
    group: 'Main' | 'Workspace';
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      shortLabel: 'Home',
      group: 'Main',
      subtitle: 'Real-time overview of your affiliate accounts, today’s quota, and posting trends.',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: 'accounts',
      label: 'Social Accounts',
      shortLabel: 'Accounts',
      group: 'Main',
      subtitle: 'Manage your TikTok, Shopee, and Facebook channels and daily posting targets.',
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: 'tracker',
      label: 'Daily Tracker',
      shortLabel: 'Tracker',
      group: 'Main',
      subtitle: 'Log daily video uploads, verify post links, and track each channel’s quota.',
      icon: <Video className="h-4 w-4" />,
    },
    {
      id: 'radar',
      label: 'Product Radar',
      shortLabel: 'Radar',
      group: 'Workspace',
      subtitle: 'Discover Shopee & TikTok product opportunities and queue your content pipeline.',
      icon: <Compass className="h-4 w-4" />,
    },
    {
      id: 'reports',
      label: 'Reports & CSV',
      shortLabel: 'Reports',
      group: 'Workspace',
      subtitle: 'Review daily, weekly, monthly, account, and platform reports with CSV export.',
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      id: 'settings',
      label: 'Reminders & Profile',
      shortLabel: 'Settings',
      group: 'Workspace',
      subtitle: 'Configure WIB posting reminders, Web Push alerts, profile, and PWA install.',
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  const currentNav = navItems.find((n) => n.id === activeTab) ?? navItems[0];
  const heroTitle =
    activeTab === 'dashboard'
      ? `Welcome back, ${user.display_name}!`
      : currentNav.label;

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#1E293B] flex flex-col lg:flex-row">
      {/* Spark Admin Clean White Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="h-14 px-6 bg-[#153D77] flex items-center gap-2.5 shrink-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-white/15 font-display text-sm font-bold text-white">
            F
          </span>
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            Florkaris Aff
          </span>
        </div>

        {/* Centered Spark User Profile Block */}
        <div className="px-5 py-5 border-b border-slate-100 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EBF2FF] font-display text-sm font-bold text-[#153D77]">
            {getInitials(user.display_name)}
          </div>
          <p className="mt-2.5 text-sm font-semibold text-[#153D77] truncate">
            {user.display_name}
          </p>
          <p className="text-xs text-slate-500 truncate">{user.email}</p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Primary Sidebar Navigation">
          {(['Main', 'Workspace'] as const).map((group) => (
            <div key={group} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-slate-400">
                {group}
              </p>
              {navItems
                .filter((item) => item.group === group)
                .map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[42px] whitespace-nowrap ${
                        active
                          ? 'bg-[#EBF2FF] text-[#153D77] font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-[#153D77]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <span className={active ? 'text-[#2469CE]' : 'text-slate-400'}>
                          {item.icon}
                        </span>
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'settings' && unreadReminders.length > 0 && (
                        <span className="font-mono text-xs font-semibold text-[#2469CE] tabular-nums">
                          {unreadReminders.length}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab('tracker')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#153D77] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4E96] transition-colors min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            <span>Quick Log Video</span>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Spark Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-14 bg-[#153D77] text-white border-b border-white/10 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold text-white whitespace-nowrap shrink-0">
              Florkaris Aff
            </span>
            <span className="hidden lg:inline text-sm font-medium text-blue-100 truncate">
              {currentNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="[&_button]:border-white/20 [&_button]:bg-white/10 [&_button]:text-white [&_button:hover]:bg-white/20 [&_svg]:text-blue-200">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-2 text-xs font-medium text-white hover:bg-white/20 transition-colors min-h-[40px]"
              aria-label="Open reminders"
            >
              <Bell className="h-4 w-4 text-blue-100" />
              {unreadReminders.length > 0 && (
                <span className="font-mono text-xs font-semibold text-white tabular-nums">
                  {unreadReminders.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('tracker')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-[#153D77] hover:bg-blue-50 transition-colors min-h-[40px] whitespace-nowrap shrink-0 shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Log Post</span>
            </button>
          </div>
        </header>

        {/* Spark Signature Deep-Navy Hero Header Strip */}
        <div className="spark-hero-bg text-white px-4 sm:px-8 pt-6 pb-20">
          <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                {heroTitle}
              </h1>
              <p className="text-sm text-blue-100/90 max-w-2xl">
                {currentNav.subtitle}
              </p>
            </div>
            {dashboard && (
              <div className="text-xs text-blue-100/90 font-mono tabular-nums shrink-0">
                WIB Date: {dashboard.date}
              </div>
            )}
          </div>
        </div>

        {/* Main Viewport Overlapping Hero Header */}
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-8 -mt-12 pb-24 lg:pb-12 space-y-6">
          {unreadReminders.length > 0 && activeTab !== 'settings' && (
            <div className="spark-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-700">
                <strong className="text-[#153D77]">{unreadReminders[0].title}:</strong>{' '}
                {unreadReminders[0].message}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('tracker')}
                  className="rounded-lg bg-[#153D77] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4E96]"
                >
                  Open Tracker
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/reminders/in-app/${unreadReminders[0].id}/read`, {
                      method: 'PATCH',
                    });
                    loadWorkspaceData();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Dismiss</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={dataLoading}
              onRefresh={loadWorkspaceData}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'accounts' && (
            <AccountsView
              accounts={accounts}
              loading={dataLoading}
              onChanged={loadWorkspaceData}
            />
          )}

          {activeTab === 'tracker' && (
            <TrackerView
              accounts={accounts}
              prefillAccountId={prefillAccountId}
              onClearPrefill={() => setPrefillAccountId(null)}
              onDataChanged={loadWorkspaceData}
            />
          )}

          {activeTab === 'radar' && <RadarView />}

          {activeTab === 'reports' && <ReportsView />}

          {activeTab === 'settings' && (
            <SettingsView
              user={user}
              reminders={reminders}
              onUserUpdated={setUser}
              onRemindersUpdated={loadWorkspaceData}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe border-t border-slate-200 bg-white/95 backdrop-blur-md grid grid-cols-6 items-center"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] text-[10px] font-medium transition-colors ${
                active ? 'text-[#2469CE] font-semibold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.icon}
              <span className="mt-0.5 truncate max-w-[54px]">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
