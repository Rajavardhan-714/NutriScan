import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-auto w-full border-t border-[rgba(11,59,60,0.08)] bg-cream">
      <div className="max-w-[1120px] mx-auto px-4 md:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[13px] font-body text-muted-teal">
        <nav aria-label="Footer navigation" className="flex items-center gap-1">
          <Link
            href="/how-it-works"
            className="min-h-[44px] px-3 inline-flex items-center rounded-full text-deep-teal font-medium hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            How it works
          </Link>
          <span aria-hidden="true" className="text-muted-teal">·</span>
          <Link
            href="/terms"
            className="min-h-[44px] px-3 inline-flex items-center rounded-full text-deep-teal font-medium hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine"
          >
            Terms
          </Link>
        </nav>
        <p className="text-muted-teal">Not medical advice.</p>
      </div>
    </footer>
  );
}
