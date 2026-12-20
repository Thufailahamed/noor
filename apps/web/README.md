# NOOR public website

Run `node apps/web/server.mjs` from the repository root with Node 22.13+ or 24. Open http://127.0.0.1:3030. The root shortcut is `npm run dev:web`. No package installation is required. Keep the companion stage in `apps/companion/assets/lulu/stage.txt` available alongside the server.

From this directory, run `node --test test.mjs` to verify links and product routes. Run `node build.mjs` to generate a static preview in dist. The Node server renders directly from source. Static hosting alone cannot handle POST /submit.

## Hosting and launch

- Configure HOST and PORT for your host. Use HTTPS and preserve the original Host header at the reverse proxy. The built-in throttle uses the socket address, so set up per-client limits at the edge and adapt the server throttle before placing it behind a shared proxy.
- Set NOOR_WEB_DATA to a private persistent directory for one Node instance. SQLite stores registrations and messages in web.sqlite. Keep the directory outside any static root. Restrict access, configure backups and agree on retention and removal procedures.
- Forms record submissions only. Connect a monitored inbox and mailing platform, confirm consent and unsubscribe handling, and assign responsibility for responding to data requests before accepting public signups.
- Review policy drafts, founder copy, concept art, editorial content and product statuses with the relevant owners. Add verified social and download links when available.
- The artwork uses generated concept scenes, original repo product assets and a live Companion stage. The font and 3D runtime licences are included in public.
