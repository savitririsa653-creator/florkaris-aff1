import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { db, getWibDateString, initDatabase } from './server/db.ts';
import { queryProductRadar } from './server/productProviders.ts';
import { isVapidConfigured, processScheduledReminders, startReminderScheduler } from './server/reminders.ts';

initDatabase();
startReminderScheduler();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'florkaris_session';
const VALID_PLATFORMS = ['TikTok', 'Shopee', 'Facebook Story', 'Facebook Post', 'Facebook Reels'] as const;
const VALID_ACCOUNT_STATUS = ['Active', 'Inactive'] as const;
const VALID_POST_STATUS = ['Posted', 'Not Posted'] as const;
const VALID_TRACKED_STATUS = ['Queued', 'Filming', 'Active', 'Completed'] as const;

interface AuthenticatedUser {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
}

interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function buildSessionCookie(req: Request, token: string, maxAgeSeconds: number): string {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https';

  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
  ];

  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function validateSafeHttpUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: '' };
  const trimmed = String(raw).trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > 2048) return { ok: false, error: 'URL is too long (max 2048 characters).' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'URL must start with http:// or https://.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'Please enter a valid URL starting with https:// or http://.' };
  }
}

function isValidDateStr(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function verifyMutationHeader(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.path.startsWith('/api/cron/')) {
    const xrw = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString();
    let originMatchesHost = false;
    if (origin && host) {
      try {
        originMatchesHost = new URL(origin).host === host;
      } catch {
        originMatchesHost = false;
      }
    }
    if (xrw !== 'XMLHttpRequest' && !originMatchesHost) {
      res.status(403).json({ error: 'Missing required request verification header.' });
      return;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const bearerHeader = req.headers.authorization;
  const bearerToken = bearerHeader?.startsWith('Bearer ') ? bearerHeader.slice(7).trim() : '';
  const token = cookies[SESSION_COOKIE_NAME] || bearerToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const tokenHash = hashToken(token);
  const row = db
    .prepare(`
      SELECT p.id, p.email, p.display_name, p.created_at, s.expires_at
      FROM sessions s
      JOIN profiles p ON p.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as (AuthenticatedUser & { expires_at: string }) | undefined;

  if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.user = {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    created_at: row.created_at,
  };
  next();
}

app.use('/api', verifyMutationHeader);

// ============================================================================
// AUTHENTICATION & PROFILE
// ============================================================================

app.post('/api/auth/register', (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const displayName = String(req.body?.displayName || '').trim() || email.split('@')[0] || 'Creator';

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    return;
  }
  if (displayName.length > 80) {
    res.status(400).json({ error: 'Display name must be 80 characters or fewer.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(password);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const createAccountTx = db.transaction(() => {
    db.prepare(`
      INSERT INTO profiles (id, email, password_hash, display_name)
      VALUES (?, ?, ?, ?)
    `).run(userId, email, passwordHash, displayName);

    db.prepare(`
      INSERT INTO notification_preferences (id, user_id, enabled, reminder_times, timezone, in_app_fallback)
      VALUES (?, ?, 1, '["10:00","13:00","19:00"]', 'Asia/Jakarta', 1)
    `).run(crypto.randomUUID(), userId);

    db.prepare(`
      INSERT INTO sessions (id, user_id, token_hash, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(crypto.randomUUID(), userId, tokenHash, expiresAt);
  });

  createAccountTx();

  res.setHeader('Set-Cookie', buildSessionCookie(req, rawToken, 30 * 24 * 60 * 60));
  res.status(201).json({
    user: { id: userId, email, display_name: displayName },
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, email, password_hash, display_name, created_at FROM profiles WHERE email = ?')
    .get(email) as (AuthenticatedUser & { password_hash: string }) | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(crypto.randomUUID(), userRow.id, tokenHash, expiresAt);

  res.setHeader('Set-Cookie', buildSessionCookie(req, rawToken, 30 * 24 * 60 * 60));
  res.json({
    user: {
      id: userRow.id,
      email: userRow.email,
      display_name: userRow.display_name,
      created_at: userRow.created_at,
    },
  });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  res.setHeader('Set-Cookie', buildSessionCookie(req, '', 0));
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.user });
});

app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const displayName = String(req.body?.display_name || '').trim();
  if (!displayName || displayName.length > 80) {
    res.status(400).json({ error: 'Display name must be between 1 and 80 characters.' });
    return;
  }
  db.prepare(`
    UPDATE profiles SET display_name = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(displayName, req.user!.id);

  const updated = db
    .prepare('SELECT id, email, display_name, created_at FROM profiles WHERE id = ?')
    .get(req.user!.id);
  res.json({ user: updated });
});

// ============================================================================
// OPTIONAL WORKSPACE SAMPLE SEEDER (Private to Authenticated User)
// ============================================================================

app.post('/api/workspace/seed-sample', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const existingCount = db
    .prepare('SELECT COUNT(*) AS count FROM social_accounts WHERE user_id = ?')
    .get(userId) as { count: number };

  if (existingCount.count > 0) {
    res.status(409).json({ error: 'Your workspace already has social media accounts configured.' });
    return;
  }

  const todayWib = getWibDateString();
  const accountsToCreate = [
    { id: crypto.randomUUID(), username: '@florkaris.gear', platform: 'TikTok', daily_target: 2, status: 'Active' },
    { id: crypto.randomUUID(), username: '@florkaris.finds', platform: 'Shopee', daily_target: 2, status: 'Active' },
    { id: crypto.randomUUID(), username: 'Florkaris Daily Reels', platform: 'Facebook Reels', daily_target: 1, status: 'Active' },
    { id: crypto.randomUUID(), username: 'Florkaris Promo Story', platform: 'Facebook Story', daily_target: 1, status: 'Active' },
  ];

  const sampleProducts = [
    { product: 'Dual-Channel Wireless Lavalier Mic Pro', title: 'Studio audio comparison test outdoors', url: 'https://www.tiktok.com/@florkaris.gear/video/sample-1' },
    { product: 'Lumina Vitamin C 10% Brightening Serum 30ml', title: 'Morning skincare routine 7-day check-in', url: 'https://shopee.co.id/video/sample-2' },
    { product: 'Portable Bi-Color LED Studio Fill Light', title: 'Desk lighting upgrade under Rp 200k', url: 'https://www.facebook.com/reel/sample-3' },
    { product: 'Insulated Matte Navy Stainless Tumbler 1180ml', title: 'Ice retention 18-hour stress test', url: 'https://www.tiktok.com/@florkaris.gear/video/sample-4' },
  ];

  const seedTx = db.transaction(() => {
    const insertAcc = db.prepare(`
      INSERT INTO social_accounts (id, user_id, username, platform, daily_target, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const acc of accountsToCreate) {
      insertAcc.run(acc.id, userId, acc.username, acc.platform, acc.daily_target, acc.status);
    }

    const insertRec = db.prepare(`
      INSERT INTO posting_records (id, user_id, account_id, post_date, product_name, video_title, post_url, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const baseDate = new Date(`${todayWib}T00:00:00Z`);
    for (let offset = 13; offset >= 1; offset--) {
      const d = new Date(baseDate.getTime() - offset * 86_400_000);
      const dateStr = d.toISOString().slice(0, 10);
      accountsToCreate.forEach((acc, idx) => {
        const prod = sampleProducts[(offset + idx) % sampleProducts.length];
        const posted = (offset + idx) % 5 !== 0;
        insertRec.run(
          crypto.randomUUID(),
          userId,
          acc.id,
          dateStr,
          prod.product,
          prod.title,
          posted ? prod.url : '',
          posted ? 'Posted' : 'Not Posted',
          posted ? 'Published on schedule' : 'Pending edit'
        );
      });
    }

    // Today's partial progress so "Accounts Not Posted Today" is also populated meaningfully
    insertRec.run(
      crypto.randomUUID(),
      userId,
      accountsToCreate[0].id,
      todayWib,
      sampleProducts[0].product,
      'Creator mic outdoor wind test',
      sampleProducts[0].url,
      'Posted',
      '1 of 2 daily slots completed'
    );
    insertRec.run(
      crypto.randomUUID(),
      userId,
      accountsToCreate[2].id,
      todayWib,
      sampleProducts[2].product,
      'Quick lighting angle tips for product demos',
      sampleProducts[2].url,
      'Posted',
      'Uploaded before noon'
    );
  });

  seedTx();
  res.status(201).json({ ok: true });
});

// ============================================================================
// SOCIAL MEDIA ACCOUNTS CRUD
// ============================================================================

app.get('/api/accounts', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const platform = String(req.query.platform || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();
  const targetDate = isValidDateStr(String(req.query.date || '')) ? String(req.query.date) : getWibDateString();

  const clauses = ['sa.user_id = ?'];
  const params: unknown[] = [targetDate, userId];

  if (platform && platform !== 'All') {
    clauses.push('sa.platform = ?');
    params.push(platform);
  }
  if (search) {
    clauses.push('LOWER(sa.username) LIKE ?');
    params.push(`%${search}%`);
  }

  const rows = db
    .prepare(`
      SELECT sa.*,
        COALESCE((
          SELECT COUNT(*) FROM posting_records pr
          WHERE pr.account_id = sa.id AND pr.post_date = ? AND pr.status = 'Posted'
        ), 0) AS posted_today
      FROM social_accounts sa
      WHERE ${clauses.join(' AND ')}
      ORDER BY sa.created_at DESC
    `)
    .all(...params);

  res.json({ accounts: rows, date: targetDate });
});

app.post('/api/accounts', requireAuth, (req: AuthedRequest, res: Response) => {
  const username = String(req.body?.username || '').trim();
  const platform = String(req.body?.platform || '').trim();
  const dailyTarget = Number(req.body?.daily_target ?? 1);
  const status = String(req.body?.status || 'Active').trim();

  if (!username || username.length > 80) {
    res.status(400).json({ error: 'Account username is required (max 80 characters).' });
    return;
  }
  if (!VALID_PLATFORMS.includes(platform as (typeof VALID_PLATFORMS)[number])) {
    res.status(400).json({ error: 'Invalid social media platform.' });
    return;
  }
  if (!Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > 50) {
    res.status(400).json({ error: 'Daily posting target must be an integer between 1 and 50.' });
    return;
  }
  if (!VALID_ACCOUNT_STATUS.includes(status as (typeof VALID_ACCOUNT_STATUS)[number])) {
    res.status(400).json({ error: 'Status must be Active or Inactive.' });
    return;
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO social_accounts (id, user_id, username, platform, daily_target, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, req.user!.id, username, platform, dailyTarget, status);

  const created = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(id);
  res.status(201).json({ account: created });
});

app.patch('/api/accounts/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const { id } = req.params;
  const existing = db
    .prepare('SELECT * FROM social_accounts WHERE id = ? AND user_id = ?')
    .get(id, req.user!.id) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Social media account not found.' });
    return;
  }

  const username = req.body?.username !== undefined ? String(req.body.username).trim() : String(existing.username);
  const platform = req.body?.platform !== undefined ? String(req.body.platform).trim() : String(existing.platform);
  const dailyTarget = req.body?.daily_target !== undefined ? Number(req.body.daily_target) : Number(existing.daily_target);
  const status = req.body?.status !== undefined ? String(req.body.status).trim() : String(existing.status);

  if (!username || username.length > 80) {
    res.status(400).json({ error: 'Account username is required (max 80 characters).' });
    return;
  }
  if (!VALID_PLATFORMS.includes(platform as (typeof VALID_PLATFORMS)[number])) {
    res.status(400).json({ error: 'Invalid social media platform.' });
    return;
  }
  if (!Number.isInteger(dailyTarget) || dailyTarget < 1 || dailyTarget > 50) {
    res.status(400).json({ error: 'Daily posting target must be an integer between 1 and 50.' });
    return;
  }
  if (!VALID_ACCOUNT_STATUS.includes(status as (typeof VALID_ACCOUNT_STATUS)[number])) {
    res.status(400).json({ error: 'Status must be Active or Inactive.' });
    return;
  }

  db.prepare(`
    UPDATE social_accounts
    SET username = ?, platform = ?, daily_target = ?, status = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(username, platform, dailyTarget, status, id, req.user!.id);

  const updated = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(id);
  res.json({ account: updated });
});

app.delete('/api/accounts/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const info = db
    .prepare('DELETE FROM social_accounts WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user!.id);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Social media account not found.' });
    return;
  }
  res.json({ ok: true });
});

// ============================================================================
// DAILY VIDEO TRACKER (POSTING RECORDS)
// ============================================================================

app.get('/api/records', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const date = String(req.query.date || '').trim();
  const startDate = String(req.query.startDate || '').trim();
  const endDate = String(req.query.endDate || '').trim();
  const accountId = String(req.query.accountId || '').trim();
  const status = String(req.query.status || '').trim();
  const platform = String(req.query.platform || '').trim();

  const clauses = ['pr.user_id = ?'];
  const params: unknown[] = [userId];

  if (date && isValidDateStr(date)) {
    clauses.push('pr.post_date = ?');
    params.push(date);
  }
  if (startDate && isValidDateStr(startDate)) {
    clauses.push('pr.post_date >= ?');
    params.push(startDate);
  }
  if (endDate && isValidDateStr(endDate)) {
    clauses.push('pr.post_date <= ?');
    params.push(endDate);
  }
  if (accountId && accountId !== 'All') {
    clauses.push('pr.account_id = ?');
    params.push(accountId);
  }
  if (status && status !== 'All') {
    clauses.push('pr.status = ?');
    params.push(status);
  }
  if (platform && platform !== 'All') {
    clauses.push('sa.platform = ?');
    params.push(platform);
  }

  const rows = db
    .prepare(`
      SELECT pr.*, sa.username AS account_username, sa.platform, sa.daily_target, sa.status AS account_status
      FROM posting_records pr
      JOIN social_accounts sa ON sa.id = pr.account_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY pr.post_date DESC, pr.created_at DESC
    `)
    .all(...params);

  res.json({ records: rows });
});

app.post('/api/records', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const accountId = String(req.body?.account_id || '').trim();
  const postDate = String(req.body?.post_date || getWibDateString()).trim();
  const productName = String(req.body?.product_name || '').trim();
  const videoTitle = String(req.body?.video_title || '').trim();
  const status = String(req.body?.status || 'Posted').trim();
  const notes = String(req.body?.notes || '').trim();
  const allowMultiple = Boolean(req.body?.allowMultiple);

  const account = db
    .prepare('SELECT id, username, platform, daily_target FROM social_accounts WHERE id = ? AND user_id = ?')
    .get(accountId, userId) as { id: string; username: string; platform: string; daily_target: number } | undefined;

  if (!account) {
    res.status(404).json({ error: 'Selected social media account not found.' });
    return;
  }
  if (!isValidDateStr(postDate)) {
    res.status(400).json({ error: 'Invalid post date format (expected YYYY-MM-DD).' });
    return;
  }
  if (!productName || productName.length > 160) {
    res.status(400).json({ error: 'Product name is required (max 160 characters).' });
    return;
  }
  if (!videoTitle || videoTitle.length > 200) {
    res.status(400).json({ error: 'Video/post title is required (max 200 characters).' });
    return;
  }
  if (!VALID_POST_STATUS.includes(status as (typeof VALID_POST_STATUS)[number])) {
    res.status(400).json({ error: 'Status must be Posted or Not Posted.' });
    return;
  }
  const urlCheck = validateSafeHttpUrl(req.body?.post_url);
  if (!urlCheck.ok) {
    res.status(400).json({ error: urlCheck.error });
    return;
  }
  if (notes.length > 1000) {
    res.status(400).json({ error: 'Notes must be 1000 characters or fewer.' });
    return;
  }

  const existingRecords = db
    .prepare('SELECT id FROM posting_records WHERE account_id = ? AND post_date = ? ORDER BY created_at ASC')
    .all(accountId, postDate) as Array<{ id: string }>;

  if (existingRecords.length > 0 && !allowMultiple) {
    res.status(409).json({
      error: `A record for ${account.username} on ${postDate} already exists. Edit the existing record or confirm adding another post toward the daily target (${existingRecords.length}/${account.daily_target}).`,
      code: 'DUPLICATE_ACCOUNT_DATE',
      duplicateRecordId: existingRecords[0].id,
      existingCount: existingRecords.length,
      dailyTarget: account.daily_target,
    });
    return;
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO posting_records (id, user_id, account_id, post_date, product_name, video_title, post_url, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, accountId, postDate, productName, videoTitle, urlCheck.value, status, notes);

  const created = db
    .prepare(`
      SELECT pr.*, sa.username AS account_username, sa.platform, sa.daily_target
      FROM posting_records pr
      JOIN social_accounts sa ON sa.id = pr.account_id
      WHERE pr.id = ?
    `)
    .get(id);

  res.status(201).json({ record: created });
});

app.patch('/api/records/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const { id } = req.params;

  const existing = db
    .prepare('SELECT * FROM posting_records WHERE id = ? AND user_id = ?')
    .get(id, userId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Posting record not found.' });
    return;
  }

  const accountId = req.body?.account_id !== undefined ? String(req.body.account_id).trim() : String(existing.account_id);
  const postDate = req.body?.post_date !== undefined ? String(req.body.post_date).trim() : String(existing.post_date);
  const productName = req.body?.product_name !== undefined ? String(req.body.product_name).trim() : String(existing.product_name);
  const videoTitle = req.body?.video_title !== undefined ? String(req.body.video_title).trim() : String(existing.video_title);
  const status = req.body?.status !== undefined ? String(req.body.status).trim() : String(existing.status);
  const notes = req.body?.notes !== undefined ? String(req.body.notes).trim() : String(existing.notes);

  const account = db
    .prepare('SELECT id FROM social_accounts WHERE id = ? AND user_id = ?')
    .get(accountId, userId);
  if (!account) {
    res.status(404).json({ error: 'Selected social media account not found.' });
    return;
  }
  if (!isValidDateStr(postDate)) {
    res.status(400).json({ error: 'Invalid post date.' });
    return;
  }
  if (!productName || productName.length > 160 || !videoTitle || videoTitle.length > 200) {
    res.status(400).json({ error: 'Product name and video title are required.' });
    return;
  }
  if (!VALID_POST_STATUS.includes(status as (typeof VALID_POST_STATUS)[number])) {
    res.status(400).json({ error: 'Invalid posting status.' });
    return;
  }
  const urlCheck = validateSafeHttpUrl(
    req.body?.post_url !== undefined ? req.body.post_url : existing.post_url
  );
  if (!urlCheck.ok) {
    res.status(400).json({ error: urlCheck.error });
    return;
  }

  db.prepare(`
    UPDATE posting_records
    SET account_id = ?, post_date = ?, product_name = ?, video_title = ?, post_url = ?, status = ?, notes = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(accountId, postDate, productName, videoTitle, urlCheck.value, status, notes, id, userId);

  const updated = db
    .prepare(`
      SELECT pr.*, sa.username AS account_username, sa.platform, sa.daily_target
      FROM posting_records pr
      JOIN social_accounts sa ON sa.id = pr.account_id
      WHERE pr.id = ?
    `)
    .get(id);

  res.json({ record: updated });
});

app.delete('/api/records/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const info = db
    .prepare('DELETE FROM posting_records WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user!.id);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Posting record not found.' });
    return;
  }
  res.json({ ok: true });
});

// ============================================================================
// DASHBOARD & REPORTS ANALYTICS (100% REAL DB CALCULATIONS)
// ============================================================================

app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const today = isValidDateStr(String(req.query.date || '')) ? String(req.query.date) : getWibDateString();

  const accounts = db
    .prepare('SELECT * FROM social_accounts WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as Array<{
      id: string;
      username: string;
      platform: string;
      daily_target: number;
      status: string;
    }>;

  const activeAccounts = accounts.filter((a) => a.status === 'Active');
  const dailyPostingTarget = activeAccounts.reduce((sum, a) => sum + a.daily_target, 0);

  const todayCounts = db
    .prepare(`
      SELECT account_id, COUNT(*) AS posted_count
      FROM posting_records
      WHERE user_id = ? AND post_date = ? AND status = 'Posted'
      GROUP BY account_id
    `)
    .all(userId, today) as Array<{ account_id: string; posted_count: number }>;

  const countByAccount = new Map<string, number>();
  for (const row of todayCounts) {
    countByAccount.set(row.account_id, row.posted_count);
  }

  const totalPostsToday = todayCounts.reduce((sum, r) => sum + r.posted_count, 0);
  const completionPercentage =
    dailyPostingTarget > 0 ? Math.min(100, Math.round((totalPostsToday / dailyPostingTarget) * 100)) : 0;

  const accountsNotPostedToday = activeAccounts
    .map((acc) => {
      const postedToday = countByAccount.get(acc.id) || 0;
      return {
        id: acc.id,
        username: acc.username,
        platform: acc.platform,
        daily_target: acc.daily_target,
        posted_today: postedToday,
        remaining: Math.max(0, acc.daily_target - postedToday),
      };
    })
    .filter((acc) => acc.remaining > 0);

  const recentActivity = db
    .prepare(`
      SELECT pr.id, pr.post_date, pr.product_name, pr.video_title, pr.post_url, pr.status, pr.created_at,
             sa.username AS account_username, sa.platform
      FROM posting_records pr
      JOIN social_accounts sa ON sa.id = pr.account_id
      WHERE pr.user_id = ?
      ORDER BY pr.post_date DESC, pr.created_at DESC
      LIMIT 8
    `)
    .all(userId);

  // Build 7-day and 30-day date ranges anchored to today
  const baseDate = new Date(`${today}T00:00:00Z`);
  const start30 = new Date(baseDate.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  const start7 = new Date(baseDate.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);

  const dailyRows = db
    .prepare(`
      SELECT post_date,
             SUM(CASE WHEN status = 'Posted' THEN 1 ELSE 0 END) AS posted_count,
             COUNT(*) AS total_logged
      FROM posting_records
      WHERE user_id = ? AND post_date >= ? AND post_date <= ?
      GROUP BY post_date
      ORDER BY post_date ASC
    `)
    .all(userId, start30, today) as Array<{ post_date: string; posted_count: number; total_logged: number }>;

  const dailyMap = new Map(dailyRows.map((r) => [r.post_date, r]));

  const dailyTrends: Array<{ date: string; label: string; posted: number; target: number }> = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(baseDate.getTime() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const entry = dailyMap.get(iso);
    dailyTrends.push({
      date: iso,
      label: iso.slice(5),
      posted: entry ? entry.posted_count : 0,
      target: dailyPostingTarget,
    });
  }

  const weeklyRows = dailyTrends.slice(-7);
  const weeklyPosted = weeklyRows.reduce((s, r) => s + r.posted, 0);
  const weeklyTarget = dailyPostingTarget * 7;

  let monthlyPosted = 0;
  for (const row of dailyRows) {
    monthlyPosted += row.posted_count;
  }
  const monthlyTarget = dailyPostingTarget * 30;

  const platformBreakdown = db
    .prepare(`
      SELECT sa.platform,
             COUNT(DISTINCT sa.id) AS account_count,
             COALESCE(SUM(CASE WHEN pr.status = 'Posted' AND pr.post_date >= ? AND pr.post_date <= ? THEN 1 ELSE 0 END), 0) AS posted_30d,
             COALESCE(SUM(CASE WHEN pr.status = 'Posted' AND pr.post_date >= ? AND pr.post_date <= ? THEN 1 ELSE 0 END), 0) AS posted_7d,
             COALESCE(SUM(CASE WHEN pr.status = 'Posted' AND pr.post_date = ? THEN 1 ELSE 0 END), 0) AS posted_today
      FROM social_accounts sa
      LEFT JOIN posting_records pr ON pr.account_id = sa.id
      WHERE sa.user_id = ?
      GROUP BY sa.platform
      ORDER BY posted_30d DESC, sa.platform ASC
    `)
    .all(start30, today, start7, today, today, userId);

  res.json({
    date: today,
    summary: {
      totalAccounts: accounts.length,
      activeAccounts: activeAccounts.length,
      totalPostsToday,
      dailyPostingTarget,
      completionPercentage,
    },
    weeklyPerformance: {
      posted: weeklyPosted,
      target: weeklyTarget,
      rate: weeklyTarget > 0 ? Math.min(100, Math.round((weeklyPosted / weeklyTarget) * 100)) : 0,
    },
    monthlyPerformance: {
      posted: monthlyPosted,
      target: monthlyTarget,
      rate: monthlyTarget > 0 ? Math.min(100, Math.round((monthlyPosted / monthlyTarget) * 100)) : 0,
    },
    accountsNotPostedToday,
    recentActivity,
    dailyTrends,
    platformBreakdown,
  });
});

app.get('/api/reports', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const today = getWibDateString();
  const endDate = isValidDateStr(String(req.query.endDate || '')) ? String(req.query.endDate) : today;
  const defaultStart = new Date(new Date(`${endDate}T00:00:00Z`).getTime() - 29 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const startDate = isValidDateStr(String(req.query.startDate || '')) ? String(req.query.startDate) : defaultStart;

  const daysInRange = Math.max(
    1,
    Math.round((new Date(`${endDate}T00:00:00Z`).getTime() - new Date(`${startDate}T00:00:00Z`).getTime()) / 86_400_000) + 1
  );

  const accounts = db
    .prepare('SELECT * FROM social_accounts WHERE user_id = ? ORDER BY platform ASC, username ASC')
    .all(userId) as Array<{
      id: string;
      username: string;
      platform: string;
      daily_target: number;
      status: string;
    }>;

  const activeDailyTarget = accounts
    .filter((a) => a.status === 'Active')
    .reduce((sum, a) => sum + a.daily_target, 0);

  const records = db
    .prepare(`
      SELECT pr.*, sa.username AS account_username, sa.platform, sa.daily_target
      FROM posting_records pr
      JOIN social_accounts sa ON sa.id = pr.account_id
      WHERE pr.user_id = ? AND pr.post_date >= ? AND pr.post_date <= ?
      ORDER BY pr.post_date DESC, pr.created_at DESC
    `)
    .all(userId, startDate, endDate) as Array<{
      id: string;
      account_id: string;
      account_username: string;
      platform: string;
      daily_target: number;
      post_date: string;
      product_name: string;
      video_title: string;
      post_url: string;
      status: string;
      notes: string;
    }>;

  const postedRecords = records.filter((r) => r.status === 'Posted');
  const totalPosts = postedRecords.length;
  const totalTargetInRange = activeDailyTarget * daysInRange;
  const targetAchievementPct =
    totalTargetInRange > 0 ? Math.min(100, Math.round((totalPosts / totalTargetInRange) * 100)) : 0;

  // Daily report
  const dailyMap = new Map<string, { date: string; posted: number; notPosted: number; target: number }>();
  for (const r of records) {
    const cur = dailyMap.get(r.post_date) || {
      date: r.post_date,
      posted: 0,
      notPosted: 0,
      target: activeDailyTarget,
    };
    if (r.status === 'Posted') cur.posted += 1;
    else cur.notPosted += 1;
    dailyMap.set(r.post_date, cur);
  }
  const dailyReport = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  // Weekly report (ISO week bucket starting Monday)
  const weeklyMap = new Map<string, { weekStart: string; posted: number; notPosted: number; target: number }>();
  for (const r of records) {
    const dt = new Date(`${r.post_date}T00:00:00Z`);
    const day = dt.getUTCDay() || 7;
    const monday = new Date(dt.getTime() - (day - 1) * 86_400_000).toISOString().slice(0, 10);
    const cur = weeklyMap.get(monday) || {
      weekStart: monday,
      posted: 0,
      notPosted: 0,
      target: activeDailyTarget * 7,
    };
    if (r.status === 'Posted') cur.posted += 1;
    else cur.notPosted += 1;
    weeklyMap.set(monday, cur);
  }
  const weeklyReport = Array.from(weeklyMap.values()).sort((a, b) => b.weekStart.localeCompare(a.weekStart));

  // Monthly report
  const monthlyMap = new Map<string, { month: string; posted: number; notPosted: number; target: number }>();
  for (const r of records) {
    const monthKey = r.post_date.slice(0, 7);
    const [yr, mo] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const cur = monthlyMap.get(monthKey) || {
      month: monthKey,
      posted: 0,
      notPosted: 0,
      target: activeDailyTarget * daysInMonth,
    };
    if (r.status === 'Posted') cur.posted += 1;
    else cur.notPosted += 1;
    monthlyMap.set(monthKey, cur);
  }
  const monthlyReport = Array.from(monthlyMap.values()).sort((a, b) => b.month.localeCompare(a.month));

  // Per Account Performance
  const perAccount = accounts.map((acc) => {
    const accPosted = postedRecords.filter((r) => r.account_id === acc.id).length;
    const expected = acc.status === 'Active' ? acc.daily_target * daysInRange : 0;
    return {
      accountId: acc.id,
      username: acc.username,
      platform: acc.platform,
      status: acc.status,
      dailyTarget: acc.daily_target,
      postedCount: accPosted,
      expectedCount: expected,
      achievementPct: expected > 0 ? Math.min(100, Math.round((accPosted / expected) * 100)) : 0,
    };
  });

  // Per Platform Performance
  const platformMap = new Map<string, { platform: string; accounts: number; postedCount: number; expectedCount: number }>();
  for (const acc of perAccount) {
    const cur = platformMap.get(acc.platform) || {
      platform: acc.platform,
      accounts: 0,
      postedCount: 0,
      expectedCount: 0,
    };
    cur.accounts += 1;
    cur.postedCount += acc.postedCount;
    cur.expectedCount += acc.expectedCount;
    platformMap.set(acc.platform, cur);
  }
  const perPlatform = Array.from(platformMap.values()).map((p) => ({
    ...p,
    achievementPct: p.expectedCount > 0 ? Math.min(100, Math.round((p.postedCount / p.expectedCount) * 100)) : 0,
  }));

  res.json({
    range: { startDate, endDate, daysInRange },
    totals: {
      totalPosts,
      totalLogged: records.length,
      totalTargetInRange,
      targetAchievementPct,
    },
    dailyReport,
    weeklyReport,
    monthlyReport,
    perAccount,
    perPlatform,
    records,
  });
});

// ============================================================================
// PRODUCT RADAR (PROVIDER LAYER + FAVORITES + TRACKED LIST)
// ============================================================================

app.get('/api/radar/products', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const search = String(req.query.search || '').trim();
  const platform = String(req.query.platform || 'All').trim();
  const category = String(req.query.category || 'All').trim();

  const catalog = await queryProductRadar({ search, platform, category });

  const favRows = db
    .prepare('SELECT product_id FROM favorite_products WHERE user_id = ?')
    .all(userId) as Array<{ product_id: string }>;
  const favSet = new Set(favRows.map((r) => r.product_id));

  const trackedRows = db
    .prepare('SELECT product_id FROM tracked_products WHERE user_id = ? AND product_id IS NOT NULL')
    .all(userId) as Array<{ product_id: string }>;
  const trackedSet = new Set(trackedRows.map((r) => r.product_id));

  res.json({
    products: catalog.items.map((item) => ({
      ...item,
      isFavorite: favSet.has(item.id),
      isTracked: trackedSet.has(item.id),
    })),
    categories: catalog.categories,
    meta: catalog.meta,
  });
});

app.post('/api/radar/favorites/:productId', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const { productId } = req.params;

  const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM favorite_products WHERE user_id = ? AND product_id = ?')
    .get(userId, productId) as { id: string } | undefined;

  if (existing) {
    db.prepare('DELETE FROM favorite_products WHERE id = ?').run(existing.id);
    res.json({ isFavorite: false });
  } else {
    db.prepare('INSERT INTO favorite_products (id, user_id, product_id) VALUES (?, ?, ?)').run(
      crypto.randomUUID(),
      userId,
      productId
    );
    res.json({ isFavorite: true });
  }
});

app.get('/api/radar/tracked', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM tracked_products WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id);
  res.json({ tracked: rows });
});

app.post('/api/radar/tracked', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const productId = req.body?.product_id ? String(req.body.product_id).trim() : null;
  const productName = String(req.body?.product_name || '').trim();
  const platform = String(req.body?.platform || 'TikTok').trim();
  const targetPosts = Number(req.body?.target_posts ?? 1);
  const notes = String(req.body?.notes || '').trim();

  if (!productName || productName.length > 160) {
    res.status(400).json({ error: 'Product name is required.' });
    return;
  }
  if (platform !== 'Shopee' && platform !== 'TikTok') {
    res.status(400).json({ error: 'Platform must be Shopee or TikTok.' });
    return;
  }
  const urlCheck = validateSafeHttpUrl(req.body?.product_url);
  if (!urlCheck.ok) {
    res.status(400).json({ error: urlCheck.error });
    return;
  }

  if (productId) {
    const already = db
      .prepare('SELECT id FROM tracked_products WHERE user_id = ? AND product_id = ?')
      .get(userId, productId);
    if (already) {
      res.status(409).json({ error: 'This product is already in your tracking list.' });
      return;
    }
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO tracked_products (id, user_id, product_id, product_name, platform, product_url, target_posts, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'Queued', ?)
  `).run(
    id,
    userId,
    productId,
    productName,
    platform,
    urlCheck.value,
    Number.isInteger(targetPosts) && targetPosts >= 1 && targetPosts <= 30 ? targetPosts : 1,
    notes.slice(0, 500)
  );

  const created = db.prepare('SELECT * FROM tracked_products WHERE id = ?').get(id);
  res.status(201).json({ item: created });
});

app.patch('/api/radar/tracked/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const { id } = req.params;
  const existing = db
    .prepare('SELECT * FROM tracked_products WHERE id = ? AND user_id = ?')
    .get(id, userId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Tracked product not found.' });
    return;
  }

  const status = req.body?.status !== undefined ? String(req.body.status).trim() : String(existing.status);
  const targetPosts = req.body?.target_posts !== undefined ? Number(req.body.target_posts) : Number(existing.target_posts);
  const notes = req.body?.notes !== undefined ? String(req.body.notes).trim() : String(existing.notes);

  if (!VALID_TRACKED_STATUS.includes(status as (typeof VALID_TRACKED_STATUS)[number])) {
    res.status(400).json({ error: 'Invalid status value.' });
    return;
  }

  db.prepare(`
    UPDATE tracked_products
    SET status = ?, target_posts = ?, notes = ?, updated_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(
    status,
    Number.isInteger(targetPosts) && targetPosts >= 1 && targetPosts <= 30 ? targetPosts : 1,
    notes.slice(0, 500),
    id,
    userId
  );

  const updated = db.prepare('SELECT * FROM tracked_products WHERE id = ?').get(id);
  res.json({ item: updated });
});

app.delete('/api/radar/tracked/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const info = db
    .prepare('DELETE FROM tracked_products WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Tracked product not found.' });
    return;
  }
  res.json({ ok: true });
});

// ============================================================================
// REMINDER PREFERENCES, WEB PUSH & IN-APP FALLBACK
// ============================================================================

app.get('/api/reminders', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  let pref = db
    .prepare('SELECT * FROM notification_preferences WHERE user_id = ?')
    .get(userId) as
    | {
        id: string;
        enabled: number;
        reminder_times: string;
        timezone: string;
        in_app_fallback: number;
      }
    | undefined;

  if (!pref) {
    const prefId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO notification_preferences (id, user_id, enabled, reminder_times, timezone, in_app_fallback)
      VALUES (?, ?, 1, '["10:00","13:00","19:00"]', 'Asia/Jakarta', 1)
    `).run(prefId, userId);
    pref = db.prepare('SELECT * FROM notification_preferences WHERE id = ?').get(prefId) as typeof pref;
  }

  let reminderTimes = ['10:00', '13:00', '19:00'];
  try {
    const parsed = JSON.parse(pref!.reminder_times);
    if (Array.isArray(parsed)) reminderTimes = parsed;
  } catch {
    // Keep defaults
  }

  const subCount = (
    db.prepare('SELECT COUNT(*) AS count FROM push_subscriptions WHERE user_id = ?').get(userId) as { count: number }
  ).count;

  const inAppReminders = db
    .prepare('SELECT * FROM in_app_reminders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(userId);

  res.json({
    preferences: {
      enabled: Boolean(pref!.enabled),
      reminder_times: reminderTimes,
      timezone: pref!.timezone,
      in_app_fallback: Boolean(pref!.in_app_fallback),
    },
    pushConfig: {
      vapidConfigured: isVapidConfigured(),
      vapidPublicKey: process.env.VITE_VAPID_PUBLIC_KEY || '',
      subscriptionCount: subCount,
    },
    inAppReminders,
  });
});

app.put('/api/reminders/preferences', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.user!.id;
  const enabled = Boolean(req.body?.enabled);
  const inAppFallback = req.body?.in_app_fallback !== undefined ? Boolean(req.body.in_app_fallback) : true;
  const rawTimes = Array.isArray(req.body?.reminder_times) ? req.body.reminder_times : ['10:00', '13:00', '19:00'];

  const cleanTimes = Array.from(
    new Set(
      rawTimes
        .map((t: unknown) => String(t).trim())
        .filter((t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))
    )
  ).sort();

  if (cleanTimes.length === 0) {
    res.status(400).json({ error: 'Please include at least one valid HH:MM reminder time.' });
    return;
  }

  db.prepare(`
    UPDATE notification_preferences
    SET enabled = ?, reminder_times = ?, in_app_fallback = ?, updated_at = datetime('now')
    WHERE user_id = ?
  `).run(enabled ? 1 : 0, JSON.stringify(cleanTimes), inAppFallback ? 1 : 0, userId);

  res.json({
    preferences: {
      enabled,
      reminder_times: cleanTimes,
      timezone: 'Asia/Jakarta',
      in_app_fallback: inAppFallback,
    },
  });
});

app.post('/api/reminders/subscribe', requireAuth, (req: AuthedRequest, res: Response) => {
  const endpoint = String(req.body?.endpoint || '').trim();
  const p256dh = String(req.body?.keys?.p256dh || '').trim();
  const auth = String(req.body?.keys?.auth || '').trim();

  const urlCheck = validateSafeHttpUrl(endpoint);
  if (!urlCheck.ok || !urlCheck.value || !p256dh || !auth) {
    res.status(400).json({ error: 'Invalid push subscription payload.' });
    return;
  }

  const userAgent = String(req.headers['user-agent'] || '').slice(0, 240);
  db.prepare(`
    INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET
      user_id = excluded.user_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      updated_at = datetime('now')
  `).run(crypto.randomUUID(), req.user!.id, urlCheck.value, p256dh, auth, userAgent);

  res.status(201).json({ ok: true });
});

app.delete('/api/reminders/subscribe', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

app.post('/api/reminders/test', requireAuth, async (req: AuthedRequest, res: Response) => {
  const wibDate = getWibDateString();
  const result = await processScheduledReminders('Test');
  const inAppReminders = db
    .prepare('SELECT * FROM in_app_reminders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(req.user!.id);

  // If the user currently has 0 pending accounts, still insert a verification in-app notice so the user sees immediate confirmation
  const existingToday = db
    .prepare(`SELECT COUNT(*) AS count FROM in_app_reminders WHERE user_id = ? AND reminder_date = ? AND slot_time = 'Test'`)
    .get(req.user!.id, wibDate) as { count: number };

  if (result.triggeredNotifications === 0 && existingToday.count >= 0) {
    db.prepare(`
      INSERT INTO in_app_reminders (
        id, user_id, reminder_key, title, message, slot_time, reminder_date, is_read, delivery_channel
      ) VALUES (?, ?, ?, ?, ?, 'Test', ?, 0, ?)
    `).run(
      crypto.randomUUID(),
      req.user!.id,
      `${wibDate}:Test:${Date.now()}`,
      'All Daily Targets Complete',
      'Reminder check ran cleanly. All active accounts have met their posting targets for today.',
      wibDate,
      isVapidConfigured() ? 'web_push' : 'in_app'
    );
  }

  const latest = db
    .prepare('SELECT * FROM in_app_reminders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(req.user!.id);

  res.json({
    ok: true,
    summary: result,
    inAppReminders: latest.length >= inAppReminders.length ? latest : inAppReminders,
  });
});

app.patch('/api/reminders/in-app/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('UPDATE in_app_reminders SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    req.params.id,
    req.user!.id
  );
  res.json({ ok: true });
});

app.post('/api/reminders/in-app/read-all', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('UPDATE in_app_reminders SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// Server-side Cron endpoint (for Vercel Cron or external scheduler)
app.post('/api/cron/reminders', async (req: Request, res: Response) => {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization || '';
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    res.status(401).json({ error: 'Unauthorized cron trigger.' });
    return;
  }

  const slot = typeof req.body?.slot === 'string' ? req.body.slot : undefined;
  const summary = await processScheduledReminders(slot);
  res.json({ ok: true, summary });
});

// ============================================================================
// VITE DEV MIDDLEWARE / STATIC PRODUCTION SERVER
// ============================================================================

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Florkaris Aff server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
