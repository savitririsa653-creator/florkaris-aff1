import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'florkaris.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT 'Affiliate Creator',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS social_accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      username TEXT NOT NULL,
      platform TEXT NOT NULL CHECK (
        platform IN ('TikTok', 'Shopee', 'Facebook Story', 'Facebook Post', 'Facebook Reels')
      ),
      daily_target INTEGER NOT NULL DEFAULT 1 CHECK (daily_target >= 1 AND daily_target <= 50),
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_social_accounts_user ON social_accounts(user_id);
    CREATE INDEX IF NOT EXISTS idx_social_accounts_platform ON social_accounts(user_id, platform);

    CREATE TABLE IF NOT EXISTS posting_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
      post_date TEXT NOT NULL,
      product_name TEXT NOT NULL,
      video_title TEXT NOT NULL,
      post_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Posted' CHECK (status IN ('Posted', 'Not Posted')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_posting_records_user_date ON posting_records(user_id, post_date DESC);
    CREATE INDEX IF NOT EXISTS idx_posting_records_account_date ON posting_records(account_id, post_date);

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      external_id TEXT UNIQUE,
      source_provider TEXT NOT NULL DEFAULT 'sample_catalog',
      is_sample INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL CHECK (platform IN ('Shopee', 'TikTok')),
      product_url TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'IDR',
      estimated_commission TEXT NOT NULL DEFAULT '',
      commission_rate REAL DEFAULT NULL,
      trend_score INTEGER NOT NULL DEFAULT 50,
      trend_label TEXT NOT NULL DEFAULT 'Steady',
      category TEXT NOT NULL DEFAULT 'General',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_platform_cat ON products(platform, category);

    CREATE TABLE IF NOT EXISTS favorite_products (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, product_id)
    );

    CREATE INDEX IF NOT EXISTS idx_favorite_products_user ON favorite_products(user_id);

    CREATE TABLE IF NOT EXISTS tracked_products (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      platform TEXT NOT NULL CHECK (platform IN ('Shopee', 'TikTok')),
      product_url TEXT NOT NULL DEFAULT '',
      target_posts INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Queued' CHECK (status IN ('Queued', 'Filming', 'Active', 'Completed')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_tracked_products_user ON tracked_products(user_id);

    CREATE TABLE IF NOT EXISTS notification_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      enabled INTEGER NOT NULL DEFAULT 1,
      reminder_times TEXT NOT NULL DEFAULT '["10:00","13:00","19:00"]',
      timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
      in_app_fallback INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);

    CREATE TABLE IF NOT EXISTS in_app_reminders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      reminder_key TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      slot_time TEXT NOT NULL,
      reminder_date TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      delivery_channel TEXT NOT NULL DEFAULT 'in_app',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, reminder_key)
    );

    CREATE INDEX IF NOT EXISTS idx_in_app_reminders_user ON in_app_reminders(user_id, is_read, created_at DESC);
  `);

  seedSampleProducts();
}

function seedSampleProducts(): void {
  const sampleCatalog = [
    {
      external_id: 'sample-tt-mic-01',
      name: 'Dual-Channel Wireless Lavalier Mic Pro',
      image_url: '/src/assets/images/product_wireless_mic_1796441346065.jpg',
      platform: 'TikTok',
      product_url: 'https://www.tiktok.com/shop',
      price: 289000,
      currency: 'IDR',
      estimated_commission: 'Rp 34.680 (12%)',
      commission_rate: 12,
      trend_score: 94,
      trend_label: 'High Demand',
      category: 'Creator Gear',
    },
    {
      external_id: 'sample-sp-light-02',
      name: 'Portable Bi-Color LED Studio Fill Light',
      image_url: '/src/assets/images/product_ring_light_1796441345797.jpg',
      platform: 'Shopee',
      product_url: 'https://shopee.co.id',
      price: 175000,
      currency: 'IDR',
      estimated_commission: 'Rp 17.500 (10%)',
      commission_rate: 10,
      trend_score: 88,
      trend_label: 'Rising Fast',
      category: 'Creator Gear',
    },
    {
      external_id: 'sample-tt-serum-03',
      name: 'Lumina Vitamin C 10% Brightening Serum 30ml',
      image_url: '/src/assets/images/product_vitamin_serum_1796441346223.jpg',
      platform: 'TikTok',
      product_url: 'https://www.tiktok.com/shop',
      price: 129000,
      currency: 'IDR',
      estimated_commission: 'Rp 19.350 (15%)',
      commission_rate: 15,
      trend_score: 96,
      trend_label: 'Viral Trend',
      category: 'Beauty & Skincare',
    },
    {
      external_id: 'sample-sp-tripod-04',
      name: 'Magnetic Aluminum Foldable Phone Tripod Stand',
      image_url: '/src/assets/images/product_phone_tripod_1796441346897.jpg',
      platform: 'Shopee',
      product_url: 'https://shopee.co.id',
      price: 215000,
      currency: 'IDR',
      estimated_commission: 'Rp 21.500 (10%)',
      commission_rate: 10,
      trend_score: 82,
      trend_label: 'Steady Growth',
      category: 'Mobile Accessories',
    },
    {
      external_id: 'sample-tt-tumbler-05',
      name: 'Insulated Matte Navy Stainless Tumbler 1180ml',
      image_url: '/src/assets/images/product_insulated_tumbler_1796441347596.jpg',
      platform: 'TikTok',
      product_url: 'https://www.tiktok.com/shop',
      price: 159000,
      currency: 'IDR',
      estimated_commission: 'Rp 19.080 (12%)',
      commission_rate: 12,
      trend_score: 91,
      trend_label: 'High Demand',
      category: 'Home & Lifestyle',
    },
    {
      external_id: 'sample-sp-blender-06',
      name: 'Compact USB-C Portable Smoothie Blender 450ml',
      image_url: '',
      platform: 'Shopee',
      product_url: 'https://shopee.co.id',
      price: 145000,
      currency: 'IDR',
      estimated_commission: 'Rp 14.500 (10%)',
      commission_rate: 10,
      trend_score: 85,
      trend_label: 'Rising Fast',
      category: 'Home & Lifestyle',
    },
    {
      external_id: 'sample-tt-sunscreen-07',
      name: 'Hydra-Shield SPF 50+ Matte Gel Sunscreen',
      image_url: '',
      platform: 'TikTok',
      product_url: 'https://www.tiktok.com/shop',
      price: 98000,
      currency: 'IDR',
      estimated_commission: 'Rp 14.700 (15%)',
      commission_rate: 15,
      trend_score: 93,
      trend_label: 'Viral Trend',
      category: 'Beauty & Skincare',
    },
    {
      external_id: 'sample-sp-powerbank-08',
      name: 'MagSafe Slim 10000mAh Fast Wireless Powerbank',
      image_url: '',
      platform: 'Shopee',
      product_url: 'https://shopee.co.id',
      price: 249000,
      currency: 'IDR',
      estimated_commission: 'Rp 19.920 (8%)',
      commission_rate: 8,
      trend_score: 79,
      trend_label: 'Steady Growth',
      category: 'Mobile Accessories',
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO products (
      id, external_id, source_provider, is_sample, name, image_url, platform,
      product_url, price, currency, estimated_commission, commission_rate,
      trend_score, trend_label, category
    ) VALUES (?, ?, 'sample_catalog', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(external_id) DO NOTHING
  `);

  const insertAll = db.transaction(() => {
    for (const item of sampleCatalog) {
      stmt.run(
        crypto.randomUUID(),
        item.external_id,
        item.name,
        item.image_url,
        item.platform,
        item.product_url,
        item.price,
        item.currency,
        item.estimated_commission,
        item.commission_rate,
        item.trend_score,
        item.trend_label,
        item.category
      );
    }
  });

  insertAll();
}

export function getWibDateString(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function getWibTimeString(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(date);
}
