import type { Metadata } from 'next';
import Link from 'next/link';
import { Mail, MessageSquare, ShieldCheck } from 'lucide-react';
import { ContactForm } from '@/components/contact-form';

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Get Sunnah Fit launch updates, ask about early access or send feedback. Phase 1 uses a placeholder support address and no contact backend.',
};

export default function ContactPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="container-x py-16 md:py-20">
          <span className="eyebrow">Contact & launch updates</span>
          <h1 className="mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink md:text-[52px]">
            Let’s stay in touch.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-secondary">
            Ask about early access, partnerships, press or product feedback. Phase 1 has no contact backend: the form below prepares an email in your own mail app, and nothing is stored or transmitted by this website.
          </p>
        </div>
      </section>

      <section className="container-x py-16 md:py-20">
        <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
          <div>
            <h2 className="mb-4 font-display text-xl font-bold text-ink">Send a message</h2>
            <ContactForm />
          </div>
          <div className="space-y-4">
            <div className="card-dark p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <Mail size={18} />
              </span>
              <h2 className="mt-4 font-display text-base font-bold text-ink">Placeholder support address</h2>
              <p className="mt-2 text-sm leading-relaxed text-secondary">
                Phase 1 uses <span className="font-medium text-ink">support@synapx.example</span> as a clearly placeholder address. Replace it with a verified support inbox before launch.
              </p>
            </div>
            <div className="card-dark p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface2 text-secondary">
                <MessageSquare size={18} />
              </span>
              <h2 className="mt-4 font-display text-base font-bold text-ink">What to expect</h2>
              <p className="mt-2 text-sm leading-relaxed text-secondary">
                Launch updates will be sent only when a real email provider is connected and you have explicitly opted in. We do not promise response times while the product is pre-launch.
              </p>
            </div>
            <div className="card-dark p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2b2416] text-gold">
                <ShieldCheck size={18} />
              </span>
              <h2 className="mt-4 font-display text-base font-bold text-ink">Before you write</h2>
              <p className="mt-2 text-sm leading-relaxed text-secondary">
                Please don’t include personal health details in an email. For privacy practices, read our{' '}
                <Link href="/privacy" className="font-medium text-brand underline-offset-2 hover:underline">
                  privacy policy
                </Link>
                . For medical questions, consult a qualified professional rather than contacting us.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
