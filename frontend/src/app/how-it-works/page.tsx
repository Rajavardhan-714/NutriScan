import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPageShell } from '../components/InfoPageShell';
import { Panel } from '../components/ui/Panel';

export const metadata: Metadata = {
  title: 'How It Works — NutriScan',
  description:
    'How NutriScan reads food ingredient labels, scores ingredients with deterministic rules, and handles your photos.',
};

const STEPS = [
  {
    number: '1',
    title: 'Photograph the label',
    body: 'Upload a JPG or PNG photo (up to 10 MB) of the ingredient list.',
  },
  {
    number: '2',
    title: 'Label text is read',
    body: 'Google Gemini extracts printed ingredients and nested sub-ingredients.',
  },
  {
    number: '3',
    title: 'Rules score 0 to 100',
    body: 'Deterministic rules sum tier penalties and dietary adjustments.',
  },
  {
    number: '4',
    title: 'AI explains items',
    body: 'AI writes plain-English summaries; it never calculates the score.',
  },
] as const;

const TIERS = [
  {
    label: 'Harmless',
    note: '0-penalty tier for neutral essentials like water and live cultures',
    penalty: 0,
    dotClass: 'bg-leaf/40 border-[1.6px] border-leaf',
  },
  {
    label: 'Low',
    note: 'Whole foods and low-concern staples',
    penalty: 2,
    dotClass: 'bg-leaf',
  },
  {
    label: 'Moderate',
    note: 'Refined sugars, oils, and common additives',
    penalty: 8,
    dotClass: 'bg-honey-yellow',
  },
  {
    label: 'High',
    note: 'Heavily processed additives to limit',
    penalty: 20,
    dotClass: 'bg-tangerine',
  },
  {
    label: 'Unreviewed',
    note: 'In database, awaiting human curation',
    penalty: 0,
    dotClass: 'border-[1.6px] border-muted-teal bg-transparent',
  },
  {
    label: 'Unknown',
    note: 'Stored tier name: "Not in database"',
    penalty: 0,
    dotClass: 'border-[1.6px] border-dashed border-muted-teal bg-transparent',
  },
] as const;

const WORKED_EXAMPLE = [
  { name: 'Rolled oats', tier: 'Low', penalty: 2, dotClass: 'bg-leaf' },
  { name: 'Cane sugar', tier: 'Low', penalty: 2, dotClass: 'bg-leaf' },
  { name: 'Almonds', tier: 'Moderate', penalty: 8, dotClass: 'bg-honey-yellow' },
  { name: 'Honey', tier: 'Moderate', penalty: 8, dotClass: 'bg-honey-yellow' },
  { name: 'Soy lecithin', tier: 'Low', penalty: 2, dotClass: 'bg-leaf' },
  { name: 'Dried milk', tier: 'Moderate', penalty: 8, dotClass: 'bg-honey-yellow' },
  { name: 'Wheat flour', tier: 'Low', penalty: 2, dotClass: 'bg-leaf' },
  { name: 'Hydrogenated oil', tier: 'High', penalty: 20, dotClass: 'bg-tangerine' },
  {
    name: 'Natural flavor',
    tier: 'Unreviewed',
    penalty: 0,
    dotClass: 'border-[1.6px] border-muted-teal bg-transparent',
  },
  {
    name: 'Spice extract',
    tier: 'Unknown',
    penalty: 0,
    dotClass: 'border-[1.6px] border-dashed border-muted-teal bg-transparent',
  },
] as const;

export default function HowItWorksPage() {
  return (
    <InfoPageShell>
      {/* 1. Eyebrow, Title, Subtitle */}
      <section aria-labelledby="how-title" className="flex flex-col gap-3">
        <div className="inline-flex items-center gap-2.5">
          <span aria-hidden="true" className="w-5 h-0.5 bg-tangerine rounded-full" />
          <span className="font-label text-[12px] uppercase tracking-[0.14em] font-semibold text-muted-teal">
            How it works
          </span>
        </div>
        <h1
          id="how-title"
          className="font-display text-[32px] md:text-[40px] font-bold leading-[1.1] tracking-[-0.025em] text-deep-teal"
        >
          Transparent ingredient scoring
        </h1>
        <p className="font-body text-[16px] md:text-[17px] leading-[1.55] text-muted-teal max-w-[65ch]">
          Every score comes from published, deterministic rules applied to the printed ingredient list.
        </p>
      </section>

      {/* 2. Four Steps */}
      <section aria-labelledby="steps-heading" className="flex flex-col gap-3">
        <h2 id="steps-heading" className="sr-only">
          Four steps from photo to score
        </h2>
        <ol className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-4 md:p-5 flex flex-col gap-2"
            >
              <span className="inline-flex items-center gap-1.5 font-label text-[12px] font-semibold text-deep-teal tabular-nums">
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-tangerine shrink-0" />
                <span>Step {step.number}</span>
              </span>
              <h3 className="font-display text-[16px] font-bold leading-[1.25] text-deep-teal">
                {step.title}
              </h3>
              <p className="font-body text-[13px] leading-[1.5] text-muted-teal">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* 3. The Score */}
      <Panel className="p-6 md:p-8 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-[22px] md:text-[26px] font-bold tracking-[-0.02em] text-deep-teal">
            The score
          </h2>
          <p className="font-body text-[15px] leading-[1.55] text-muted-teal max-w-[65ch]">
            Every ingredient on the label is matched to a severity tier with a fixed penalty.
            The AI does not calculate the score. For ingredients not in the database yet, it
            suggests a classification (Low, Moderate, or High, plus sugar, animal-derived, and
            allergen tags), which the rules then use.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <caption className="text-left font-label text-[13px] font-semibold text-muted-teal pb-2">
              Ingredient severity tiers and fixed penalty points
            </caption>
            <thead>
              <tr className="border-b border-[rgba(11,59,60,0.12)] font-label text-[13px] text-muted-teal">
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Tier
                </th>
                <th scope="col" className="py-2.5 pr-4 font-semibold">
                  Meaning
                </th>
                <th scope="col" className="py-2.5 text-right font-semibold">
                  Penalty
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(11,59,60,0.08)] font-body text-[14px]">
              {TIERS.map((tier) => (
                <tr key={tier.label}>
                  <th scope="row" className="py-3 pr-4 font-semibold text-deep-teal whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`w-3 h-3 rounded-full shrink-0 ${tier.dotClass}`}
                      />
                      <span>{tier.label}</span>
                    </span>
                  </th>
                  <td className="py-3 pr-4 text-muted-teal">{tier.note}</td>
                  <td className="py-3 text-right font-label font-semibold text-deep-teal tabular-nums">
                    {tier.penalty}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[rgba(11,59,60,0.08)] pt-4 flex flex-col gap-3 max-w-[65ch]">
          <p className="font-label text-[15px] font-semibold text-deep-teal">
            Formula: <code className="font-mono">score = clamp(100 - sum(penalties), 0, 100)</code>
          </p>
          <p className="font-body text-[14px] leading-[1.6] text-muted-teal">
            <strong className="text-deep-teal">Score range:</strong> When unreviewed or unknown
            items are present, NutriScan also computes a worst-case lower bound assuming each
            unreviewed or unknown item could be High (20 penalty points).
          </p>
          <p className="font-body text-[14px] leading-[1.6] text-muted-teal">
            <strong className="text-deep-teal">Allergen alert:</strong> When an ingredient matches
            any of your selected FDA Major 9 allergy tags (Milk, Eggs, Fish, Crustaceans, Tree Nuts,
            Peanuts, Wheat, Soybeans, Sesame), the scan flags &ldquo;Not for your profile&rdquo;
            without capping the numeric score.
          </p>
          <p className="font-body text-[14px] leading-[1.6] text-muted-teal">
            <strong className="text-deep-teal">Diabetic mode:</strong> Sugar-related ingredients
            move up one tier: Low rises to Moderate (8) and Moderate rises to High (20). High,
            Unreviewed, and Unknown items do not move.
          </p>
          <p className="font-body text-[14px] leading-[1.6] text-muted-teal">
            <strong className="text-deep-teal">Vegan mode:</strong> Each animal-derived ingredient
            receives a Not vegan flag without changing the numeric score.
          </p>
          <p className="font-body text-[14px] leading-[1.6] text-muted-teal">
            <strong className="text-deep-teal">Incomplete analysis:</strong> If 30% or more of all
            ingredients on the list are Unreviewed or Unknown (stored as &ldquo;Not in database&rdquo;),
            the scan is marked incomplete. Precautionary &ldquo;may contain&rdquo; items are not
            counted as unreviewed or unknown.
          </p>
        </div>
      </Panel>

      {/* 4. Worked Example */}
      <Panel className="p-6 md:p-8 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[22px] md:text-[26px] font-bold tracking-[-0.02em] text-deep-teal">
            Worked example
          </h2>
          <p className="font-body text-[14px] text-muted-teal max-w-[65ch]">
            Ten ingredients with no dietary flags enabled. Unknown is stored internally as &ldquo;Not in database&rdquo;.
          </p>
        </div>

        <ul className="divide-y divide-[rgba(11,59,60,0.08)] border-y border-[rgba(11,59,60,0.08)]">
          {WORKED_EXAMPLE.map((item) => (
            <li
              key={item.name}
              className="py-2.5 flex items-center justify-between gap-3 text-[14px]"
            >
              <span className="font-body font-medium text-deep-teal">{item.name}</span>
              <span className="inline-flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1.5 font-label text-[13px] text-muted-teal">
                  <span
                    aria-hidden="true"
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.dotClass}`}
                  />
                  <span>{item.tier}</span>
                </span>
                <span className="font-label font-semibold text-deep-teal tabular-nums w-6 text-right">
                  {item.penalty}
                </span>
              </span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-label text-[15px] font-semibold text-deep-teal tabular-nums">
          <span>Total penalty: 52</span>
          <span>100 &minus; 52 = Score 48</span>
        </div>
      </Panel>

      {/* 5. What it does not do */}
      <section aria-labelledby="limits-heading" className="flex flex-col gap-3">
        <h2
          id="limits-heading"
          className="font-display text-[22px] md:text-[26px] font-bold tracking-[-0.02em] text-deep-teal"
        >
          What it does not do
        </h2>
        <ul className="list-disc pl-5 flex flex-col gap-2 font-body text-[15px] leading-[1.6] text-muted-teal max-w-[65ch]">
          <li>It scores the printed ingredient list rather than nutrition-panel quantities or serving sizes.</li>
          <li>It reads only what appears on the label; if fewer than 2 ingredients are detected, it asks for a clearer photo.</li>
          <li>Automated text recognition can misread blurry, curved, or shadowed labels.</li>
          <li>You can edit, remove, add, or undo ingredients after a scan to recompute the score immediately.</li>
        </ul>
      </section>

      {/* 6. Your photo */}
      <Panel className="p-6 md:p-8 flex flex-col gap-3">
        <h2 className="font-display text-[22px] md:text-[26px] font-bold tracking-[-0.02em] text-deep-teal">
          Your photo and data
        </h2>
        <p className="font-body text-[15px] leading-[1.6] text-muted-teal max-w-[65ch]">
          Your photo is held in memory only while the scan runs and is never written to the database
          or disk. During a scan, the photo is sent to Google&rsquo;s Gemini API for text extraction,
          and the in-memory scan store reference is discarded.
        </p>
        <p className="font-body text-[15px] leading-[1.6] text-muted-teal max-w-[65ch]">
          When you are signed in, NutriScan saves your scan&rsquo;s extracted text, parsed
          ingredients, score, explanations, and your dietary profile settings (allergy tags,
          Diabetic mode, and Vegan mode) so you can revisit your history.
        </p>
      </Panel>

      {/* 7. Final CTA */}
      <div className="pt-2">
        <Link
          href="/"
          className="apple-button min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label text-[16px] font-semibold inline-flex items-center justify-center hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine focus-visible:ring-offset-2 focus-visible:ring-offset-cream shadow-sm"
        >
          Scan a label
        </Link>
      </div>
    </InfoPageShell>
  );
}
