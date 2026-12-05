import type {
  DashboardData,
  PostingRecord,
  RadarProduct,
  ReportsData,
  SocialAccount,
} from '../types';

export const SAMPLE_RADAR_CATALOG: Omit<RadarProduct, 'isFavorite' | 'isTracked'>[] = [
  {
    id: 'sample-tt-mic-01',
    external_id: 'sample-tt-mic-01',
    source_provider: 'sample_catalog',
    is_sample: true,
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
    id: 'sample-sp-light-02',
    external_id: 'sample-sp-light-02',
    source_provider: 'sample_catalog',
    is_sample: true,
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
    id: 'sample-tt-serum-03',
    external_id: 'sample-tt-serum-03',
    source_provider: 'sample_catalog',
    is_sample: true,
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
    id: 'sample-sp-tripod-04',
    external_id: 'sample-sp-tripod-04',
    source_provider: 'sample_catalog',
    is_sample: true,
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
    id: 'sample-tt-tumbler-05',
    external_id: 'sample-tt-tumbler-05',
    source_provider: 'sample_catalog',
    is_sample: true,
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
    id: 'sample-sp-blender-06',
    external_id: 'sample-sp-blender-06',
    source_provider: 'sample_catalog',
    is_sample: true,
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
    id: 'sample-tt-sunscreen-07',
    external_id: 'sample-tt-sunscreen-07',
    source_provider: 'sample_catalog',
    is_sample: true,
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
    id: 'sample-sp-powerbank-08',
    external_id: 'sample-sp-powerbank-08',
    source_provider: 'sample_catalog',
    is_sample: true,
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

export function computeDashboardFromRows(
  accounts: SocialAccount[],
  records: PostingRecord[],
  today: string
): DashboardData {
  const activeAccounts = accounts.filter((a) => a.status === 'Active');
  const dailyPostingTarget = activeAccounts.reduce((s, a) => s + a.daily_target, 0);

  const countByAccount = new Map<string, number>();
  for (const r of records) {
    if (r.post_date === today && r.status === 'Posted') {
      countByAccount.set(r.account_id, (countByAccount.get(r.account_id) || 0) + 1);
    }
  }

  let totalPostsToday = 0;
  countByAccount.forEach((v) => {
    totalPostsToday += v;
  });

  const completionPercentage =
    dailyPostingTarget > 0
      ? Math.min(100, Math.round((totalPostsToday / dailyPostingTarget) * 100))
      : 0;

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
    .filter((a) => a.remaining > 0);

  const recentActivity = [...records]
    .sort((a, b) => (b.post_date + b.created_at).localeCompare(a.post_date + a.created_at))
    .slice(0, 8)
    .map((r) => ({
      id: r.id,
      post_date: r.post_date,
      product_name: r.product_name,
      video_title: r.video_title,
      post_url: r.post_url,
      status: r.status,
      account_username: r.account_username,
      platform: r.platform,
      created_at: r.created_at,
    }));

  const baseDate = new Date(`${today}T00:00:00Z`);
  const start30 = new Date(baseDate.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  const start7 = new Date(baseDate.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);

  const postedByDate = new Map<string, number>();
  for (const r of records) {
    if (r.status === 'Posted' && r.post_date >= start30 && r.post_date <= today) {
      postedByDate.set(r.post_date, (postedByDate.get(r.post_date) || 0) + 1);
    }
  }

  const dailyTrends: DashboardData['dailyTrends'] = [];
  for (let i = 13; i >= 0; i--) {
    const iso = new Date(baseDate.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    dailyTrends.push({
      date: iso,
      label: iso.slice(5),
      posted: postedByDate.get(iso) || 0,
      target: dailyPostingTarget,
    });
  }

  const weeklyPosted = dailyTrends.slice(-7).reduce((s, d) => s + d.posted, 0);
  const weeklyTarget = dailyPostingTarget * 7;

  let monthlyPosted = 0;
  postedByDate.forEach((v) => {
    monthlyPosted += v;
  });
  const monthlyTarget = dailyPostingTarget * 30;

  const platMap = new Map<
    SocialAccount['platform'],
    {
      platform: SocialAccount['platform'];
      account_count: number;
      posted_30d: number;
      posted_7d: number;
      posted_today: number;
    }
  >();

  for (const acc of accounts) {
    const cur = platMap.get(acc.platform) || {
      platform: acc.platform,
      account_count: 0,
      posted_30d: 0,
      posted_7d: 0,
      posted_today: 0,
    };
    cur.account_count += 1;
    platMap.set(acc.platform, cur);
  }

  for (const r of records) {
    if (r.status !== 'Posted') continue;
    const entry = platMap.get(r.platform);
    if (!entry) continue;
    if (r.post_date >= start30 && r.post_date <= today) entry.posted_30d += 1;
    if (r.post_date >= start7 && r.post_date <= today) entry.posted_7d += 1;
    if (r.post_date === today) entry.posted_today += 1;
  }

  const platformBreakdown = Array.from(platMap.values()).sort(
    (a, b) => b.posted_30d - a.posted_30d || a.platform.localeCompare(b.platform)
  );

  return {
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
  };
}

export function computeReportsFromRows(
  accounts: SocialAccount[],
  allRecords: PostingRecord[],
  startDate: string,
  endDate: string
): ReportsData {
  const daysInRange = Math.max(
    1,
    Math.round(
      (new Date(`${endDate}T00:00:00Z`).getTime() - new Date(`${startDate}T00:00:00Z`).getTime()) /
        86_400_000
    ) + 1
  );

  const activeDailyTarget = accounts
    .filter((a) => a.status === 'Active')
    .reduce((s, a) => s + a.daily_target, 0);

  const records = allRecords
    .filter((r) => r.post_date >= startDate && r.post_date <= endDate)
    .sort((a, b) => (b.post_date + b.created_at).localeCompare(a.post_date + a.created_at));

  const postedRecords = records.filter((r) => r.status === 'Posted');
  const totalPosts = postedRecords.length;
  const totalTargetInRange = activeDailyTarget * daysInRange;
  const targetAchievementPct =
    totalTargetInRange > 0 ? Math.min(100, Math.round((totalPosts / totalTargetInRange) * 100)) : 0;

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
  const weeklyReport = Array.from(weeklyMap.values()).sort((a, b) =>
    b.weekStart.localeCompare(a.weekStart)
  );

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
  const monthlyReport = Array.from(monthlyMap.values()).sort((a, b) =>
    b.month.localeCompare(a.month)
  );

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

  const platformMap = new Map<
    SocialAccount['platform'],
    { platform: SocialAccount['platform']; accounts: number; postedCount: number; expectedCount: number }
  >();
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

  return {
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
  };
}
