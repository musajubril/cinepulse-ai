'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound, Sparkles } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { ApiClientError, apiRequest } from '@/lib/api';
import { UserProfile } from '@/lib/types';

export default function AuthPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const formRef = useRef<HTMLFormElement | null>(null);

  // Sync ARIA aria-invalid & aria-describedby with CSS :user-invalid (modern-web-guidance: validate-input-after-interaction)
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');
    const dirtyState = new WeakMap<HTMLInputElement, { interacted: boolean; blurred: boolean }>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const linkError = (el: HTMLInputElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const syncAria = (el: EventTarget | null, announce = false) => {
      if (!(el instanceof HTMLInputElement)) return;
      const invalid = supportsUserInvalid
        ? el.matches(':user-invalid')
        : el.classList.contains('user-invalid-fallback');
      el.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      linkError(el, invalid);

      if (invalid && announce && el.dataset.error) {
        const errNode = document.getElementById(el.dataset.error);
        if (errNode) {
          clearTimeout(timer);
          setAnnouncement('');
          timer = setTimeout(() => setAnnouncement(errNode.textContent?.trim() || ''), 500);
        }
      }
    };

    form.querySelectorAll('input').forEach((el) => el.setAttribute('aria-invalid', 'false'));

    const onBlur = (e: Event) => {
      const target = e.target;
      if (target instanceof HTMLInputElement && !supportsUserInvalid) {
        const st = dirtyState.get(target) || { interacted: false, blurred: false };
        st.blurred = true;
        dirtyState.set(target, st);
        if (st.interacted) {
          target.classList.toggle('user-invalid-fallback', !target.validity.valid);
          target.classList.toggle('user-valid-fallback', target.validity.valid);
        }
      }
      syncAria(target, true);
    };

    const onInput = (e: Event) => {
      const target = e.target;
      if (target instanceof HTMLInputElement && !supportsUserInvalid) {
        const st = dirtyState.get(target) || { interacted: false, blurred: false };
        st.interacted = true;
        dirtyState.set(target, st);
        if (st.blurred) {
          target.classList.toggle('user-invalid-fallback', !target.validity.valid);
          target.classList.toggle('user-valid-fallback', target.validity.valid);
        }
      }
      syncAria(target, false);
    };

    const onInvalid = (e: Event) => {
      const target = e.target;
      if (target instanceof HTMLInputElement && !supportsUserInvalid) {
        target.classList.add('user-invalid-fallback');
      }
      syncAria(target, false);
    };

    form.addEventListener('blur', onBlur, true);
    form.addEventListener('input', onInput);
    form.addEventListener('invalid', onInvalid, true);

    return () => {
      clearTimeout(timer);
      form.removeEventListener('blur', onBlur, true);
      form.removeEventListener('input', onInput);
      form.removeEventListener('invalid', onInvalid, true);
    };
  }, [mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setServerError(null);
    try {
      const endpoint = mode === 'login' ? 'auth/login' : 'auth/register';
      const body = mode === 'login' ? { email, password } : { name, email, password };
      const { data } = await apiRequest<{ user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setUser(data.user);
      router.push('/');
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemo = async (tier: 'free' | 'pro') => {
    setSubmitting(true);
    setServerError(null);
    try {
      const { data } = await apiRequest<{ user: UserProfile }>('auth/demo', {
        method: 'POST',
        body: JSON.stringify({ tier }),
      });
      setUser(data.user);
      router.push(tier === 'pro' ? '/curator' : '/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Demo login unavailable.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div aria-live="polite" className="visually-hidden">
        {announcement}
      </div>

      <div className="rounded-3xl border border-white/10 bg-[#11131b] p-7">
        <div className="flex items-center gap-2 text-amber-400">
          <KeyRound className="h-5 w-5" />
          <span className="font-mono-code text-xs uppercase tracking-wider">HttpOnly JWT Auth</span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">
          {mode === 'login' ? 'Sign in to CinePulse AI' : 'Create your CinePulse account'}
        </h1>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setServerError(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'login' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setServerError(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'register' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div className="cp-field">
              <label htmlFor="fullname" className="block text-xs font-medium text-zinc-200">
                Full Name
              </label>
              <input
                id="fullname"
                name="fullname"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                required
                minLength={2}
                data-error="fullname-error"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
              <div id="fullname-error" className="cp-error-msg">
                <span role="img" aria-label="Error">!</span> Please enter your name (at least 2 characters).
              </div>
            </div>
          )}

          <div className="cp-field">
            <label htmlFor="email" className="block text-xs font-medium text-zinc-200">
              Email Address
            </label>
            <span id="email-hint" className="mt-0.5 block text-[11px] text-zinc-400">
              Format: you@example.com
            </span>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              aria-describedby="email-hint"
              data-error="email-error"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
            />
            <div id="email-error" className="cp-error-msg">
              <span role="img" aria-label="Error">!</span> Enter a valid email address in the format you@example.com.
            </div>
          </div>

          <div className="cp-field">
            <label htmlFor="password" className="block text-xs font-medium text-zinc-200">
              Password
            </label>
            {mode === 'register' && (
              <ul id="password-rules" className="cp-rules-list mt-1 space-y-0.5 text-[11px] text-zinc-400">
                <li>At least 8 characters</li>
                <li>Includes uppercase, lowercase, and a number</li>
              </ul>
            )}
            <div className="cp-input-wrap relative mt-1.5">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                enterKeyHint="done"
                required
                minLength={8}
                pattern={mode === 'register' ? '(?=.*\\d)(?=.*[a-z])(?=.*[A-Z]).{8,}' : undefined}
                aria-describedby={mode === 'register' ? 'password-rules' : undefined}
                data-error="password-error"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 py-2.5 pl-3.5 pr-10 text-sm text-white focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div id="password-error" className="cp-error-msg">
              <span role="img" aria-label="Error">!</span>{' '}
              {mode === 'register'
                ? 'Password must be 8+ characters with uppercase, lowercase, and a number.'
                : 'Enter your account password (minimum 8 characters).'}
            </div>
          </div>

          {serverError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {serverError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-amber-500 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>

      {/* One-Click Portfolio Reviewer Demo Accounts */}
      <div className="rounded-3xl border border-white/10 bg-[#11131b] p-5">
        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Instant Portfolio Reviewer Logins
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          Test Stripe Pro gating immediately with pre-seeded Free and Pro accounts (password: <code className="font-mono-code text-zinc-200">DemoPass123!</code>).
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => quickDemo('free')}
            className="rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            Demo Free User
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => quickDemo('pro')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Demo Pro User
          </button>
        </div>
      </div>
    </div>
  );
}
