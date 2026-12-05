import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  PostingRecord,
  RemindersResponse,
  SocialAccount,
  TrackedProduct,
} from '../types';
import {
  computeDashboardFromRows,
  computeReportsFromRows,
  SAMPLE_RADAR_CATALOG,
} from './analytics';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  );
}

function getSupabase(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createClient(
      String(import.meta.env.VITE_SUPABASE_URL),
      String(import.meta.env.VITE_SUPABASE_ANON_KEY)
    );
  }
  return cachedClient;
}

function getWibToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function makeErr(message: string, status = 400, extra: Record<string, unknown> = {}) {
  return { __localError: true, message, status, data: { error: message, ...extra } };
}

async function requireSessionUser() {
  const sb = getSupabase();
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) {
    throw makeErr('Authentication required.', 401);
  }
  return data.user;
}

export async function handleSupabaseRequest<T>(
  rawUrl: string,
  options: RequestInit = {}
): Promise<T> {
  const sb = getSupabase();
  const url = new URL(rawUrl, window.location.origin);
  const path = url.pathname;
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};

  if (path === '/api/auth/register' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const displayName = String(body.displayName || '').trim() || email.split('@')[0] || 'Creator';

    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error) throw makeErr(error.message, 400);
    if (!data.session || !data.user) {
      throw makeErr(
        'Check your email inbox to confirm your account before signing in.',
        400
      );
    }

    return {
      user: {
        id: data.user.id,
        email: data.user.email || email,
        display_name: displayName,
        created_at: data.user.created_at,
      },
    } as T;
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      throw makeErr(error?.message || 'Invalid email or password.', 401);
    }

    const { data: profile } = await sb
      .from('profiles')
      .select('display_name')
      .eq('id', data.user.id)
      .maybeSingle();

    return {
      user: {
        id: data.user.id,
        email: data.user.email || email,
        display_name:
          profile?.display_name ||
          (data.user.user_metadata?.display_name as string) ||
          email.split('@')[0],
        created_at: data.user.created_at,
      },
    } as T;
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    await sb.auth.signOut();
    return { ok: true } as T;
  }

  const authUser = await requireSessionUser();
  const userId = authUser.id;

  if (path === '/api/auth/me' && method === 'GET') {
    const { data: profile } = await sb
      .from('profiles')
      .select('display_name, email, created_at')
      .eq('id', userId)
      .maybeSingle();

    return {
      user: {
        id: userId,
        email: profile?.email || authUser.email || '',
        display_name:
          profile?.display_name ||
          (authUser.user_metadata?.display_name as string) ||
          'Creator',
        created_at: profile?.created_at || authUser.created_at,
      },
    } as T;
  }

  if (path === '/api/profile' && method === 'PATCH') {
    const displayName = String(body.display_name || '').trim();
    const { data, error } = await sb
      .from('profiles')
      .update({ display_name: displayName })
      .eq('id', userId)
      .select('id, email, display_name, created_at')
      .single();
    if (error) throw makeErr(error.message, 400);
    return { user: data } as T;
  }

  if (path === '/api/accounts' && method === 'GET') {
    const today = url.searchParams.get('date') || getWibToday();
    const platform = url.searchParams.get('platform') || '';
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();

    const [{ data: accs, error: accErr }, { data: todayRecs }] = await Promise.all([
      sb.from('social_accounts').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      sb.from('posting_records').select('account_id').eq('user_id', userId).eq('post_date', today).eq('status', 'Posted'),
    ]);

    if (accErr) throw makeErr(accErr.message, 400);
    const countMap = new Map<string, number>();
    for (const r of todayRecs || []) {
      countMap.set(r.account_id, (countMap.get(r.account_id) || 0) + 1);
    }

    const filtered = ((accs || []) as SocialAccount[])
      .filter((a) => !platform || platform === 'All' || a.platform === platform)
      .filter((a) => !search || a.username.toLowerCase().includes(search))
      .map((a) => ({ ...a, posted_today: countMap.get(a.id) || 0 }));

    return { accounts: filtered, date: today } as T;
  }

  if (path === '/api/accounts' && method === 'POST') {
    const { data, error } = await sb
      .from('social_accounts')
      .insert({
        user_id: userId,
        username: String(body.username || '').trim(),
        platform: body.platform,
        daily_target: Number(body.daily_target ?? 1),
        status: body.status || 'Active',
      })
      .select()
      .single();
    if (error) throw makeErr(error.message, 400);
    return { account: data } as T;
  }

  if (path.startsWith('/api/accounts/') && method === 'PATCH') {
    const id = path.split('/').pop()!;
    const { data, error } = await sb
      .from('social_accounts')
      .update({
        ...(body.username !== undefined ? { username: String(body.username).trim() } : {}),
        ...(body.platform !== undefined ? { platform: body.platform } : {}),
        ...(body.daily_target !== undefined ? { daily_target: Number(body.daily_target) } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw makeErr(error.message, 400);
    return { account: data } as T;
  }

  if (path.startsWith('/api/accounts/') && method === 'DELETE') {
    const id = path.split('/').pop()!;
    const { error } = await sb.from('social_accounts').delete().eq('id', id).eq('user_id', userId);
    if (error) throw makeErr(error.message, 400);
    return { ok: true } as T;
  }

  if (path === '/api/records' && method === 'GET') {
    const date = url.searchParams.get('date');
    let q = sb
      .from('posting_records')
      .select('*, social_accounts(username, platform, daily_target)')
      .eq('user_id', userId)
      .order('post_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (date) q = q.eq('post_date', date);
    const { data, error } = await q;
    if (error) throw makeErr(error.message, 400);

    const records = (data || []).map((row: Record<string, unknown>) => {
      const sa = row.social_accounts as { username: string; platform: string; daily_target: number } | null;
      return {
        ...row,
        account_username: sa?.username || '',
        platform: sa?.platform || 'TikTok',
        daily_target: sa?.daily_target || 1,
      };
    });
    return { records } as T;
  }

  if (path === '/api/records' && method === 'POST') {
    const accountId = String(body.account_id || '');
    const postDate = String(body.post_date || getWibToday());

    const { data: acc } = await sb
      .from('social_accounts')
      .select('id, username, daily_target')
      .eq('id', accountId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!acc) throw makeErr('Selected social media account not found.', 404);

    const { data: existing } = await sb
      .from('posting_records')
      .select('id')
      .eq('account_id', accountId)
      .eq('post_date', postDate);

    if ((existing?.length || 0) > 0 && !body.allowMultiple) {
      throw makeErr(
        `A record for ${acc.username} on ${postDate} already exists. Edit the existing record or confirm adding another post toward the daily target.`,
        409,
        {
          code: 'DUPLICATE_ACCOUNT_DATE',
          duplicateRecordId: existing![0].id,
          existingCount: existing!.length,
          dailyTarget: acc.daily_target,
        }
      );
    }

    const { data, error } = await sb
      .from('posting_records')
      .insert({
        user_id: userId,
        account_id: accountId,
        post_date: postDate,
        product_name: String(body.product_name || '').trim(),
        video_title: String(body.video_title || '').trim(),
        post_url: String(body.post_url || '').trim(),
        status: body.status || 'Posted',
        notes: String(body.notes || '').trim(),
      })
      .select()
      .single();
    if (error) throw makeErr(error.message, 400);
    return { record: data } as T;
  }

  if (path.startsWith('/api/records/') && method === 'PATCH') {
    const id = path.split('/').pop()!;
    const { data, error } = await sb
      .from('posting_records')
      .update({
        ...(body.account_id !== undefined ? { account_id: body.account_id } : {}),
        ...(body.post_date !== undefined ? { post_date: body.post_date } : {}),
        ...(body.product_name !== undefined ? { product_name: String(body.product_name).trim() } : {}),
        ...(body.video_title !== undefined ? { video_title: String(body.video_title).trim() } : {}),
        ...(body.post_url !== undefined ? { post_url: String(body.post_url).trim() } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.notes !== undefined ? { notes: String(body.notes).trim() } : {}),
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw makeErr(error.message, 400);
    return { record: data } as T;
  }

  if (path.startsWith('/api/records/') && method === 'DELETE') {
    const id = path.split('/').pop()!;
    const { error } = await sb.from('posting_records').delete().eq('id', id).eq('user_id', userId);
    if (error) throw makeErr(error.message, 400);
    return { ok: true } as T;
  }

  if (path === '/api/dashboard' || path === '/api/reports') {
    const [{ data: accs }, { data: recs }] = await Promise.all([
      sb.from('social_accounts').select('*').eq('user_id', userId),
      sb
        .from('posting_records')
        .select('*, social_accounts(username, platform, daily_target)')
        .eq('user_id', userId),
    ]);
    const accounts = (accs || []) as SocialAccount[];
    const records = (recs || []).map((row: Record<string, unknown>) => {
      const sa = row.social_accounts as { username: string; platform: string; daily_target: number } | null;
      return {
        ...row,
        account_username: sa?.username || '',
        platform: (sa?.platform || 'TikTok') as PostingRecord['platform'],
        daily_target: sa?.daily_target || 1,
      } as PostingRecord;
    });

    if (path === '/api/dashboard') {
      const today = url.searchParams.get('date') || getWibToday();
      return computeDashboardFromRows(accounts, records, today) as T;
    }

    const today = getWibToday();
    const endDate = url.searchParams.get('endDate') || today;
    const defaultStart = new Date(new Date(`${endDate}T00:00:00Z`).getTime() - 29 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const startDate = url.searchParams.get('startDate') || defaultStart;
    return computeReportsFromRows(accounts, records, startDate, endDate) as T;
  }

  if (path === '/api/workspace/seed-sample' && method === 'POST') {
    const { data: accs, error: accErr } = await sb
      .from('social_accounts')
      .insert([
        { user_id: userId, username: '@florkaris.gear', platform: 'TikTok', daily_target: 2, status: 'Active' },
        { user_id: userId, username: '@florkaris.finds', platform: 'Shopee', daily_target: 2, status: 'Active' },
        { user_id: userId, username: 'Florkaris Daily Reels', platform: 'Facebook Reels', daily_target: 1, status: 'Active' },
      ])
      .select();
    if (accErr || !accs) throw makeErr(accErr?.message || 'Unable to seed sample accounts.', 400);
    const todayWib = getWibToday();
    await sb.from('posting_records').insert({
      user_id: userId,
      account_id: accs[0].id,
      post_date: todayWib,
      product_name: 'Dual-Channel Wireless Lavalier Mic Pro',
      video_title: 'Creator mic outdoor wind test',
      post_url: 'https://www.tiktok.com/@florkaris.gear/video/sample-1',
      status: 'Posted',
      notes: 'Published on schedule',
    });
    return { ok: true } as T;
  }

  if (path === '/api/radar/products' && method === 'GET') {
    const [{ data: dbProducts }, { data: favs }, { data: tracked }] = await Promise.all([
      sb.from('products').select('*').order('trend_score', { ascending: false }),
      sb.from('favorite_products').select('product_id').eq('user_id', userId),
      sb.from('tracked_products').select('product_id').eq('user_id', userId),
    ]);
    const catalog = (dbProducts && dbProducts.length > 0 ? dbProducts : SAMPLE_RADAR_CATALOG) as typeof SAMPLE_RADAR_CATALOG;
    const favSet = new Set((favs || []).map((f: { product_id: string }) => f.product_id));
    const trackedSet = new Set((tracked || []).map((t: { product_id: string | null }) => t.product_id).filter(Boolean));
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const platform = url.searchParams.get('platform') || 'All';
    const category = url.searchParams.get('category') || 'All';

    const products = catalog
      .filter((p) => platform === 'All' || p.platform === platform)
      .filter((p) => category === 'All' || p.category === category)
      .filter((p) => !search || p.name.toLowerCase().includes(search) || p.category.toLowerCase().includes(search))
      .map((p) => ({
        ...p,
        isFavorite: favSet.has(p.id),
        isTracked: trackedSet.has(p.id),
      }));
    const categories = Array.from(new Set(catalog.map((p) => p.category))).sort();
    return { products, categories, meta: { usingSampleData: true } } as T;
  }

  if (path.startsWith('/api/radar/favorites/') && method === 'POST') {
    const productId = path.split('/').pop()!;
    const { data: existing } = await sb
      .from('favorite_products')
      .select('id')
      .eq('user_id', userId)
      .eq('product_id', productId)
      .maybeSingle();
    if (existing) {
      await sb.from('favorite_products').delete().eq('id', existing.id);
      return { isFavorite: false } as T;
    }
    await sb.from('favorite_products').insert({ user_id: userId, product_id: productId });
    return { isFavorite: true } as T;
  }

  if (path === '/api/radar/tracked' && method === 'GET') {
    const { data } = await sb.from('tracked_products').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    return { tracked: data || [] } as T;
  }

  if (path === '/api/radar/tracked' && method === 'POST') {
    const { data, error } = await sb
      .from('tracked_products')
      .insert({
        user_id: userId,
        product_id: body.product_id || null,
        product_name: String(body.product_name || '').trim(),
        platform: body.platform || 'TikTok',
        product_url: String(body.product_url || '').trim(),
        target_posts: Number(body.target_posts ?? 1),
        status: 'Queued',
        notes: String(body.notes || '').trim(),
      })
      .select()
      .single();
    if (error) throw makeErr(error.message, 400);
    return { item: data } as T;
  }

  if (path.startsWith('/api/radar/tracked/') && method === 'PATCH') {
    const id = path.split('/').pop()!;
    const { data, error } = await sb
      .from('tracked_products')
      .update({
        ...(body.status !== undefined ? { status: body.status as TrackedProduct['status'] } : {}),
        ...(body.target_posts !== undefined ? { target_posts: Number(body.target_posts) } : {}),
        ...(body.notes !== undefined ? { notes: String(body.notes) } : {}),
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw makeErr(error.message, 400);
    return { item: data } as T;
  }

  if (path.startsWith('/api/radar/tracked/') && method === 'DELETE') {
    const id = path.split('/').pop()!;
    await sb.from('tracked_products').delete().eq('id', id).eq('user_id', userId);
    return { ok: true } as T;
  }

  if (path === '/api/reminders' && method === 'GET') {
    const { data: pref } = await sb
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    const { count } = await sb
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);

    const res: RemindersResponse = {
      preferences: {
        enabled: pref?.enabled ?? true,
        reminder_times: pref?.reminder_times ?? ['10:00', '13:00', '19:00'],
        timezone: pref?.timezone ?? 'Asia/Jakarta',
        in_app_fallback: pref?.in_app_fallback ?? true,
      },
      pushConfig: {
        vapidConfigured: Boolean(import.meta.env.VITE_VAPID_PUBLIC_KEY),
        vapidPublicKey: String(import.meta.env.VITE_VAPID_PUBLIC_KEY || ''),
        subscriptionCount: count || 0,
      },
      inAppReminders: [],
    };
    return res as T;
  }

  if (path === '/api/reminders/preferences' && method === 'PUT') {
    const { error } = await sb
      .from('notification_preferences')
      .upsert({
        user_id: userId,
        enabled: Boolean(body.enabled),
        reminder_times: body.reminder_times || ['10:00', '13:00', '19:00'],
        in_app_fallback: true,
      });
    if (error) throw makeErr(error.message, 400);
    return { preferences: body } as T;
  }

  if (path === '/api/reminders/subscribe' && method === 'POST') {
    const keys = (body.keys || {}) as { p256dh?: string; auth?: string };
    await sb.from('push_subscriptions').upsert({
      user_id: userId,
      endpoint: String(body.endpoint || ''),
      p256dh: String(keys.p256dh || ''),
      auth: String(keys.auth || ''),
    });
    return { ok: true } as T;
  }

  return { ok: true } as T;
}
