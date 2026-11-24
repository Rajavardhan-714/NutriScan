'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../providers/AuthProvider';
import { DrawerSheet } from './ui/DrawerSheet';
import { Alert } from './ui/Alert';

export interface AuthSheetProps {
  hasPendingFile?: boolean;
}

export const AuthSheet: React.FC<AuthSheetProps> = ({ hasPendingFile = false }) => {
  const {
    authSheetOpen,
    authReason,
    setAuthSheetOpen,
    signIn,
    signUp,
    resendEmailConfirmation,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [confirmationNotice, setConfirmationNotice] = useState(false);
  const [resentSuccess, setResentSuccess] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const emailInputRef = useRef<HTMLInputElement>(null);

  // Countdown timer for resend email rate limiting
  useEffect(() => {
    if (countdown <= 0) return;
    const interval = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [countdown]);

  useEffect(() => {
    if (authSheetOpen) {
      setErrorMessage(null);
      setErrorCode(null);
      setConfirmationNotice(false);
      setResentSuccess(false);

      const timer = setTimeout(() => {
        emailInputRef.current?.focus();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [authSheetOpen]);

  if (!authSheetOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setErrorCode(null);
    setConfirmationNotice(false);
    setResentSuccess(false);

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    if (mode === 'signup' && password.length < 8) {
      setErrorCode('weak_password');
      setErrorMessage('That password is too short.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const result = await signIn(email.trim(), password);
        if (result.error) {
          const errStr = result.error.message.toLowerCase();
          if (errStr.includes('invalid') || errStr.includes('credentials')) {
            setErrorCode('invalid_credentials');
            setErrorMessage('Invalid email or password.');
          } else if (errStr.includes('confirm') || errStr.includes('email not confirmed')) {
            setErrorCode('email_not_confirmed');
            setErrorMessage('Confirm your email first.');
          } else if (errStr.includes('rate') || errStr.includes('too many') || errStr.includes('429')) {
            setErrorCode('rate_limit');
            setErrorMessage('Too many attempts. Try again in a minute.');
          } else {
            setErrorMessage(result.error.message);
          }
        }
      } else {
        const result = await signUp(email.trim(), password);
        if (result.error) {
          const errStr = result.error.message.toLowerCase();
          if (result.duplicateEmail) {
            setErrorCode('duplicate_email');
            setErrorMessage('An account with this email already exists.');
          } else if (errStr.includes('rate') || errStr.includes('429')) {
            setErrorCode('rate_limit');
            setErrorMessage('Too many attempts. Try again in a minute.');
          } else {
            setErrorMessage(result.error.message);
          }
        } else if (result.requiresConfirmation) {
          setConfirmationNotice(true);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An unexpected error occurred.';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim() || countdown > 0) return;
    try {
      const { error } = await resendEmailConfirmation(email.trim());
      if (error) {
        setErrorMessage('Too many attempts. Try again in a minute.');
        setErrorCode('rate_limit');
      } else {
        setResentSuccess(true);
        setCountdown(60);
      }
    } catch {
      setErrorMessage('Failed to resend confirmation email.');
    }
  };

  return (
    <DrawerSheet
      isOpen={authSheetOpen}
      onClose={() => setAuthSheetOpen(false)}
      title={mode === 'signin' ? 'Sign In' : 'Create Account'}
      variant="modal"
      maxWidthClass="md:w-[420px]"
    >
      <div className="flex flex-col gap-4">
        {/* Top Session-Expired Banner from Stitch */}
        {authReason === 'session_expired' && (
          <Alert variant="tangerine">
            Your session expired. Sign in to continue.
          </Alert>
        )}

        {/* Tab Toggle: Sign In vs Create Account */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 p-1 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] mb-1"
        >
          <button
            role="tab"
            aria-selected={mode === 'signin'}
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMessage(null);
              setErrorCode(null);
              setConfirmationNotice(false);
            }}
            className={`min-h-[40px] rounded-full font-label text-[14px] font-semibold flex items-center justify-center transition-colors cursor-pointer ${
              mode === 'signin'
                ? 'bg-deep-teal text-cream'
                : 'text-deep-teal hover:bg-sand/60'
            }`}
          >
            Sign In
          </button>
          <button
            role="tab"
            aria-selected={mode === 'signup'}
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMessage(null);
              setErrorCode(null);
              setConfirmationNotice(false);
            }}
            className={`min-h-[40px] rounded-full font-label text-[14px] font-semibold flex items-center justify-center transition-colors cursor-pointer ${
              mode === 'signup'
                ? 'bg-deep-teal text-cream'
                : 'text-deep-teal hover:bg-sand/60'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Subtitle note from Stitch when a photo is kept */}
        {authReason === 'session_expired' && hasPendingFile && (
          <p className="font-body text-[14px] text-muted-teal -mt-2">
            Your photo is kept so you can retry.
          </p>
        )}

        {/* Error / Alert Banners */}
        {errorCode === 'email_not_confirmed' && (
          <div
            role="alert"
            className="bg-cream border border-[rgba(11,59,60,0.08)] border-l-4 border-l-tangerine rounded-r-inner rounded-l-[4px] p-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5 text-tangerine shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="12" cy="12" r="9" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <circle cx="12" cy="16" r="0.5" fill="currentColor" />
              </svg>
              <p className="font-body text-[14px] font-semibold text-deep-teal">Confirm your email first.</p>
            </div>
            <button
              type="button"
              disabled={countdown > 0}
              onClick={handleResend}
              className="min-h-[44px] px-2 font-label text-[13px] md:text-[14px] font-semibold text-tangerine underline underline-offset-4 shrink-0 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {countdown > 0 ? `Resend (${countdown}s)` : 'Resend email'}
            </button>
          </div>
        )}

        {resentSuccess && (
          <div
            role="status"
            className="self-start bg-cream border border-[rgba(11,59,60,0.12)] rounded-full px-3.5 py-1.5 inline-flex items-center gap-2"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 text-deep-teal shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <span className="font-label text-[13px] font-semibold text-deep-teal">Confirmation email sent.</span>
          </div>
        )}

        {confirmationNotice && (
          <Alert variant="honey-yellow" title="Check Your Email">
            We sent a verification link to <span className="font-semibold text-deep-teal">{email}</span>. Click it to activate your account.
          </Alert>
        )}

        {errorMessage && errorCode !== 'email_not_confirmed' && errorCode !== 'weak_password' && (
          <Alert variant="tangerine">
            {errorMessage}
          </Alert>
        )}

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[14px] font-semibold text-deep-teal">Email</span>
            <input
              ref={emailInputRef}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="priya.nair@fastmail.com"
              required
              className="h-[48px] w-full rounded-inner bg-cream border border-deep-teal px-4 text-[16px] text-deep-teal placeholder:text-muted-teal focus:border-tangerine focus:ring-2 focus:ring-tangerine focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[14px] font-semibold text-deep-teal">Password</span>
            <div className="relative flex items-center">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                className={`h-[48px] w-full rounded-inner bg-cream px-4 pr-16 text-[16px] text-deep-teal placeholder:text-muted-teal focus:border-tangerine focus:ring-2 focus:ring-tangerine focus:outline-none ${
                  errorCode === 'weak_password' ? 'border-2 border-tangerine' : 'border border-deep-teal'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-0 w-[44px] h-[44px] rounded-full text-deep-teal inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine cursor-pointer"
              >
                {showPassword ? (
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                    <line x1="2" y1="2" x2="22" y2="22" />
                  </svg>
                ) : (
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
                    <circle cx="12" cy="12" r="2.5" />
                  </svg>
                )}
              </button>
            </div>
            {mode === 'signup' && (
              <p className="font-body text-[13px] text-muted-teal">Use at least 8 characters.</p>
            )}
            {errorCode === 'weak_password' && (
              <div role="alert" className="bg-cream border border-[rgba(11,59,60,0.08)] border-l-4 border-l-tangerine rounded-r-inner rounded-l-[4px] px-3 py-2 flex items-center gap-2 mt-1">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 text-tangerine shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="12" r="9" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <circle cx="12" cy="16" r="0.5" fill="currentColor" />
                </svg>
                <span className="font-body text-[13px] font-semibold text-deep-teal">That password is too short.</span>
              </div>
            )}
          </label>

          <button
            type="submit"
            disabled={loading}
            className="apple-button mt-1 w-full h-[48px] rounded-full bg-tangerine text-cream font-label text-[17px] md:text-[19px] leading-6 font-semibold inline-flex items-center justify-center hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-sand disabled:opacity-50 cursor-pointer shadow-sm"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <svg className="animate-spin w-4 h-4 text-current shrink-0" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                <span>{mode === 'signin' ? 'Signing In...' : 'Creating Account...'}</span>
              </div>
            ) : (
              <span>{mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
            )}
          </button>
        </form>
      </div>
    </DrawerSheet>
  );
};
