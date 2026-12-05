import React, { useState } from 'react';
import { Edit2, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { SOCIAL_PLATFORMS, type SocialAccount, type SocialPlatform } from '../types';

interface AccountsViewProps {
  accounts: SocialAccount[];
  loading: boolean;
  onChanged: () => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  loading,
  onChanged,
}) => {
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SocialAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SocialAccount | null>(null);

  const [username, setUsername] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('TikTok');
  const [dailyTarget, setDailyTarget] = useState('2');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const openCreate = () => {
    setEditing(null);
    setUsername('');
    setPlatform('TikTok');
    setDailyTarget('2');
    setStatus('Active');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (acc: SocialAccount) => {
    setEditing(acc);
    setUsername(acc.username);
    setPlatform(acc.platform);
    setDailyTarget(String(acc.daily_target));
    setStatus(acc.status);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {
        username: username.trim(),
        platform,
        daily_target: Number(dailyTarget),
        status,
      };
      if (editing) {
        await apiFetch(`/api/accounts/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/accounts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      onChanged();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/accounts/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onChanged();
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = accounts.filter((acc) => {
    const matchesPlatform = platformFilter === 'All' || acc.platform === platformFilter;
    const matchesSearch =
      !search.trim() ||
      acc.username.toLowerCase().includes(search.trim().toLowerCase());
    return matchesPlatform && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Spark Filter & Action Card */}
      <div className="spark-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by account username..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2469CE] focus:outline-none min-h-[44px]"
            />
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#153D77] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4E96] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add Account</span>
          </button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#F4F7FC] p-1">
          {['All', ...SOCIAL_PLATFORMS].map((plat) => (
            <button
              key={plat}
              type="button"
              onClick={() => setPlatformFilter(plat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                platformFilter === plat
                  ? 'bg-white text-[#153D77] font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-[#153D77]'
              }`}
            >
              {plat}
            </button>
          ))}
        </div>
      </div>

      {/* Accounts Table */}
      {loading && accounts.length === 0 ? (
        <div className="h-56 spark-card animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="spark-card p-10 text-center">
          <p className="text-sm font-semibold text-[#153D77]">
            {accounts.length === 0
              ? 'No social media accounts added yet'
              : 'No accounts match your filter'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {accounts.length === 0
              ? 'Add an affiliate account to begin tracking daily videos.'
              : 'Try clearing the search query or selecting All platforms.'}
          </p>
          {accounts.length === 0 && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#153D77] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4E96] min-h-[40px]"
            >
              <Plus className="h-4 w-4" />
              <span>Add First Account</span>
            </button>
          )}
        </div>
      ) : (
        <div className="spark-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFE] text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3">Username</th>
                  <th className="px-5 py-3">Platform</th>
                  <th className="px-5 py-3">Daily Target</th>
                  <th className="px-5 py-3">Today</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((acc) => {
                  const postedToday = acc.posted_today ?? 0;
                  return (
                    <tr key={acc.id} className="hover:bg-[#F8FAFE]/80">
                      <td className="px-5 py-3.5 font-semibold text-[#153D77] whitespace-nowrap">
                        {acc.username}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                        {acc.platform}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {acc.daily_target} / day
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={
                            postedToday >= acc.daily_target
                              ? 'font-semibold text-emerald-700'
                              : 'text-slate-600'
                          }
                        >
                          {postedToday} / {acc.daily_target}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            acc.status === 'Active' ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {acc.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {acc.created_at.slice(0, 10)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(acc)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-[#EBF2FF] hover:text-[#153D77] min-h-[36px] min-w-[36px] inline-flex items-center justify-center"
                            aria-label={`Edit ${acc.username}`}
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(acc)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 min-h-[36px] min-w-[36px] inline-flex items-center justify-center"
                            aria-label={`Delete ${acc.username}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#153D77]">
                {editing ? 'Edit Social Account' : 'Add Social Account'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Account Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. @florkaris.gear"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Platform
                </label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                >
                  {SOCIAL_PLATFORMS.map((plat) => (
                    <option key={plat} value={plat}>
                      {plat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Daily Posting Target
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={dailyTarget}
                    onChange={(e) => setDailyTarget(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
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
                  {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-[#153D77]">
              Delete Account?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Deleting <strong>{deleteTarget.username}</strong> ({deleteTarget.platform}) will also remove its associated posting records.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 min-h-[40px]"
              >
                {submitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
