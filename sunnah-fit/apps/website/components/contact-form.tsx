'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';

/** Contact form that opens the visitor's email client; no message is sent by the website itself. */
export function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Launch updates');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [prepared, setPrepared] = useState(false);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !message.trim()) {
      setError('Enter your name, a valid email address and a short message.');
      return;
    }
    setError(null);
    const subject = `Sunnah Fit — ${topic}`;
    const body = `Name: ${name.trim()}\nEmail: ${email.trim()}\n\n${message.trim()}`;
    const mailto = `mailto:support@synapx.example?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setPrepared(true);
    window.location.href = mailto;
  };

  return (
    <form onSubmit={submit} className="card-dark space-y-4 p-5 md:p-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="mb-1.5 block text-xs font-semibold text-secondary">
            Your name
          </label>
          <input
            id="contact-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            autoComplete="name"
            className="h-11 w-full rounded-xl border border-line-strong bg-surface2 px-3.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
            placeholder="Your name"
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="mb-1.5 block text-xs font-semibold text-secondary">
            Email address
          </label>
          <input
            id="contact-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="email"
            className="h-11 w-full rounded-xl border border-line-strong bg-surface2 px-3.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
            placeholder="you@example.com"
          />
        </div>
      </div>
      <div>
        <label htmlFor="contact-topic" className="mb-1.5 block text-xs font-semibold text-secondary">
          Topic
        </label>
        <select
          id="contact-topic"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          className="h-11 w-full rounded-xl border border-line-strong bg-surface2 px-3.5 text-sm text-ink focus:border-brand focus:outline-none"
        >
          <option>Launch updates</option>
          <option>Early access enquiry</option>
          <option>Partnership</option>
          <option>Press & media</option>
          <option>Support</option>
        </select>
      </div>
      <div>
        <label htmlFor="contact-message" className="mb-1.5 block text-xs font-semibold text-secondary">
          Message
        </label>
        <textarea
          id="contact-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          required
          rows={5}
          className="w-full rounded-xl border border-line-strong bg-surface2 px-3.5 py-3 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
          placeholder="Tell us how we can help or what you’d like to see in Sunnah Fit."
        />
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-[#6b2a2a] bg-[#2a1414] px-3 py-2 text-xs text-[#fca5a5]">
          {error}
        </p>
      ) : null}
      {prepared ? (
        <p role="status" className="rounded-xl border border-line-strong bg-surface2 px-3 py-2 text-xs leading-relaxed text-secondary">
          Your email app should open with the message prepared. Nothing is sent from this website itself. If no email app opened, write to{' '}
          <span className="font-semibold text-ink">support@synapx.example</span>.
        </p>
      ) : null}
      <button type="submit" className="btn-primary w-full sm:w-auto">
        <Send size={15} /> Prepare email
      </button>
      <p className="text-[11px] leading-relaxed text-muted">
        Phase 1 has no contact backend and uses a placeholder address. This form never stores or transmits your message on the website. Replace the support address and connect a verified inbox before launch.
      </p>
    </form>
  );
}
