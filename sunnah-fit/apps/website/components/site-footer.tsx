import Link from 'next/link';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { href: '/features', label: 'All features' },
      { href: '/nutrition', label: 'Halal nutrition' },
      { href: '/fitness', label: 'Personalized fitness' },
      { href: '/ramadan', label: 'Ramadan & fasting' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About Sunnah Fit' },
      { href: '/contact', label: 'Contact & updates' },
      { href: '/health-disclaimer', label: 'Health disclaimer' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy policy' },
      { href: '/terms', label: 'Terms of service' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-[#050c09]">
      <div className="container-x py-12">
        <div className="grid gap-10 md:grid-cols-[1.4fr_2fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#081A17] ring-1 ring-line-strong">
                <svg width="20" height="20" viewBox="0 0 1024 1024" aria-hidden="true">
                  <path d="M260 760 V500 C260 330 390 200 512 200 C634 200 764 330 764 500 V760" fill="none" stroke="#F5F8F6" strokeWidth="60" strokeLinecap="round" />
                  <path d="M352 760 L512 420 L672 760" fill="none" stroke="#C3F36B" strokeWidth="80" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="512" cy="420" r="44" fill="#34D399" />
                </svg>
              </span>
              <div>
                <p className="font-display text-sm font-bold text-ink">Sunnah Fit</p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">A SynapX product</p>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-secondary">
              Faith-aligned fitness, halal nutrition and smarter fasting — designed to be premium, private and respectful of your values.
            </p>
            <p className="mt-4 text-xs leading-relaxed text-muted">
              Phase 1 preview. AI food recognition, store billing, verified nutrition records and prayer-time calculation are upcoming and clearly labelled. Nothing on this site is medical advice.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((column) => (
              <div key={column.title}>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{column.title}</p>
                <ul className="space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="text-[13px] text-secondary transition hover:text-ink">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-[11px] text-muted">
          <p>© {new Date().getFullYear()} SynapX. Sunnah Fit is a Phase 1 foundation product.</p>
          <p>No fabricated ratings, testimonials or download counts — ever.</p>
        </div>
      </div>
    </footer>
  );
}
