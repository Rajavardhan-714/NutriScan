import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-cream text-deep-teal font-body flex flex-col">
      <header className="bg-cream border-b border-[rgba(11,59,60,0.08)]">
        <div className="max-w-[1120px] mx-auto px-4 md:px-8 h-[72px] flex items-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 min-h-[44px] rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-6 h-6 text-deep-teal"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
              <rect x="8" y="8" width="8" height="8" rx="1.5" />
            </svg>
            <span className="font-display text-[20px] font-bold tracking-[-0.035em] text-deep-teal">
              NutriScan
            </span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-8">
        <section className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-10 max-w-md w-full text-center flex flex-col items-center gap-4">
          <span className="font-label text-[13px] font-bold uppercase tracking-[0.14em] text-muted-teal">
            404
          </span>
          <h1 className="font-display text-[28px] md:text-[32px] font-bold tracking-[-0.03em] text-deep-teal leading-tight">
            Page not found
          </h1>
          <p className="font-body text-[15px] text-muted-teal leading-relaxed max-w-[34ch]">
            That link doesn&apos;t exist. Head back to the scanner to check an ingredient label.
          </p>
          <Link
            href="/"
            className="apple-button mt-2 min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] font-semibold inline-flex items-center justify-center hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine shadow-sm"
          >
            Back to Scanner
          </Link>
        </section>
      </main>
    </div>
  );
}
