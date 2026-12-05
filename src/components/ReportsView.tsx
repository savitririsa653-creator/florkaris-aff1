import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Download, Layers, Target } from 'lucide-react';
import { apiFetch, getLocalWibToday } from '../lib/api';
import type { ReportsData } from '../types';

type ReportTab = 'daily' | 'weekly' | 'monthly' | 'account' | 'platform';

function escapeCsv(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const ReportsView: React.FC = () => {
  const todayWib = useMemo(() => getLocalWibToday(), []);
  const defaultStart = useMemo(() => {
    const dt = new Date(`${todayWib}T00:00:00Z`);
    return new Date(dt.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  }, [todayWib]);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(todayWib);
  const [reportTab, setReportTab] = useState<ReportTab>('daily');
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ReportsData>(
        `/api/reports?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
      );
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [startDate, endDate]);

  const handleExportCsv = () => {
    if (!data) return;

    const headers = [
      'Date',
      'Account',
      'Platform',
      'Product Name',
      'Video Title',
      'Status',
      'Post URL',
      'Notes',
    ];
    const lines = [
      headers.join(','),
      ...data.records.map((r) =>
        [
          r.post_date,
          r.account_username,
          r.platform,
          r.product_name,
          r.video_title,
          r.status,
          r.post_url,
          r.notes,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `florkaris-aff-report-${startDate}-to-${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {data && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="spark-card p-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Posts</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#153D77] tabular-nums">
                {data.totals.totalPosts}
              </p>
            </div>
            <div className="h-10 w-10 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>

          <div className="spark-card p-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Achievement</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#2469CE] tabular-nums">
                {data.totals.targetAchievementPct}%
              </p>
            </div>
            <div className="h-10 w-10 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
              <Target className="h-5 w-5" />
            </div>
          </div>

          <div className="spark-card p-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Expected Quota</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#153D77] tabular-nums">
                {data.totals.totalTargetInRange}
              </p>
            </div>
            <div className="h-10 w-10 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
              <Layers className="h-5 w-5" />
            </div>
          </div>

          <div className="spark-card p-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">Window Span</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#153D77] tabular-nums">
                {data.range.daysInRange}d
              </p>
            </div>
            <div className="h-10 w-10 rounded-full bg-[#EBF2FF] text-[#2469CE] flex items-center justify-center shrink-0">
              <Calendar className="h-5 w-5" />
            </div>
          </div>
        </section>
      )}

      {/* Filter & Export Bar */}
      <div className="spark-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#F4F7FC] p-1">
          {(
            [
              { id: 'daily', label: 'Daily Report' },
              { id: 'weekly', label: 'Weekly Report' },
              { id: 'monthly', label: 'Monthly Report' },
              { id: 'account', label: 'Per Account' },
              { id: 'platform', label: 'Per Platform' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportTab(tab.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                reportTab === tab.id
                  ? 'bg-white text-[#153D77] font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-[#153D77]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Report start date"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono min-h-[42px]"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="Report end date"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono min-h-[42px]"
          />
          <button
            type="button"
            disabled={!data || data.records.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg bg-[#153D77] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4E96] disabled:opacity-50 transition-colors min-h-[42px] whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="h-60 spark-card animate-pulse" />
      ) : !data ? null : (
        <div className="spark-card overflow-hidden">
          <div className="overflow-x-auto">
            {reportTab === 'daily' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFE] text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3 text-right">Posted</th>
                    <th className="px-5 py-3 text-right">Not Posted</th>
                    <th className="px-5 py-3 text-right">Daily Target</th>
                    <th className="px-5 py-3 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.dailyReport.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                        No posting records in this date range.
                      </td>
                    </tr>
                  ) : (
                    data.dailyReport.map((row) => {
                      const pct =
                        row.target > 0
                          ? Math.min(100, Math.round((row.posted / row.target) * 100))
                          : 0;
                      return (
                        <tr key={row.date} className="hover:bg-[#F8FAFE]/80">
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-[#153D77] tabular-nums">
                            {row.date}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-emerald-700 font-semibold tabular-nums">
                            {row.posted}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {row.notPosted}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {row.target}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#153D77] tabular-nums">
                            {pct}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {reportTab === 'weekly' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFE] text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Week Starting</th>
                    <th className="px-5 py-3 text-right">Posted</th>
                    <th className="px-5 py-3 text-right">Not Posted</th>
                    <th className="px-5 py-3 text-right">Weekly Target</th>
                    <th className="px-5 py-3 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.weeklyReport.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                        No weekly data in this date range.
                      </td>
                    </tr>
                  ) : (
                    data.weeklyReport.map((row) => {
                      const pct =
                        row.target > 0
                          ? Math.min(100, Math.round((row.posted / row.target) * 100))
                          : 0;
                      return (
                        <tr key={row.weekStart} className="hover:bg-[#F8FAFE]/80">
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-[#153D77] tabular-nums">
                            {row.weekStart}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-emerald-700 font-semibold tabular-nums">
                            {row.posted}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {row.notPosted}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {row.target}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#153D77] tabular-nums">
                            {pct}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {reportTab === 'monthly' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFE] text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Month</th>
                    <th className="px-5 py-3 text-right">Posted</th>
                    <th className="px-5 py-3 text-right">Not Posted</th>
                    <th className="px-5 py-3 text-right">Monthly Target</th>
                    <th className="px-5 py-3 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.monthlyReport.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                        No monthly data in this date range.
                      </td>
                    </tr>
                  ) : (
                    data.monthlyReport.map((row) => {
                      const pct =
                        row.target > 0
                          ? Math.min(100, Math.round((row.posted / row.target) * 100))
                          : 0;
                      return (
                        <tr key={row.month} className="hover:bg-[#F8FAFE]/80">
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-[#153D77] tabular-nums">
                            {row.month}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-emerald-700 font-semibold tabular-nums">
                            {row.posted}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {row.notPosted}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {row.target}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#153D77] tabular-nums">
                            {pct}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {reportTab === 'account' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFE] text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Account</th>
                    <th className="px-5 py-3">Platform</th>
                    <th className="px-5 py-3 text-right">Posted</th>
                    <th className="px-5 py-3 text-right">Target ({data.range.daysInRange}d)</th>
                    <th className="px-5 py-3 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.perAccount.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                        No social media accounts configured.
                      </td>
                    </tr>
                  ) : (
                    data.perAccount.map((acc) => (
                      <tr key={acc.accountId} className="hover:bg-[#F8FAFE]/80">
                        <td className="px-5 py-3 font-semibold text-[#153D77]">{acc.username}</td>
                        <td className="px-5 py-3 text-slate-600">{acc.platform}</td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                          {acc.postedCount}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {acc.expectedCount}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#153D77] tabular-nums">
                          {acc.achievementPct}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {reportTab === 'platform' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFE] text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Platform</th>
                    <th className="px-5 py-3 text-right">Accounts</th>
                    <th className="px-5 py-3 text-right">Posted</th>
                    <th className="px-5 py-3 text-right">Expected Target</th>
                    <th className="px-5 py-3 text-right">Achievement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.perPlatform.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                        No platform performance data yet.
                      </td>
                    </tr>
                  ) : (
                    data.perPlatform.map((plat) => (
                      <tr key={plat.platform} className="hover:bg-[#F8FAFE]/80">
                        <td className="px-5 py-3 font-semibold text-[#153D77]">{plat.platform}</td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {plat.accounts}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                          {plat.postedCount}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {plat.expectedCount}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-bold text-[#153D77] tabular-nums">
                          {plat.achievementPct}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
