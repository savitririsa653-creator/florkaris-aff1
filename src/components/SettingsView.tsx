import React, { useState } from 'react';
import { Bell, Check, LogOut, Plus, Smartphone, Trash2 } from 'lucide-react';
import { apiFetch, ApiError, getStorageMode } from '../lib/api';
import type { RemindersResponse, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallControl';

interface SettingsViewProps {
  user: UserProfile;
  reminders: RemindersResponse | null;
  onUserUpdated: (user: UserProfile) => void;
  onRemindersUpdated: () => void;
  onLogout: () => void;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  reminders,
  onUserUpdated,
  onRemindersUpdated,
  onLogout,
}) => {
  const [displayName, setDisplayName] = useState(user.display_name);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  const [enabled, setEnabled] = useState(reminders?.preferences.enabled ?? true);
  const [slots, setSlots] = useState<string[]>(
    reminders?.preferences.reminder_times ?? ['10:00', '13:00', '19:00']
  );
  const [newSlot, setNewSlot] = useState('21:00');
  const [savingReminders, setSavingReminders] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState('');
  const storageMode = getStorageMode();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ display_name: displayName.trim() }),
      });
      onUserUpdated(res.user);
      setProfileMsg('Profile display name updated.');
    } catch (err) {
      setProfileMsg(err instanceof ApiError ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveReminderPrefs = async () => {
    setSavingReminders(true);
    setPushStatusMsg('');
    try {
      await apiFetch('/api/reminders/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          reminder_times: slots,
          in_app_fallback: true,
        }),
      });
      onRemindersUpdated();
      setPushStatusMsg('WIB reminder schedule saved.');
    } catch (err) {
      setPushStatusMsg(err instanceof ApiError ? err.message : 'Unable to save schedule.');
    } finally {
      setSavingReminders(false);
    }
  };

  const handleAddSlot = () => {
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(newSlot) && !slots.includes(newSlot)) {
      setSlots([...slots, newSlot].sort());
    }
  };

  const handleRemoveSlot = (target: string) => {
    if (slots.length <= 1) return;
    setSlots(slots.filter((s) => s !== target));
  };

  const handleEnableWebPush = async () => {
    setPushStatusMsg('');
    if (!reminders?.pushConfig.vapidConfigured || !reminders.pushConfig.vapidPublicKey) {
      setPushStatusMsg(
        'VAPID keys are not configured on this server. In-app reminder fallback remains active automatically.'
      );
      return;
    }

    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushStatusMsg(
        'Web Push is not supported in this browser context. On iOS, install to Home Screen first. In-app reminders remain active.'
      );
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushStatusMsg('Notification permission denied. Using in-app reminder fallback instead.');
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const appServerKey = urlBase64ToUint8Array(reminders.pushConfig.vapidPublicKey);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });

      const subJson = sub.toJSON();
      await apiFetch('/api/reminders/subscribe', {
        method: 'POST',
        body: JSON.stringify(subJson),
      });

      onRemindersUpdated();
      setPushStatusMsg('Browser Web Push subscription saved.');
    } catch (err) {
      setPushStatusMsg(
        err instanceof Error
          ? `Web Push registration note: ${err.message}. In-app fallback remains active.`
          : 'Unable to subscribe to Web Push.'
      );
    }
  };

  const handleRunTestReminder = async () => {
    setPushStatusMsg('');
    await apiFetch('/api/reminders/test', { method: 'POST' });
    onRemindersUpdated();
    setPushStatusMsg('Reminder check completed. See In-App Reminder Inbox below.');
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/reminders/in-app/read-all', { method: 'POST' });
    onRemindersUpdated();
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Profile Section */}
      <section className="spark-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#153D77]">
              Creator Profile
            </h2>
            <p className="text-xs text-slate-500">
              Signed in as {user.email} · Storage:{' '}
              {storageMode === 'supabase'
                ? 'Supabase Cloud'
                : storageMode === 'local'
                ? 'Browser Local Storage'
                : 'Workspace Server Database'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 self-start min-h-[40px]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
        {storageMode === 'local' && (
          <p className="text-xs text-slate-600 bg-[#EBF2FF]/60 border border-blue-200 rounded-lg px-3 py-2">
            Running in Browser Local Storage on static hosting. To sync accounts across devices on Vercel, add{' '}
            <span className="font-mono">VITE_SUPABASE_URL</span> and{' '}
            <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> in Vercel Environment Variables and apply the SQL migrations.
          </p>
        )}

        <form onSubmit={handleSaveProfile} className="flex flex-col sm:flex-row gap-3 pt-1">
          <div className="flex-1">
            <label htmlFor="profile-display-name" className="sr-only">
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[44px] focus:border-[#2469CE] focus:outline-none"
              placeholder="Your display name"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-[#153D77] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4E96] disabled:opacity-50 min-h-[44px] whitespace-nowrap"
          >
            {savingProfile ? 'Saving...' : 'Update Profile'}
          </button>
        </form>
        {profileMsg && <p className="text-xs text-emerald-700">{profileMsg}</p>}
      </section>

      {/* Reminder System */}
      <section className="spark-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#153D77]">
              Scheduled Posting Reminders (WIB / Asia/Jakarta)
            </h2>
            <p className="text-xs text-slate-500">
              Server-side schedule checks active accounts at 10:00, 13:00, and 19:00 WIB.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#153D77]"
            />
            <span className="text-sm font-medium text-slate-800">
              {enabled ? 'Reminders Enabled' : 'Reminders Paused'}
            </span>
          </label>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-slate-600">Reminder Times (WIB)</p>
          <div className="flex flex-wrap items-center gap-2">
            {slots.map((slot) => (
              <div
                key={slot}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F4F7FC] px-3 py-1.5 font-mono text-xs font-semibold text-[#153D77]"
              >
                <span>{slot} WIB</span>
                {slots.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSlot(slot)}
                    className="text-slate-400 hover:text-red-600"
                    aria-label={`Remove ${slot}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="time"
              value={newSlot}
              onChange={(e) => setNewSlot(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-mono min-h-[40px]"
            />
            <button
              type="button"
              onClick={handleAddSlot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Time</span>
            </button>
            <button
              type="button"
              disabled={savingReminders}
              onClick={handleSaveReminderPrefs}
              className="rounded-lg bg-[#153D77] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4E96] disabled:opacity-50 min-h-[40px]"
            >
              {savingReminders ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 space-y-0.5">
              <p className="font-semibold text-[#153D77]">
                Web Push & In-App Fallback
              </p>
              <p>
                VAPID Push Keys:{' '}
                <span className="font-semibold text-[#153D77]">
                  {reminders?.pushConfig.vapidConfigured
                    ? `Configured (${reminders.pushConfig.subscriptionCount} active device)`
                    : 'Not configured — In-App Reminder Fallback active'}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleEnableWebPush}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-[#153D77] hover:bg-[#EBF2FF] min-h-[40px]"
              >
                <Bell className="h-3.5 w-3.5 text-[#2469CE]" />
                <span>Enable Push Alerts</span>
              </button>
              <button
                type="button"
                onClick={handleRunTestReminder}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                <span>Trigger Reminder Check</span>
              </button>
            </div>
          </div>

          {pushStatusMsg && (
            <p className="text-xs text-[#153D77] bg-[#EBF2FF] border border-blue-200 rounded-lg px-3 py-2">
              {pushStatusMsg}
            </p>
          )}
        </div>

        {/* In-App Reminder Inbox */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-700">
              In-App Reminder Inbox
            </h3>
            {reminders && reminders.inAppReminders.some((r) => !r.is_read) && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2469CE] hover:text-[#153D77]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {!reminders || reminders.inAppReminders.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No reminder notifications triggered yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {reminders.inAppReminders.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className={`p-3 text-xs flex items-start justify-between gap-3 ${
                    item.is_read ? 'bg-white text-slate-600' : 'bg-[#EBF2FF]/60 text-slate-900'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-[#153D77]">
                      {item.title} · {item.reminder_date}
                    </p>
                    <p className="mt-0.5 text-slate-600">{item.message}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {item.delivery_channel === 'web_push' ? 'Push' : 'In-App'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* PWA Install Instructions */}
      <section className="spark-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#153D77] inline-flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#2469CE]" />
              <span>Install Florkaris Aff App (PWA)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Works in standalone display mode on Android and iOS.
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-600">
          <div className="rounded-lg bg-[#F8FAFE] border border-slate-200/80 p-4 space-y-1.5">
            <p className="font-semibold text-[#153D77]">Android (Chrome / Edge)</p>
            <p>1. Tap Install App above or open Chrome's top-right menu.</p>
            <p>2. Select Install app / Add to Home screen.</p>
            <p>3. Launch from your home screen in standalone mode.</p>
          </div>
          <div className="rounded-lg bg-[#F8FAFE] border border-slate-200/80 p-4 space-y-1.5">
            <p className="font-semibold text-[#153D77]">iOS (Safari 16.4+)</p>
            <p>1. Open this app in Safari (required on iPhone/iPad).</p>
            <p>2. Tap the Share icon and choose Add to Home Screen.</p>
            <p>3. Open from your Home Screen to enable standalone mode & Push.</p>
          </div>
        </div>
      </section>
    </div>
  );
};
