import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, Mail, User } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallControl';

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'register') {
        const res = await apiFetch<{ user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, displayName }),
        });
        onAuthenticated(res.user);
      } else {
        const res = await apiFetch<{ user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(res.user);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] flex flex-col">
      <div className="spark-hero-bg text-white pb-24">
        <header className="w-full border-b border-white/10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-white/15 font-display text-sm font-bold text-white">
                F
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
                Florkaris Aff
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0 [&_button]:border-white/20 [&_button]:bg-white/10 [&_button]:text-white [&_button:hover]:bg-white/20 [&_svg]:text-blue-200">
              <PWAInstallButton compact />
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl px-6 pt-10 pb-6">
          <p className="text-xs font-semibold tracking-wide text-blue-200">
            Multi-Account Affiliate Operations
          </p>
          <h1 className="mt-2 max-w-2xl font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white text-balance leading-[1.12]">
            Track every affiliate video across TikTok, Shopee, and Facebook.
          </h1>
        </div>
      </div>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 -mt-16 pb-12">
        <div className="grid w-full grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-5">
            <div className="spark-card p-6 sm:p-8">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F4F7FC] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`rounded-md py-2 text-sm font-medium transition-colors min-h-[40px] ${
                    mode === 'login'
                      ? 'bg-white text-[#153D77] shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`rounded-md py-2 text-sm font-medium transition-colors min-h-[40px] ${
                    mode === 'register'
                      ? 'bg-white text-[#153D77] shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Workspace
                </button>
              </div>

              <div className="mt-6">
                <h2 className="font-display text-xl font-semibold text-[#153D77]">
                  {mode === 'login' ? 'Sign in to your workspace' : 'Create your private workspace'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {mode === 'login'
                    ? 'Enter your email and password to access your affiliate tracker.'
                    : 'Your accounts, posting records, and analytics stay private to you.'}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Display Name
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Risa Studio"
                        className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2469CE] focus:outline-none focus:ring-2 focus:ring-[#2469CE]/20 min-h-[44px]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2469CE] focus:outline-none focus:ring-2 focus:ring-[#2469CE]/20 min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2469CE] focus:outline-none focus:ring-2 focus:ring-[#2469CE]/20 min-h-[44px]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#153D77] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4E96] disabled:opacity-60 transition-colors min-h-[44px]"
                >
                  <span>
                    {submitting
                      ? mode === 'login'
                        ? 'Signing in...'
                        : 'Creating workspace...'
                      : mode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </section>

          <section className="lg:col-span-7 pt-2 lg:pt-20 space-y-6">
            <div className="spark-card p-6 sm:p-7 space-y-5">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#153D77]">
                  Built for daily affiliate consistency
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Manage multiple creator accounts in one private workspace. Log daily posts with URLs, monitor daily targets, catch missed slots at 10:00, 13:00, and 19:00 WIB, and export clean CSV reports.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                {[
                  'Multi-account daily target tracking',
                  'WIB schedule & Web Push reminders',
                  'Product Radar & personal tracking list',
                  'CSV exports for daily, weekly & monthly reports',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <CheckCircle2 className="h-4 w-4 text-[#2469CE] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
