import React, { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  Video,
} from 'lucide-react';
import { apiFetch, sanitizeExternalUrl } from '../lib/api';
import type { AppTab, DashboardData } from '../types';
import { CompletionRing, DailyTrendChart, PlatformBreakdownChart } from './Charts';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: AppTab, prefillAccountId?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  loading,
  onRefresh,
  onNavigate,
}) => {
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState('');

  const handleLoadSample = async () => {
    setSeeding(true);
    setSeedError('');
    try {
      await apiFetch('/api/workspace/seed-sample', { method: 'POST' });
      onRefresh();
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : 'Unable to populate workspace.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 spark-card animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 spark-card animate-pulse" />
          <div className="h-80 spark-card animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const isEmptyWorkspace = data.summary.totalAccounts === 0;

  return (
    <div className="space-y-6">
      {/* Spark-style Primary KPI Strip with Circular Icon Medallions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="spark-card p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Accounts</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[#153D77] tabular-nums">
              {data.summary.totalAccounts}
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              <span className="font-semibold text-emerald-700">{data.summary.activeAccounts}</span> active channels
            </p>
          </div>
          <div className="h-11 w-11 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5" />
          </div>
        </div>

        <div className="spark-card p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Posts Today</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[#153D77] tabular-nums">
              {data.summary.totalPostsToday}
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              Logged on {data.date}
            </p>
          </div>
          <div className="h-11 w-11 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
            <Video className="h-5 w-5" />
          </div>
        </div>

        <div className="spark-card p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Daily Target</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[#153D77] tabular-nums">
              {data.summary.dailyPostingTarget}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Combined daily quota
            </p>
          </div>
          <div className="h-11 w-11 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
            <Target className="h-5 w-5" />
          </div>
        </div>

        <div className="spark-card p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Completion Rate</p>
            <p
              className={`mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums ${
                data.summary.completionPercentage >= 100
                  ? 'text-emerald-600'
                  : data.summary.completionPercentage >= 50
                  ? 'text-[#2469CE]'
                  : 'text-amber-600'
              }`}
            >
              {data.summary.completionPercentage}%
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              {data.accountsNotPostedToday.length} pending accounts
            </p>
          </div>
          <div className="h-11 w-11 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
            <TrendingUp className="h-5 w-5" />
          </div>
        </div>
      </section>

      {isEmptyWorkspace && (
        <section className="spark-card p-6 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#153D77]">
                Your affiliate workspace is ready
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Add your first TikTok, Shopee, or Facebook affiliate account to start tracking daily video uploads, or load a sample 14-day dataset into your private database to explore the charts right away.
              </p>
              {seedError && <p className="text-xs text-red-600">{seedError}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#153D77] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1D4E96] transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Add Social Account</span>
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={handleLoadSample}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-[#153D77] hover:bg-slate-50 disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4 text-[#2469CE]" />
                <span>{seeding ? 'Populating...' : 'Load Sample Workspace'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Main Analytics Row */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 spark-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#153D77]">
                Daily Posting Trends
              </h2>
              <p className="text-xs text-slate-500">
                Smooth 14-day upload trajectory against your daily target
              </p>
            </div>
          </div>
          <DailyTrendChart data={data.dailyTrends} />
        </div>

        <div className="spark-card p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="font-display text-base font-semibold text-[#153D77]">
              Daily Completion Rate
            </h2>
            <p className="text-xs text-slate-500 mb-5">Today's quota progress</p>
            <CompletionRing
              percentage={data.summary.completionPercentage}
              posted={data.summary.totalPostsToday}
              target={data.summary.dailyPostingTarget}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Weekly (7d)</p>
              <p className="mt-1 font-mono text-base font-bold text-[#153D77] tabular-nums">
                {data.weeklyPerformance.posted} / {data.weeklyPerformance.target}
              </p>
              <p className="text-xs font-medium text-[#2469CE] tabular-nums">
                {data.weeklyPerformance.rate}% achieved
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Monthly (30d)</p>
              <p className="mt-1 font-mono text-base font-bold text-[#153D77] tabular-nums">
                {data.monthlyPerformance.posted} / {data.monthlyPerformance.target}
              </p>
              <p className="text-xs font-medium text-[#2469CE] tabular-nums">
                {data.monthlyPerformance.rate}% achieved
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Breakdown & Pending Today */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="spark-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#153D77]">
                Accounts Not Yet Complete Today
              </h2>
              <p className="text-xs text-slate-500">
                Active channels still below their daily posting quota
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tracker')}
              className="text-xs font-semibold text-[#2469CE] hover:text-[#153D77] whitespace-nowrap"
            >
              Open Tracker
            </button>
          </div>

          {data.accountsNotPostedToday.length === 0 ? (
            <div className="py-8 flex flex-col items-center justify-center text-center">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 mb-2" />
              <p className="text-sm font-medium text-slate-900">
                {data.summary.activeAccounts === 0
                  ? 'No active accounts yet'
                  : 'All active accounts have met today’s target'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.summary.activeAccounts === 0
                  ? 'Create an account to start tracking daily posts.'
                  : 'Great consistency across your channels.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.accountsNotPostedToday.map((acc) => (
                <div
                  key={acc.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#153D77] truncate">
                      {acc.username}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {acc.platform} · {acc.posted_today} of {acc.daily_target} posted ({acc.remaining} left)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('tracker', acc.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#EBF2FF] px-3 py-1.5 text-xs font-semibold text-[#153D77] hover:bg-[#DCE8FD] transition-colors shrink-0 min-h-[36px]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#2469CE]" />
                    <span>Log Post</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="spark-card p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-[#153D77]">
              Performance by Platform
            </h2>
            <p className="text-xs text-slate-500">
              30-day upload volume and today's output per channel
            </p>
          </div>
          <PlatformBreakdownChart items={data.platformBreakdown} />
        </div>
      </section>

      {/* Recent Posting Activity */}
      <section className="spark-card overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#153D77]">
              Recent Posting Activity
            </h2>
            <p className="text-xs text-slate-500">Latest video entries logged across your accounts</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-semibold text-[#2469CE] hover:text-[#153D77] whitespace-nowrap"
          >
            View Full Reports
          </button>
        </div>

        {data.recentActivity.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No posting records yet. Log your first video in Daily Tracker.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFE] text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Account</th>
                  <th className="px-5 py-3">Product & Video</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.recentActivity.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.post_url);
                  return (
                    <tr key={item.id} className="hover:bg-[#F8FAFE]/80">
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {item.post_date}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-semibold text-[#153D77]">{item.account_username}</p>
                        <p className="text-xs text-slate-500">{item.platform}</p>
                      </td>
                      <td className="px-5 py-3.5 max-w-xs">
                        <p className="font-medium text-slate-900 truncate">{item.product_name}</p>
                        <p className="text-xs text-slate-500 truncate">{item.video_title}</p>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            item.status === 'Posted' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {item.status === 'Posted' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          <span>{item.status}</span>
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2469CE] hover:text-[#153D77]"
                          >
                            <span>Open</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
