import type { Metadata } from 'next';
import { InfoPageShell } from '../components/InfoPageShell';
import { Alert } from '../components/ui/Alert';
import { Panel } from '../components/ui/Panel';

export const metadata: Metadata = {
  title: 'Terms & Disclaimers — NutriScan',
  description:
    'Plain-language project terms, medical and allergy disclaimers, and data handling for NutriScan.',
};

export default function TermsPage() {
  return (
    <InfoPageShell>
      {/* Header */}
      <section aria-labelledby="terms-title" className="flex flex-col gap-3">
        <div className="inline-flex items-center gap-2.5">
          <span aria-hidden="true" className="w-5 h-0.5 bg-tangerine rounded-full" />
          <span className="font-label text-[12px] uppercase tracking-[0.14em] font-semibold text-muted-teal">
            Project terms
          </span>
        </div>
        <h1
          id="terms-title"
          className="font-display text-[32px] md:text-[40px] font-bold leading-[1.1] tracking-[-0.025em] text-deep-teal"
        >
          Terms &amp; Disclaimers
        </h1>
        <p className="font-body text-[15px] leading-[1.55] text-muted-teal max-w-[65ch]">
          [PROJECT TITLE] &middot; Maintained by [INSTITUTION OR MAINTAINER NAME] &middot; Updated [EFFECTIVE OR LAST UPDATED DATE]
        </p>
      </section>

      <Alert variant="tangerine" title="Not medical or allergy advice">
        NutriScan does not provide medical, clinical, or allergy advice. Always read the physical
        product packaging and manufacturer warnings before consuming any food.
      </Alert>

      <Panel className="p-6 md:p-8 flex flex-col gap-6">
        <section aria-labelledby="what-is-heading" className="flex flex-col gap-2 max-w-[65ch]">
          <h2 id="what-is-heading" className="font-display text-[20px] font-bold text-deep-teal">
            1. What NutriScan is
          </h2>
          <p className="font-body text-[15px] leading-[1.6] text-muted-teal">
            NutriScan is a food-label reading and ingredient-scoring tool. You upload a JPG or PNG
            photo (up to 10 MB) of a packaged food&rsquo;s ingredient list, and the app extracts the
            text and evaluates each ingredient against NutriScan&rsquo;s database and rules.
          </p>
        </section>

        <section
          aria-labelledby="automated-heading"
          className="border-t border-[rgba(11,59,60,0.08)] pt-5 flex flex-col gap-2 max-w-[65ch]"
        >
          <h2 id="automated-heading" className="font-display text-[20px] font-bold text-deep-teal">
            2. Automated opinion, not a verdict
          </h2>
          <p className="font-body text-[15px] leading-[1.6] text-muted-teal">
            Every 0&ndash;100 score is an automated calculation under NutriScan&rsquo;s published rules
            and tier assignments. A high or low score is not a regulatory ruling, safety guarantee,
            or clinical endorsement.
          </p>
        </section>

        <section
          aria-labelledby="accuracy-heading"
          className="border-t border-[rgba(11,59,60,0.08)] pt-5 flex flex-col gap-2 max-w-[65ch]"
        >
          <h2 id="accuracy-heading" className="font-display text-[20px] font-bold text-deep-teal">
            3. Accuracy and text-recognition limits
          </h2>
          <p className="font-body text-[15px] leading-[1.6] text-muted-teal">
            Text extraction can misread blurry, glare-covered, or curved packaging. Ingredients that
            are Unreviewed or Unknown (stored internally as &ldquo;Not in database&rdquo;) add 0
            penalty points, and if 30% or more of all ingredients on the list are unreviewed or
            unknown, the scan is flagged as incomplete. For ingredients not in the database yet, the
            AI may suggest an initial classification that the scoring rules then use.
          </p>
        </section>

        <section
          aria-labelledby="data-heading"
          className="border-t border-[rgba(11,59,60,0.08)] pt-5 flex flex-col gap-2 max-w-[65ch]"
        >
          <h2 id="data-heading" className="font-display text-[20px] font-bold text-deep-teal">
            4. Accounts and stored data
          </h2>
          <p className="font-body text-[15px] leading-[1.6] text-muted-teal">
            If you sign in, NutriScan stores your completed scan text, parsed ingredient items,
            score, generated explanations, and dietary profile settings (selected FDA Major 9
            allergy tags, Diabetic mode, and Vegan mode). For data or account questions, contact
            [CONTACT EMAIL].
          </p>
        </section>

        <section
          aria-labelledby="photos-heading"
          className="border-t border-[rgba(11,59,60,0.08)] pt-5 flex flex-col gap-2 max-w-[65ch]"
        >
          <h2 id="photos-heading" className="font-display text-[20px] font-bold text-deep-teal">
            5. Photos
          </h2>
          <p className="font-body text-[15px] leading-[1.6] text-muted-teal">
            Your uploaded photo is held in memory only while the scan runs and is never written to
            the database or disk. During the scan, the photo is sent to Google&rsquo;s Gemini API
            for text extraction.
          </p>
        </section>

        <section
          aria-labelledby="contact-heading"
          className="border-t border-[rgba(11,59,60,0.08)] pt-5 flex flex-col gap-2 max-w-[65ch]"
        >
          <h2 id="contact-heading" className="font-display text-[20px] font-bold text-deep-teal">
            6. Contact and jurisdiction
          </h2>
          <p className="font-body text-[15px] leading-[1.6] text-muted-teal">
            Questions about these terms may be sent to [CONTACT EMAIL]. These terms are governed by
            the laws of [JURISDICTION].
          </p>
        </section>
      </Panel>
    </InfoPageShell>
  );
}
