import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}) {
  return (
    <>
      <section className="border-b border-line">
        <div className="container-x py-14 md:py-20">
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary hover:text-ink">
            <ArrowLeft size={14} /> Back to home
          </Link>
          <span className="eyebrow mt-6 block">Legal & trust</span>
          <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-ink md:text-5xl">{title}</h1>
          <p className="mt-3 text-xs text-muted">{updated}</p>
          <p className="mt-5 max-w-3xl text-base leading-relaxed text-secondary">{intro}</p>
        </div>
      </section>
      <section className="container-x py-14 md:py-20">
        <div className="mx-auto max-w-3xl space-y-8">
          {sections.map((section) => (
            <div key={section.heading}>
              <h2 className="font-display text-xl font-bold tracking-tight text-ink">{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="mt-3 text-sm leading-7 text-secondary">
                  {paragraph}
                </p>
              ))}
            </div>
          ))}
          <div className="rounded-2xl border border-line bg-surface px-5 py-4 text-xs leading-relaxed text-muted">
            This is a Phase 1 product foundation document. Production legal review is required before public launch. It describes the current demonstration product honestly and does not create rights beyond applicable law.
          </div>
        </div>
      </section>
    </>
  );
}

export const legalMetadata = (title: string, description: string): Metadata => ({ title, description });
