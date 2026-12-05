import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { db, getWibDateString, getWibTimeString } from './db.ts';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

export function isVapidConfigured(): boolean {
  return Boolean(process.env.VITE_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export function initWebPush(): void {
  const publicKey = process.env.VITE_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:notifications@florkaris.app';

  if (publicKey && privateKey) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
  }
}

interface DueUserRow {
  user_id: string;
  display_name: string;
  enabled: number;
  reminder_times: string;
  in_app_fallback: number;
}

interface PendingAccountSummary {
  username: string;
  platform: string;
  daily_target: number;
  posted_today: number;
}

export async function processScheduledReminders(forceSlot?: string): Promise<{
  checkedUsers: number;
  triggeredNotifications: number;
  pushDelivered: number;
  inAppFallbackCount: number;
  wibDate: string;
  wibTime: string;
}> {
  const now = new Date();
  const wibDate = getWibDateString(now);
  const wibTime = forceSlot || getWibTimeString(now);

  const prefs = db
    .prepare(`
      SELECT np.user_id, p.display_name, np.enabled, np.reminder_times, np.in_app_fallback
      FROM notification_preferences np
      JOIN profiles p ON p.id = np.user_id
      WHERE np.enabled = 1
    `)
    .all() as DueUserRow[];

  let triggeredNotifications = 0;
  let pushDelivered = 0;
  let inAppFallbackCount = 0;

  for (const pref of prefs) {
    let slots: string[] = ['10:00', '13:00', '19:00'];
    try {
      const parsed = JSON.parse(pref.reminder_times);
      if (Array.isArray(parsed)) {
        slots = parsed.map((s) => String(s));
      }
    } catch {
      // Keep default slots
    }

    if (!forceSlot && !slots.includes(wibTime)) {
      continue;
    }

    const activeAccounts = db
      .prepare(`
        SELECT sa.id, sa.username, sa.platform, sa.daily_target,
               COALESCE((
                 SELECT COUNT(*) FROM posting_records pr
                 WHERE pr.account_id = sa.id
                   AND pr.post_date = ?
                   AND pr.status = 'Posted'
               ), 0) AS posted_today
        FROM social_accounts sa
        WHERE sa.user_id = ? AND sa.status = 'Active'
      `)
      .all(wibDate, pref.user_id) as Array<PendingAccountSummary & { id: string }>;

    const pendingAccounts = activeAccounts.filter((a) => a.posted_today < a.daily_target);
    if (pendingAccounts.length === 0) {
      continue;
    }

    const totalRemaining = pendingAccounts.reduce(
      (sum, acc) => sum + Math.max(0, acc.daily_target - acc.posted_today),
      0
    );

    const reminderKey = `${wibDate}:${wibTime}`;
    const existing = db
      .prepare('SELECT id FROM in_app_reminders WHERE user_id = ? AND reminder_key = ?')
      .get(pref.user_id, reminderKey);

    if (existing && !forceSlot) {
      continue;
    }

    const accountList = pendingAccounts
      .slice(0, 3)
      .map((a) => `${a.username} (${a.platform})`)
      .join(', ');
    const extraCount = pendingAccounts.length > 3 ? ` +${pendingAccounts.length - 3} more` : '';

    const title = `Posting Reminder (${wibTime} WIB)`;
    const message = `${totalRemaining} post${totalRemaining === 1 ? '' : 's'} remaining today across ${pendingAccounts.length} account${pendingAccounts.length === 1 ? '' : 's'}: ${accountList}${extraCount}.`;

    let sentViaPush = false;
    if (isVapidConfigured()) {
      const subs = db
        .prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?')
        .all(pref.user_id) as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>;

      for (const sub of subs) {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            JSON.stringify({
              title,
              body: message,
              url: '/?tab=tracker',
              tag: `florkaris-${reminderKey}`,
            })
          );
          sentViaPush = true;
          pushDelivered += 1;
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(sub.id);
          }
        }
      }
    }

    const finalKey = forceSlot ? `${reminderKey}:${Date.now()}` : reminderKey;
    db.prepare(`
      INSERT INTO in_app_reminders (
        id, user_id, reminder_key, title, message, slot_time, reminder_date, is_read, delivery_channel
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      ON CONFLICT(user_id, reminder_key) DO NOTHING
    `).run(
      crypto.randomUUID(),
      pref.user_id,
      finalKey,
      title,
      message,
      wibTime,
      wibDate,
      sentViaPush ? 'web_push' : 'in_app'
    );

    triggeredNotifications += 1;
    if (!sentViaPush) {
      inAppFallbackCount += 1;
    }
  }

  return {
    checkedUsers: prefs.length,
    triggeredNotifications,
    pushDelivered,
    inAppFallbackCount,
    wibDate,
    wibTime,
  };
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null;

export function startReminderScheduler(): void {
  if (schedulerTimer) return;
  initWebPush();
  // Check every 30 seconds so WIB minute transitions (10:00, 13:00, 19:00) are never missed
  schedulerTimer = setInterval(() => {
    processScheduledReminders().catch((err) => {
      console.error('Reminder scheduler error:', err);
    });
  }, 30_000);
}
