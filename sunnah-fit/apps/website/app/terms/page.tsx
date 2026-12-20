import { LegalPage, legalMetadata } from '@/components/legal-page';

export const metadata = legalMetadata('Terms of service', 'Phase 1 foundation terms for the Sunnah Fit preview product. Not final legal terms.');

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      updated="Phase 1 foundation · Last updated December 2026"
      intro="These Phase 1 foundation terms describe the Sunnah Fit preview product. They are not final legal terms and must be reviewed before a commercial launch."
      sections={[
        {
          heading: 'Demonstration product',
          paragraphs: [
            'Sunnah Fit Phase 1 provides local demonstration data, sample nutrition estimates, sample prayer and fasting times and demonstration AI responses. These are illustrative and must not be relied upon as verified nutrition records, religious rulings or medical advice.',
            'Features labelled “Upcoming”, “Planned” or “Phase 2” are not available today. We do not guarantee release dates for future features.',
          ],
        },
        {
          heading: 'No medical advice',
          paragraphs: [
            'Sunnah Fit does not diagnose, treat or prevent any condition. Workout suggestions, nutrition targets, calorie estimates and coach responses are general information. Seek qualified professional advice for your personal circumstances and stop any activity that causes pain or dizziness.',
          ],
        },
        {
          heading: 'Subscriptions and pricing',
          paragraphs: [
            'Prices shown in Phase 1 are demonstration prices in USD. No purchases are processed, no payment is taken and no premium entitlement is granted by local state. Production purchases must use validated App Store and Google Play products and server-verified entitlements.',
            'When billing is connected, subscriptions will renew automatically unless cancelled at least 24 hours before the period ends, and trial eligibility will be determined by the store at purchase.',
          ],
        },
        {
          heading: 'Acceptable use',
          paragraphs: [
            'Do not misuse the API, attempt to access another user’s data, bypass role or ownership checks, or present demonstration outputs as verified medical, nutrition or religious guidance.',
          ],
        },
        {
          heading: 'Religious content',
          paragraphs: [
            'Prayer times, Hijri dates and fasting categories shown in Phase 1 are sample information. Local moon sighting and religious authority guidance take precedence. Sunnah Fit does not issue religious rulings; consult a qualified local scholar for questions about worship or exemptions.',
          ],
        },
        {
          heading: 'Intellectual property and contact',
          paragraphs: [
            'Sunnah Fit, its original brand mark, illustrations, design system and codebase are products of SynapX. Third-party names such as Apple, Google and Cloudflare are trademarks of their respective owners and do not imply endorsement.',
            'Contact details on this website are placeholders during Phase 1. Replace them with verified production channels before launch.',
          ],
        },
      ]}
    />
  );
}
