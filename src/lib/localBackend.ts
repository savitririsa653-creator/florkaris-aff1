import type {
  InAppReminder,
  PostingRecord,
  RemindersResponse,
  SocialAccount,
  TrackedProduct,
  UserProfile,
} from '../types';
import {
  computeDashboardFromRows,
  computeReportsFromRows,
  SAMPLE_RADAR_CATALOG,
} from './analytics';

const STORAGE_KEY = 'florkaris_local_store_v1';

interface LocalUserRecord extends UserProfile {
  password_digest: string;
}

interface LocalStore {
  currentUserId: string | null;
  users: LocalUserRecord[];
  accounts: SocialAccount[];
  records: PostingRecord[];
  favorites: Array<{ user_id: string; product_id: string }>;
  tracked: Array<TrackedProduct & { user_id: string }>;
  preferences: Array<{
    user_id: string;
    enabled: boolean;
    reminder_times: string[];
    in_app_fallback: boolean;
  }>;
  inAppReminders: Array<InAppReminder & { user_id: string }>;
}

function readStore(): LocalStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as LocalStore;
    }
  } catch {
    // ignore storage errors
  }
  return {
    currentUserId: null,
    users: [],
    accounts: [],
    records: [],
    favorites: [],
    tracked: [],
    preferences: [],
    inAppReminders: [],
  };
}

function writeStore(store: LocalStore): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function getWibToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

async function digestPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const hashBuf = await window.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function makeHttpError(message: string, status: number, extra: Record<string, unknown> = {}) {
  return { __localError: true, message, status, data: { error: message, ...extra } };
}

export async function handleLocalRequest<T>(
  rawUrl: string,
  options: RequestInit = {}
): Promise<T> {
  const url = new URL(rawUrl, window.location.origin);
  const path = url.pathname;
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};
  const store = readStore();

  // Auth routes
  if (path === '/api/auth/register' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const displayName = String(body.displayName || '').trim() || email.split('@')[0] || 'Creator';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw makeHttpError('Please provide a valid email address.', 400);
    }
    if (password.length < 6) {
      throw makeHttpError('Password must be at least 6 characters.', 400);
    }
    if (store.users.some((u) => u.email === email)) {
      throw makeHttpError('An account with this email already exists.', 409);
    }

    const id = window.crypto.randomUUID();
    const salt = window.crypto.randomUUID();
    const digest = await digestPassword(password, salt);
    const now = new Date().toISOString();
    const newUser: LocalUserRecord = {
      id,
      email,
      display_name: displayName,
      created_at: now,
      password_digest: `${salt}:${digest}`,
    };
    store.users.push(newUser);
    store.preferences.push({
      user_id: id,
      enabled: true,
      reminder_times: ['10:00', '13:00', '19:00'],
      in_app_fallback: true,
    });
    store.currentUserId = id;
    writeStore(store);

    return { user: { id, email, display_name: displayName, created_at: now } } as T;
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = store.users.find((u) => u.email === email);
    if (!user) {
      throw makeHttpError('Invalid email or password.', 401);
    }
    const [salt, expected] = user.password_digest.split(':');
    const actual = await digestPassword(password, salt);
    if (actual !== expected) {
      throw makeHttpError('Invalid email or password.', 401);
    }
    store.currentUserId = user.id;
    writeStore(store);
    return {
      user: {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        created_at: user.created_at,
      },
    } as T;
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    store.currentUserId = null;
    writeStore(store);
    return { ok: true } as T;
  }

  const currentUser = store.users.find((u) => u.id === store.currentUserId);
  if (!currentUser) {
    throw makeHttpError('Authentication required.', 401);
  }
  const userId = currentUser.id;

  if (path === '/api/auth/me' && method === 'GET') {
    return {
      user: {
        id: currentUser.id,
        email: currentUser.email,
        display_name: currentUser.display_name,
        created_at: currentUser.created_at,
      },
    } as T;
  }

  if (path === '/api/profile' && method === 'PATCH') {
    const displayName = String(body.display_name || '').trim();
    if (!displayName) throw makeHttpError('Display name is required.', 400);
    currentUser.display_name = displayName;
    writeStore(store);
    return {
      user: {
        id: currentUser.id,
        email: currentUser.email,
        display_name: currentUser.display_name,
        created_at: currentUser.created_at,
      },
    } as T;
  }

  if (path === '/api/workspace/seed-sample' && method === 'POST') {
    if (store.accounts.some((a) => a.user_id === userId)) {
      throw makeHttpError('Your workspace already has social media accounts configured.', 409);
    }
    const todayWib = getWibToday();
    const now = new Date().toISOString();
    const sampleAccs: SocialAccount[] = [
      { id: window.crypto.randomUUID(), user_id: userId, username: '@florkaris.gear', platform: 'TikTok', daily_target: 2, status: 'Active', created_at: now, updated_at: now },
      { id: window.crypto.randomUUID(), user_id: userId, username: '@florkaris.finds', platform: 'Shopee', daily_target: 2, status: 'Active', created_at: now, updated_at: now },
      { id: window.crypto.randomUUID(), user_id: userId, username: 'Florkaris Daily Reels', platform: 'Facebook Reels', daily_target: 1, status: 'Active', created_at: now, updated_at: now },
      { id: window.crypto.randomUUID(), user_id: userId, username: 'Florkaris Promo Story', platform: 'Facebook Story', daily_target: 1, status: 'Active', created_at: now, updated_at: now },
    ];
    store.accounts.push(...sampleAccs);

    const sampleProds = [
      { product: 'Dual-Channel Wireless Lavalier Mic Pro', title: 'Studio audio comparison test outdoors', url: 'https://www.tiktok.com/@florkaris.gear/video/sample-1' },
      { product: 'Lumina Vitamin C 10% Brightening Serum 30ml', title: 'Morning skincare routine 7-day check-in', url: 'https://shopee.co.id/video/sample-2' },
      { product: 'Portable Bi-Color LED Studio Fill Light', title: 'Desk lighting upgrade under Rp 200k', url: 'https://www.facebook.com/reel/sample-3' },
      { product: 'Insulated Matte Navy Stainless Tumbler 1180ml', title: 'Ice retention 18-hour stress test', url: 'https://www.tiktok.com/@florkaris.gear/video/sample-4' },
    ];

    const baseDate = new Date(`${todayWib}T00:00:00Z`);
    for (let offset = 13; offset >= 1; offset--) {
      const dateStr = new Date(baseDate.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
      sampleAccs.forEach((acc, idx) => {
        const prod = sampleProds[(offset + idx) % sampleProds.length];
        const posted = (offset + idx) % 5 !== 0;
        store.records.push({
          id: window.crypto.randomUUID(),
          user_id: userId,
          account_id: acc.id,
          account_username: acc.username,
          platform: acc.platform,
          daily_target: acc.daily_target,
          post_date: dateStr,
          product_name: prod.product,
          video_title: prod.title,
          post_url: posted ? prod.url : '',
          status: posted ? 'Posted' : 'Not Posted',
          notes: posted ? 'Published on schedule' : 'Pending edit',
          created_at: now,
          updated_at: now,
        });
      });
    }
    store.records.push({
      id: window.crypto.randomUUID(),
      user_id: userId,
      account_id: sampleAccs[0].id,
      account_username: sampleAccs[0].username,
      platform: sampleAccs[0].platform,
      daily_target: sampleAccs[0].daily_target,
      post_date: todayWib,
      product_name: sampleProds[0].product,
      video_title: 'Creator mic outdoor wind test',
      post_url: sampleProds[0].url,
      status: 'Posted',
      notes: '1 of 2 daily slots completed',
      created_at: now,
      updated_at: now,
    });
    writeStore(store);
    return { ok: true } as T;
  }

  // Accounts
  const userAccounts = store.accounts.filter((a) => a.user_id === userId);
  const userRecords = store.records.filter((r) => r.user_id === userId);

  if (path === '/api/accounts' && method === 'GET') {
    const today = url.searchParams.get('date') || getWibToday();
    const platform = url.searchParams.get('platform') || '';
    const search = (url.searchParams.get('search') || '').toLowerCase();

    const accounts = userAccounts
      .filter((a) => (!platform || platform === 'All' || a.platform === platform))
      .filter((a) => (!search || a.username.toLowerCase().includes(search)))
      .map((acc) => ({
        ...acc,
        posted_today: userRecords.filter(
          (r) => r.account_id === acc.id && r.post_date === today && r.status === 'Posted'
        ).length,
      }));
    return { accounts, date: today } as T;
  }

  if (path === '/api/accounts' && method === 'POST') {
    const now = new Date().toISOString();
    const acc: SocialAccount = {
      id: window.crypto.randomUUID(),
      user_id: userId,
      username: String(body.username || '').trim(),
      platform: body.platform as SocialAccount['platform'],
      daily_target: Number(body.daily_target ?? 1),
      status: (body.status as 'Active' | 'Inactive') || 'Active',
      created_at: now,
      updated_at: now,
    };
    store.accounts.unshift(acc);
    writeStore(store);
    return { account: acc } as T;
  }

  if (path.startsWith('/api/accounts/') && method === 'PATCH') {
    const id = path.split('/').pop()!;
    const acc = store.accounts.find((a) => a.id === id && a.user_id === userId);
    if (!acc) throw makeHttpError('Social media account not found.', 404);
    if (body.username !== undefined) acc.username = String(body.username).trim();
    if (body.platform !== undefined) acc.platform = body.platform as SocialAccount['platform'];
    if (body.daily_target !== undefined) acc.daily_target = Number(body.daily_target);
    if (body.status !== undefined) acc.status = body.status as 'Active' | 'Inactive';
    acc.updated_at = new Date().toISOString();
    store.records.forEach((r) => {
      if (r.account_id === acc.id) {
        r.account_username = acc.username;
        r.platform = acc.platform;
        r.daily_target = acc.daily_target;
      }
    });
    writeStore(store);
    return { account: acc } as T;
  }

  if (path.startsWith('/api/accounts/') && method === 'DELETE') {
    const id = path.split('/').pop()!;
    store.accounts = store.accounts.filter((a) => !(a.id === id && a.user_id === userId));
    store.records = store.records.filter((r) => !(r.account_id === id && r.user_id === userId));
    writeStore(store);
    return { ok: true } as T;
  }

  // Records
  if (path === '/api/records' && method === 'GET') {
    const date = url.searchParams.get('date');
    const records = userRecords
      .filter((r) => (!date || r.post_date === date))
      .sort((a, b) => (b.post_date + b.created_at).localeCompare(a.post_date + a.created_at));
    return { records } as T;
  }

  if (path === '/api/records' && method === 'POST') {
    const accountId = String(body.account_id || '');
    const postDate = String(body.post_date || getWibToday());
    const acc = userAccounts.find((a) => a.id === accountId);
    if (!acc) throw makeHttpError('Selected social media account not found.', 404);

    const existing = userRecords.filter((r) => r.account_id === accountId && r.post_date === postDate);
    if (existing.length > 0 && !body.allowMultiple) {
      throw makeHttpError(
        `A record for ${acc.username} on ${postDate} already exists. Edit the existing record or confirm adding another post toward the daily target (${existing.length}/${acc.daily_target}).`,
        409,
        {
          code: 'DUPLICATE_ACCOUNT_DATE',
          duplicateRecordId: existing[0].id,
          existingCount: existing.length,
          dailyTarget: acc.daily_target,
        }
      );
    }

    const now = new Date().toISOString();
    const rec: PostingRecord = {
      id: window.crypto.randomUUID(),
      user_id: userId,
      account_id: acc.id,
      account_username: acc.username,
      platform: acc.platform,
      daily_target: acc.daily_target,
      post_date: postDate,
      product_name: String(body.product_name || '').trim(),
      video_title: String(body.video_title || '').trim(),
      post_url: String(body.post_url || '').trim(),
      status: (body.status as 'Posted' | 'Not Posted') || 'Posted',
      notes: String(body.notes || '').trim(),
      created_at: now,
      updated_at: now,
    };
    store.records.unshift(rec);
    writeStore(store);
    return { record: rec } as T;
  }

  if (path.startsWith('/api/records/') && method === 'PATCH') {
    const id = path.split('/').pop()!;
    const rec = store.records.find((r) => r.id === id && r.user_id === userId);
    if (!rec) throw makeHttpError('Posting record not found.', 404);
    if (body.account_id !== undefined) {
      const acc = userAccounts.find((a) => a.id === String(body.account_id));
      if (acc) {
        rec.account_id = acc.id;
        rec.account_username = acc.username;
        rec.platform = acc.platform;
        rec.daily_target = acc.daily_target;
      }
    }
    if (body.post_date !== undefined) rec.post_date = String(body.post_date);
    if (body.product_name !== undefined) rec.product_name = String(body.product_name).trim();
    if (body.video_title !== undefined) rec.video_title = String(body.video_title).trim();
    if (body.post_url !== undefined) rec.post_url = String(body.post_url).trim();
    if (body.status !== undefined) rec.status = body.status as 'Posted' | 'Not Posted';
    if (body.notes !== undefined) rec.notes = String(body.notes).trim();
    rec.updated_at = new Date().toISOString();
    writeStore(store);
    return { record: rec } as T;
  }

  if (path.startsWith('/api/records/') && method === 'DELETE') {
    const id = path.split('/').pop()!;
    store.records = store.records.filter((r) => !(r.id === id && r.user_id === userId));
    writeStore(store);
    return { ok: true } as T;
  }

  // Dashboard & Reports
  if (path === '/api/dashboard' && method === 'GET') {
    const today = url.searchParams.get('date') || getWibToday();
    return computeDashboardFromRows(userAccounts, userRecords, today) as T;
  }

  if (path === '/api/reports' && method === 'GET') {
    const today = getWibToday();
    const endDate = url.searchParams.get('endDate') || today;
    const defaultStart = new Date(new Date(`${endDate}T00:00:00Z`).getTime() - 29 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const startDate = url.searchParams.get('startDate') || defaultStart;
    return computeReportsFromRows(userAccounts, userRecords, startDate, endDate) as T;
  }

  // Product Radar
  if (path === '/api/radar/products' && method === 'GET') {
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const platform = url.searchParams.get('platform') || 'All';
    const category = url.searchParams.get('category') || 'All';
    const favIds = new Set(store.favorites.filter((f) => f.user_id === userId).map((f) => f.product_id));
    const trackedIds = new Set(
      store.tracked.filter((t) => t.user_id === userId && t.product_id).map((t) => t.product_id!)
    );

    const items = SAMPLE_RADAR_CATALOG.filter((p) => platform === 'All' || p.platform === platform)
      .filter((p) => category === 'All' || p.category === category)
      .filter(
        (p) =>
          !search ||
          p.name.toLowerCase().includes(search) ||
          p.category.toLowerCase().includes(search)
      )
      .map((p) => ({
        ...p,
        isFavorite: favIds.has(p.id),
        isTracked: trackedIds.has(p.id),
      }));

    const categories = Array.from(new Set(SAMPLE_RADAR_CATALOG.map((p) => p.category))).sort();
    return { products: items, categories, meta: { usingSampleData: true } } as T;
  }

  if (path.startsWith('/api/radar/favorites/') && method === 'POST') {
    const productId = path.split('/').pop()!;
    const idx = store.favorites.findIndex((f) => f.user_id === userId && f.product_id === productId);
    if (idx >= 0) {
      store.favorites.splice(idx, 1);
      writeStore(store);
      return { isFavorite: false } as T;
    }
    store.favorites.push({ user_id: userId, product_id: productId });
    writeStore(store);
    return { isFavorite: true } as T;
  }

  if (path === '/api/radar/tracked' && method === 'GET') {
    return { tracked: store.tracked.filter((t) => t.user_id === userId) } as T;
  }

  if (path === '/api/radar/tracked' && method === 'POST') {
    const now = new Date().toISOString();
    const item = {
      id: window.crypto.randomUUID(),
      user_id: userId,
      product_id: body.product_id ? String(body.product_id) : null,
      product_name: String(body.product_name || '').trim(),
      platform: (body.platform as 'Shopee' | 'TikTok') || 'TikTok',
      product_url: String(body.product_url || '').trim(),
      target_posts: Number(body.target_posts ?? 1),
      status: 'Queued' as const,
      notes: String(body.notes || '').trim(),
      created_at: now,
      updated_at: now,
    };
    store.tracked.unshift(item);
    writeStore(store);
    return { item } as T;
  }

  if (path.startsWith('/api/radar/tracked/') && method === 'PATCH') {
    const id = path.split('/').pop()!;
    const item = store.tracked.find((t) => t.id === id && t.user_id === userId);
    if (!item) throw makeHttpError('Tracked product not found.', 404);
    if (body.status !== undefined) item.status = body.status as TrackedProduct['status'];
    if (body.target_posts !== undefined) item.target_posts = Number(body.target_posts);
    if (body.notes !== undefined) item.notes = String(body.notes);
    item.updated_at = new Date().toISOString();
    writeStore(store);
    return { item } as T;
  }

  if (path.startsWith('/api/radar/tracked/') && method === 'DELETE') {
    const id = path.split('/').pop()!;
    store.tracked = store.tracked.filter((t) => !(t.id === id && t.user_id === userId));
    writeStore(store);
    return { ok: true } as T;
  }

  // Reminders
  let pref = store.preferences.find((p) => p.user_id === userId);
  if (!pref) {
    pref = {
      user_id: userId,
      enabled: true,
      reminder_times: ['10:00', '13:00', '19:00'],
      in_app_fallback: true,
    };
    store.preferences.push(pref);
    writeStore(store);
  }

  if (path === '/api/reminders' && method === 'GET') {
    const res: RemindersResponse = {
      preferences: {
        enabled: pref.enabled,
        reminder_times: pref.reminder_times,
        timezone: 'Asia/Jakarta',
        in_app_fallback: pref.in_app_fallback,
      },
      pushConfig: {
        vapidConfigured: false,
        vapidPublicKey: '',
        subscriptionCount: 0,
      },
      inAppReminders: store.inAppReminders.filter((r) => r.user_id === userId),
    };
    return res as T;
  }

  if (path === '/api/reminders/preferences' && method === 'PUT') {
    pref.enabled = Boolean(body.enabled);
    if (Array.isArray(body.reminder_times)) {
      pref.reminder_times = body.reminder_times.map(String);
    }
    writeStore(store);
    return {
      preferences: {
        enabled: pref.enabled,
        reminder_times: pref.reminder_times,
        timezone: 'Asia/Jakarta',
        in_app_fallback: true,
      },
    } as T;
  }

  if (path === '/api/reminders/test' && method === 'POST') {
    const today = getWibToday();
    const pending = userAccounts.filter((a) => {
      if (a.status !== 'Active') return false;
      const done = userRecords.filter(
        (r) => r.account_id === a.id && r.post_date === today && r.status === 'Posted'
      ).length;
      return done < a.daily_target;
    });
    const reminder = {
      id: window.crypto.randomUUID(),
      user_id: userId,
      title: pending.length > 0 ? 'Posting Reminder (Check)' : 'All Daily Targets Complete',
      message:
        pending.length > 0
          ? `${pending.length} active account(s) still have remaining daily video targets today.`
          : 'All active accounts have met their posting targets for today.',
      slot_time: 'Test',
      reminder_date: today,
      is_read: 0,
      delivery_channel: 'in_app',
      created_at: new Date().toISOString(),
    };
    store.inAppReminders.unshift(reminder);
    writeStore(store);
    return {
      ok: true,
      inAppReminders: store.inAppReminders.filter((r) => r.user_id === userId),
    } as T;
  }

  if (path.startsWith('/api/reminders/in-app/') && path.endsWith('/read') && method === 'PATCH') {
    const id = path.split('/')[4];
    const item = store.inAppReminders.find((r) => r.id === id && r.user_id === userId);
    if (item) item.is_read = 1;
    writeStore(store);
    return { ok: true } as T;
  }

  if (path === '/api/reminders/in-app/read-all' && method === 'POST') {
    store.inAppReminders.forEach((r) => {
      if (r.user_id === userId) r.is_read = 1;
    });
    writeStore(store);
    return { ok: true } as T;
  }

  return { ok: true } as T;
}
