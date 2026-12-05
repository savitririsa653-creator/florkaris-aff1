export type SocialPlatform =
  | 'TikTok'
  | 'Shopee'
  | 'Facebook Story'
  | 'Facebook Post'
  | 'Facebook Reels';

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'TikTok',
  'Shopee',
  'Facebook Story',
  'Facebook Post',
  'Facebook Reels',
];

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  created_at?: string;
}

export interface SocialAccount {
  id: string;
  user_id: string;
  username: string;
  platform: SocialPlatform;
  daily_target: number;
  status: 'Active' | 'Inactive';
  posted_today?: number;
  created_at: string;
  updated_at: string;
}

export interface PostingRecord {
  id: string;
  user_id: string;
  account_id: string;
  account_username: string;
  platform: SocialPlatform;
  daily_target: number;
  post_date: string;
  product_name: string;
  video_title: string;
  post_url: string;
  status: 'Posted' | 'Not Posted';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface DashboardData {
  date: string;
  summary: {
    totalAccounts: number;
    activeAccounts: number;
    totalPostsToday: number;
    dailyPostingTarget: number;
    completionPercentage: number;
  };
  weeklyPerformance: {
    posted: number;
    target: number;
    rate: number;
  };
  monthlyPerformance: {
    posted: number;
    target: number;
    rate: number;
  };
  accountsNotPostedToday: Array<{
    id: string;
    username: string;
    platform: SocialPlatform;
    daily_target: number;
    posted_today: number;
    remaining: number;
  }>;
  recentActivity: Array<{
    id: string;
    post_date: string;
    product_name: string;
    video_title: string;
    post_url: string;
    status: 'Posted' | 'Not Posted';
    account_username: string;
    platform: SocialPlatform;
    created_at: string;
  }>;
  dailyTrends: Array<{
    date: string;
    label: string;
    posted: number;
    target: number;
  }>;
  platformBreakdown: Array<{
    platform: SocialPlatform;
    account_count: number;
    posted_30d: number;
    posted_7d: number;
    posted_today: number;
  }>;
}

export interface RadarProduct {
  id: string;
  external_id: string | null;
  source_provider: string;
  is_sample: boolean;
  name: string;
  image_url: string;
  platform: 'Shopee' | 'TikTok';
  product_url: string;
  price: number;
  currency: string;
  estimated_commission: string;
  commission_rate: number | null;
  trend_score: number;
  trend_label: string;
  category: string;
  isFavorite: boolean;
  isTracked: boolean;
}

export interface TrackedProduct {
  id: string;
  product_id: string | null;
  product_name: string;
  platform: 'Shopee' | 'TikTok';
  product_url: string;
  target_posts: number;
  status: 'Queued' | 'Filming' | 'Active' | 'Completed';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ReportsData {
  range: {
    startDate: string;
    endDate: string;
    daysInRange: number;
  };
  totals: {
    totalPosts: number;
    totalLogged: number;
    totalTargetInRange: number;
    targetAchievementPct: number;
  };
  dailyReport: Array<{ date: string; posted: number; notPosted: number; target: number }>;
  weeklyReport: Array<{ weekStart: string; posted: number; notPosted: number; target: number }>;
  monthlyReport: Array<{ month: string; posted: number; notPosted: number; target: number }>;
  perAccount: Array<{
    accountId: string;
    username: string;
    platform: SocialPlatform;
    status: string;
    dailyTarget: number;
    postedCount: number;
    expectedCount: number;
    achievementPct: number;
  }>;
  perPlatform: Array<{
    platform: SocialPlatform;
    accounts: number;
    postedCount: number;
    expectedCount: number;
    achievementPct: number;
  }>;
  records: PostingRecord[];
}

export interface InAppReminder {
  id: string;
  title: string;
  message: string;
  slot_time: string;
  reminder_date: string;
  is_read: number;
  delivery_channel: string;
  created_at: string;
}

export interface RemindersResponse {
  preferences: {
    enabled: boolean;
    reminder_times: string[];
    timezone: string;
    in_app_fallback: boolean;
  };
  pushConfig: {
    vapidConfigured: boolean;
    vapidPublicKey: string;
    subscriptionCount: number;
  };
  inAppReminders: InAppReminder[];
}

export type AppTab = 'dashboard' | 'accounts' | 'tracker' | 'radar' | 'reports' | 'settings';
