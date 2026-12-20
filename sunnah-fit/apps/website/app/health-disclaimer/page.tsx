import { LegalPage, legalMetadata } from '@/components/legal-page';

export const metadata = legalMetadata('Health disclaimer', 'Sunnah Fit is a wellness support tool, not a medical device or healthcare provider.');

export default function HealthDisclaimerPage() {
  return (
    <LegalPage
      title="Health disclaimer"
      updated="Phase 1 foundation · Last updated December 2026"
      intro="Sunnah Fit is a fitness, nutrition and wellness support tool, not a medical device or healthcare provider. Nothing in the product or on this website is medical advice."
      sections={[
        {
          heading: 'General information only',
          paragraphs: [
            'Workout suggestions, demonstration nutrition targets, calorie and macro estimates, progress trends and AI coach responses are general information. They are not personalised medical, dietetic or therapeutic advice.',
          ],
        },
        {
          heading: 'Consult a qualified professional',
          paragraphs: [
            'Speak with a qualified healthcare professional before changing your exercise, fasting or eating habits — especially if you are pregnant or breastfeeding, managing a health condition, taking medication, recovering from injury or unsure whether an activity is safe for you.',
          ],
        },
        {
          heading: 'Fasting',
          paragraphs: [
            'Fasting can carry health risks for some people. Speak with a qualified healthcare professional about your circumstances. Sunnah Fit does not provide religious rulings on exemptions and never penalises rest days.',
          ],
        },
        {
          heading: 'Eating and exercise',
          paragraphs: [
            'Sunnah Fit does not encourage extreme calorie restriction, purging, over-exercise or body shaming. Stop if you feel unwell, dizzy or in pain and seek appropriate care.',
          ],
        },
        {
          heading: 'Estimates and allergens',
          paragraphs: [
            'Nutrition values, confidence scores, calories burned and progress trends are estimates. Always verify food labels, ingredients and allergens directly with packaging or a qualified professional. Never rely solely on an app estimate if you have a food allergy.',
          ],
        },
        {
          heading: 'Sample religious information',
          paragraphs: [
            'Phase 1 prayer times, Hijri dates, fasting times and calendars are sample values for demonstration. Confirm prayer times with your local mosque or a trusted calculation authority and religious dates with local authority guidance.',
          ],
        },
      ]}
    />
  );
}
