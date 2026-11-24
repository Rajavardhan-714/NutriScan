'use client';

import React, { useState, Suspense } from 'react';
import { notFound, useSearchParams } from 'next/navigation';
import { Alert } from '../components/ui/Alert';

// Exclude from production: Return 404 unless in development
function DevGuard({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }
  return <>{children}</>;
}

type PreviewState =
  | 'all'
  | 'unreadable'
  | 'file_size'
  | 'file_type'
  | 'camera_fallback'
  | 'connection_lost'
  | 'server_busy'
  | 'rate_limited'
  | 'session_expired_file'
  | 'session_expired_no_file'
  | 'signin_error'
  | 'confirmation_sent'
  | 'resend_countdown'
  | 'weak_password'
  | 'too_many_attempts';

function PreviewContent() {
  const searchParams = useSearchParams();
  const stateParam = searchParams.get('state') as PreviewState | null;
  const [selectedState, setSelectedState] = useState<PreviewState>(stateParam || 'all');

  const states: { id: PreviewState; label: string; group: 'Scanner' | 'Auth' }[] = [
    { id: 'all', label: 'All States', group: 'Scanner' },
    { id: 'unreadable', label: 'Unreadable Label', group: 'Scanner' },
    { id: 'file_size', label: 'File Too Large', group: 'Scanner' },
    { id: 'file_type', label: 'Invalid File Format', group: 'Scanner' },
    { id: 'camera_fallback', label: 'Camera Fallback', group: 'Scanner' },
    { id: 'connection_lost', label: 'Connection Lost', group: 'Scanner' },
    { id: 'server_busy', label: 'Server Busy', group: 'Scanner' },
    { id: 'rate_limited', label: 'Rate Limited Scans', group: 'Scanner' },
    { id: 'session_expired_file', label: 'Session Expired (With File)', group: 'Auth' },
    { id: 'session_expired_no_file', label: 'Session Expired (No File)', group: 'Auth' },
    { id: 'signin_error', label: 'Sign-In Error', group: 'Auth' },
    { id: 'confirmation_sent', label: 'Confirmation Sent', group: 'Auth' },
    { id: 'resend_countdown', label: 'Resend Countdown', group: 'Auth' },
    { id: 'weak_password', label: 'Weak Password', group: 'Auth' },
    { id: 'too_many_attempts', label: 'Too Many Attempts', group: 'Auth' },
  ];

  const show = (id: PreviewState) => selectedState === 'all' || selectedState === id;

  return (
    <div className="min-h-screen bg-cream text-deep-teal font-body p-4 md:p-8">
      {/* Header */}
      <header className="max-w-[1120px] mx-auto mb-8 border-b border-deep-teal/10 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="font-label text-eyebrow uppercase text-muted-teal tracking-[0.14em] font-semibold">
              Dev Only Preview Harness
            </span>
            <h1 className="font-display text-[28px] md:text-[36px] font-bold text-deep-teal">
              Batch 1–3 Error & Auth States
            </h1>
          </div>
          <span className="text-[13px] bg-honey-yellow/30 text-deep-teal px-3 py-1 rounded-full font-semibold self-start">
            NODE_ENV = {process.env.NODE_ENV}
          </span>
        </div>

        {/* State Selector Tabs */}
        <nav aria-label="Preview states" className="flex flex-wrap gap-2 mt-4">
          {states.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedState(s.id)}
              className={`px-3 py-1.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                selectedState === s.id
                  ? 'bg-deep-teal text-cream'
                  : 'bg-sand border border-deep-teal/10 text-deep-teal hover:bg-sand/60'
              }`}
            >
              {s.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Preview Container */}
      <main className="max-w-[1120px] mx-auto flex flex-col gap-12">
        {/* ===================== SCANNER STATES ===================== */}

        {/* 1. Unreadable Label */}
        {show('unreadable') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 7/8: Unreadable Label (retake_prompt)
            </h2>
            <article className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-8 flex flex-col items-center text-center gap-6 max-w-xl mx-auto w-full">
              <div className="w-16 h-16 rounded-inner bg-cream border border-[rgba(11,59,60,0.08)] flex items-center justify-center text-deep-teal">
                <svg aria-hidden="true" viewBox="0 0 48 48" className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="10" y="6" width="28" height="36" rx="4" />
                  <line x1="16" y1="15" x2="32" y2="15" strokeDasharray="2 3" />
                  <line x1="16" y1="22" x2="30" y2="22" strokeDasharray="2 3" />
                  <line x1="16" y1="29" x2="26" y2="29" strokeDasharray="3 3" />
                  <path d="M8 38 40 10" className="stroke-tangerine" strokeWidth="2.5" />
                </svg>
              </div>
              <div className="flex flex-col gap-2 max-w-[38ch]">
                <h3 className="font-display text-[24px] md:text-[28px] font-bold tracking-tight text-deep-teal">
                  We couldn&apos;t read this label
                </h3>
                <p className="font-body text-[15px] md:text-[17px] text-muted-teal leading-relaxed">
                  Try a clearer, well-lit photo of the ingredient list.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button type="button" className="min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] md:text-[19px] font-semibold inline-flex items-center justify-center">
                  Try again
                </button>
                <button type="button" className="min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[15px] md:text-[16px] font-semibold inline-flex items-center justify-center">
                  Upload Image
                </button>
              </div>
            </article>
          </section>
        )}

        {/* 2. File Too Large */}
        {show('file_size') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 9/10: File Too Large Error (&gt; 10 MB)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert variant="tangerine">
                That image is too large. Choose one under 10 MB.
              </Alert>
            </div>
          </section>
        )}

        {/* 3. Invalid File Format */}
        {show('file_type') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 9/10: Unsupported File Type Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert variant="tangerine">
                That file isn&apos;t an image.
              </Alert>
            </div>
          </section>
        )}

        {/* 4. Camera Fallback */}
        {show('camera_fallback') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 9/10: Camera Fallback to Upload Image
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full flex flex-col gap-4">
              <Alert variant="info">
                Camera access unavailable. You can upload an image from your device instead.
              </Alert>
              <div className="flex justify-center">
                <button type="button" className="min-h-[48px] px-7 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal font-label text-[16px] font-semibold inline-flex items-center justify-center gap-2">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M12 16V4m0 0-4 4m4-4 4 4" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
                  Upload Image
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 5. Connection Lost */}
        {show('connection_lost') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 11/12: Connection Lost Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert
                variant="tangerine"
                action={
                  <button type="button" className="font-label text-[13px] font-bold text-tangerine hover:opacity-90">
                    Try again
                  </button>
                }
              >
                Connection lost. Check your network and try again.
              </Alert>
            </div>
          </section>
        )}

        {/* 6. Server Busy */}
        {show('server_busy') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 11/12: Server Busy Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert
                variant="tangerine"
                action={
                  <button type="button" className="font-label text-[13px] font-bold text-tangerine hover:opacity-90">
                    Try again
                  </button>
                }
              >
                Analysis is taking longer than usual. Please try again in a moment.
              </Alert>
            </div>
          </section>
        )}

        {/* 7. Rate Limited */}
        {show('rate_limited') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 11/12: Rate Limited Scans
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-xl mx-auto w-full">
              <Alert variant="tangerine">
                Too many scans. Please wait a minute before scanning another label.
              </Alert>
            </div>
          </section>
        )}

        {/* ===================== AUTH STATES ===================== */}

        {/* 8. Session Expired (With File) */}
        {show('session_expired_file') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 20/21: Session Expired (With Photo Kept)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Your session expired. Sign in to continue.
              </Alert>
              <div className="p-1 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] flex">
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold bg-deep-teal text-cream rounded-full">Sign In</span>
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold text-deep-teal">Create Account</span>
              </div>
              <p className="font-body text-[14px] text-muted-teal -mt-2">
                Your photo is kept so you can retry.
              </p>
              <div className="pt-2 border-t border-[rgba(11,59,60,0.08)]">
                <p className="text-xs text-muted-teal mb-2 font-medium">Home Page Retry Banner (After re-sign in):</p>
                <Alert variant="honey-yellow" action={<button type="button" className="font-label text-[13px] font-bold text-cream bg-tangerine px-4 py-1.5 rounded-full shadow-sm">Retry scan</button>}>
                  Your photo is kept so you can retry.
                </Alert>
              </div>
            </div>
          </section>
        )}

        {/* 9. Session Expired (No File) */}
        {show('session_expired_no_file') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 20/21: Session Expired (No Photo Kept - History/Profile 401)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Your session expired. Sign in to continue.
              </Alert>
              <div className="p-1 rounded-full bg-cream border border-[rgba(11,59,60,0.2)] flex">
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold bg-deep-teal text-cream rounded-full">Sign In</span>
                <span className="flex-1 py-1.5 text-center text-[13px] font-semibold text-deep-teal">Create Account</span>
              </div>
            </div>
          </section>
        )}

        {/* 10. Sign-In Error */}
        {show('signin_error') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 16: Invalid Credentials Sign-In Error
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Invalid email or password. Please try again.
              </Alert>
            </div>
          </section>
        )}

        {/* 11. Confirmation Sent */}
        {show('confirmation_sent') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 17: Account Created - Check Your Email
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="leaf">
                <span className="font-bold">Check your email.</span> We sent a confirmation link to finish creating your account.
              </Alert>
            </div>
          </section>
        )}

        {/* 12. Resend Countdown */}
        {show('resend_countdown') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 18/19: Email Not Confirmed with Resend Countdown
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="honey-yellow">
                Please confirm your email before signing in.
              </Alert>
              <div className="flex items-center justify-between text-[14px]">
                <span className="text-muted-teal">Didn&apos;t receive it?</span>
                <span className="font-label font-semibold text-muted-teal">
                  Resend in 48s
                </span>
              </div>
            </div>
          </section>
        )}

        {/* 13. Weak Password */}
        {show('weak_password') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 22/23: Weak Password Validation Warning
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="honey-yellow">
                That password is too short. Use at least 8 characters.
              </Alert>
            </div>
          </section>
        )}

        {/* 14. Too Many Attempts */}
        {show('too_many_attempts') && (
          <section className="flex flex-col gap-2">
            <h2 className="font-label text-[14px] uppercase tracking-wider text-muted-teal font-bold">
              Screen 55: Too Many Sign-In Attempts (Rate Limited)
            </h2>
            <div className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 max-w-[420px] mx-auto w-full flex flex-col gap-4">
              <Alert variant="tangerine">
                Too many attempts. Try again in a minute.
              </Alert>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default function DevPreviewPage() {
  return (
    <DevGuard>
      <Suspense fallback={<div className="p-8">Loading preview harness...</div>}>
        <PreviewContent />
      </Suspense>
    </DevGuard>
  );
}
