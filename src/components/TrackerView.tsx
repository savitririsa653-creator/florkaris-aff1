import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock, Edit2, Plus, Trash2, X } from 'lucide-react';
import { apiFetch, ApiError, getLocalWibToday, sanitizeExternalUrl } from '../lib/api';
import type { PostingRecord, SocialAccount } from '../types';

interface TrackerViewProps {
  accounts: SocialAccount[];
  prefillAccountId?: string | null;
  onClearPrefill: () => void;
  onDataChanged: () => void;
}

export const TrackerView: React.FC<TrackerViewProps> = ({
  accounts,
  prefillAccountId,
  onClearPrefill,
  onDataChanged,
}) => {
  const todayWib = useMemo(() => getLocalWibToday(), []);
  const [selectedDate, setSelectedDate] = useState(todayWib);
  const [records, setRecords] = useState<PostingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Posted' | 'Not Posted'>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PostingRecord | null>(null);
  const [accountId, setAccountId] = useState('');
  const [postDate, setPostDate] = useState(todayWib);
  const [productName, setProductName] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [postUrl, setPostUrl] = useState('');
  const [status, setStatus] = useState<'Posted' | 'Not Posted'>('Posted');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [duplicateConflict, setDuplicateConflict] = useState<{
    duplicateRecordId: string;
    existingCount: number;
    dailyTarget: number;
  } | null>(null);

  const loadRecords = async (dateToFetch: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ records: PostingRecord[] }>(
        `/api/records?date=${encodeURIComponent(dateToFetch)}`
      );
      setRecords(res.records);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    if (prefillAccountId && accounts.length > 0) {
      openCreateModal(prefillAccountId);
      onClearPrefill();
    }
  }, [prefillAccountId, accounts]);

  const dateRibbon = useMemo(() => {
    const base = new Date(`${todayWib}T00:00:00Z`);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base.getTime() - (6 - i) * 86_400_000);
      const iso = d.toISOString().slice(0, 10);
      const weekday = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      const dayNum = iso.slice(8, 10);
      return { iso, weekday, dayNum };
    });
  }, [todayWib]);

  const activeAccounts = accounts.filter((a) => a.status === 'Active');
  const totalDailyTarget = activeAccounts.reduce((s, a) => s + a.daily_target, 0);
  const postedOnDate = records.filter((r) => r.status === 'Posted');
  const dayCompletionPct =
    totalDailyTarget > 0
      ? Math.min(100, Math.round((postedOnDate.length / totalDailyTarget) * 100))
      : 0;

  const openCreateModal = (defaultAccountId?: string) => {
    setEditing(null);
    setAccountId(defaultAccountId || activeAccounts[0]?.id || accounts[0]?.id || '');
    setPostDate(selectedDate);
    setProductName('');
    setVideoTitle('');
    setPostUrl('');
    setStatus('Posted');
    setNotes('');
    setFormError('');
    setDuplicateConflict(null);
    setModalOpen(true);
  };

  const openEditModal = (rec: PostingRecord) => {
    setEditing(rec);
    setAccountId(rec.account_id);
    setPostDate(rec.post_date);
    setProductName(rec.product_name);
    setVideoTitle(rec.video_title);
    setPostUrl(rec.post_url);
    setStatus(rec.status);
    setNotes(rec.notes);
    setFormError('');
    setDuplicateConflict(null);
    setModalOpen(true);
  };

  const submitRecord = async (allowMultiple = false) => {
    setFormError('');
    setDuplicateConflict(null);
    setSubmitting(true);

    try {
      const payload = {
        account_id: accountId,
        post_date: postDate,
        product_name: productName.trim(),
        video_title: videoTitle.trim(),
        post_url: postUrl.trim(),
        status,
        notes: notes.trim(),
        allowMultiple,
      };

      if (editing) {
        await apiFetch(`/api/records/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/records', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setModalOpen(false);
      await loadRecords(selectedDate);
      onDataChanged();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.status === 409 && err.data.code === 'DUPLICATE_ACCOUNT_DATE') {
          setDuplicateConflict({
            duplicateRecordId: String(err.data.duplicateRecordId),
            existingCount: Number(err.data.existingCount || 1),
            dailyTarget: Number(err.data.dailyTarget || 1),
          });
        }
      } else {
        setFormError('Unable to save posting record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickToggleStatus = async (rec: PostingRecord) => {
    const nextStatus = rec.status === 'Posted' ? 'Not Posted' : 'Posted';
    await apiFetch(`/api/records/${rec.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadRecords(selectedDate);
    onDataChanged();
  };

  const handleDeleteRecord = async (id: string) => {
    await apiFetch(`/api/records/${id}`, { method: 'DELETE' });
    await loadRecords(selectedDate);
    onDataChanged();
  };

  const filteredRecords = records.filter(
    (r) => statusFilter === 'All' || r.status === statusFilter
  );

  return (
    <div className="space-y-6">
      {/* Date Ribbon + Actions */}
      <div className="spark-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {dateRibbon.map((d) => {
              const active = d.iso === selectedDate;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDate(d.iso)}
                  className={`flex flex-col items-center justify-center rounded-xl px-3.5 py-2 text-xs transition-colors min-w-[58px] min-h-[50px] shrink-0 ${
                    active
                      ? 'bg-[#153D77] text-white shadow-sm'
                      : 'bg-[#F4F7FC] text-slate-600 hover:bg-[#EBF2FF] hover:text-[#153D77]'
                  }`}
                >
                  <span className="text-[11px] opacity-80">{d.weekday}</span>
                  <span className="font-mono text-sm font-bold tabular-nums mt-0.5">
                    {d.dayNum}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Select tracking date"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-800 min-h-[44px]"
            />
            <button
              type="button"
              disabled={accounts.length === 0}
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#153D77] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4E96] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Log Video</span>
            </button>
          </div>
        </div>

        {/* Daily Progress Overview */}
        <div className="pt-3 border-t border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#153D77]">
                Daily Progress · {selectedDate}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {postedOnDate.length} of {totalDailyTarget} target posts completed ({dayCompletionPct}%)
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[#F4F7FC] p-1 self-start">
              {(['All', 'Posted', 'Not Posted'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap min-h-[34px] ${
                    statusFilter === tab
                      ? 'bg-white text-[#153D77] font-semibold shadow-sm'
                      : 'text-slate-600 hover:text-[#153D77]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EBF2FF]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                dayCompletionPct >= 100 ? 'bg-emerald-600' : 'bg-[#3B7DDD]'
              }`}
              style={{ width: `${dayCompletionPct}%` }}
            />
          </div>

          {activeAccounts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {activeAccounts.map((acc) => {
                const count = postedOnDate.filter((r) => r.account_id === acc.id).length;
                const met = count >= acc.daily_target;
                return (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[#F8FAFE] border border-slate-200/70 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#153D77] truncate">
                        {acc.username}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{acc.platform}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          met ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {count}/{acc.daily_target}
                      </span>
                      {!met && (
                        <button
                          type="button"
                          onClick={() => openCreateModal(acc.id)}
                          className="rounded-md bg-[#EBF2FF] p-1.5 text-[#153D77] hover:bg-[#DCE8FD] min-h-[32px] min-w-[32px] flex items-center justify-center"
                          aria-label={`Log post for ${acc.username}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Posting Records List */}
      {loading ? (
        <div className="h-48 spark-card animate-pulse" />
      ) : filteredRecords.length === 0 ? (
        <div className="spark-card p-10 text-center">
          <p className="text-sm font-semibold text-[#153D77]">
            {accounts.length === 0
              ? 'Add a social media account first'
              : `No posting records for ${selectedDate}`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {accounts.length === 0
              ? 'Create an account in the Social Accounts tab before logging videos.'
              : 'Log a video upload to track product links and daily targets.'}
          </p>
          {accounts.length > 0 && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#153D77] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4E96] min-h-[40px]"
            >
              <Plus className="h-4 w-4" />
              <span>Log Video for {selectedDate}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="spark-card divide-y divide-slate-100">
          {filteredRecords.map((rec) => {
            const safeUrl = sanitizeExternalUrl(rec.post_url);
            return (
              <div
                key={rec.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFE]/70"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-[#153D77]">{rec.account_username}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rec.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{rec.post_date}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{rec.video_title}</p>
                  <p className="text-xs text-slate-600">
                    Product: <span className="font-medium text-slate-800">{rec.product_name}</span>
                    {rec.notes ? ` — ${rec.notes}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleQuickToggleStatus(rec)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors min-h-[38px] ${
                      rec.status === 'Posted'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                    }`}
                  >
                    {rec.status === 'Posted' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    <span>{rec.status}</span>
                  </button>

                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#2469CE] hover:bg-[#EBF2FF] min-h-[38px]"
                    >
                      <span>Post URL</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditModal(rec)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-[#EBF2FF] hover:text-[#153D77] min-h-[38px] min-w-[38px] flex items-center justify-center"
                    aria-label="Edit record"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteRecord(rec.id)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 min-h-[38px] min-w-[38px] flex items-center justify-center"
                    aria-label="Delete record"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#153D77]">
                {editing ? 'Edit Posting Record' : 'Log Affiliate Video'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-2">
                <p>{formError}</p>
                {duplicateConflict && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const existing = records.find(
                          (r) => r.id === duplicateConflict.duplicateRecordId
                        );
                        if (existing) {
                          openEditModal(existing);
                        }
                      }}
                      className="rounded-md bg-white border border-amber-300 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                    >
                      Edit Existing Record
                    </button>
                    {duplicateConflict.dailyTarget > 1 && (
                      <button
                        type="button"
                        onClick={() => submitRecord(true)}
                        className="rounded-md bg-[#153D77] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1D4E96]"
                      >
                        Add Additional Post ({duplicateConflict.existingCount + 1}/
                        {duplicateConflict.dailyTarget})
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitRecord(false);
              }}
              className="mt-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Social Account
                  </label>
                  <select
                    required
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.username} ({acc.platform})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={postDate}
                    onChange={(e) => setPostDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Dual-Channel Wireless Lavalier Mic"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Video / Post Title
                </label>
                <input
                  type="text"
                  required
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="e.g. Outdoor audio clarity test vs built-in mic"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Posting Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'Posted' | 'Not Posted')}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                  >
                    <option value="Posted">Posted</option>
                    <option value="Not Posted">Not Posted</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Post URL
                  </label>
                  <input
                    type="url"
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Hook used, audio track, or next follow-up..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[44px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#153D77] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4E96] disabled:opacity-50 min-h-[44px]"
                >
                  {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
