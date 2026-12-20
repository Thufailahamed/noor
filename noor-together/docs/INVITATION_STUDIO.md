# Invitation Studio

Engine helpers: `validateInvitationDraft`, `invitationShareText` in `packages/creative/src/experiences.ts`; screen: `features/creative/cards.tsx` (`InvitationsScreen`).

## Supported occasions

Nikah, wedding, engagement, family gathering, Eid gathering, iftar gathering, anniversary celebration and custom event — 30 original invitation templates across 8 collections (4 each for the first six, 3 for the last two).

## Flow

1. Choose occasion and design; enter title, hosts/names, event date (`YYYY-MM-DD`), optional time, venue, message, dress code, optional contact details and optional photo.
2. `validateInvitationDraft` validates date format, venue, title and length limits, and surfaces notices: invitations remain private until the user explicitly shares/exports, and **no public RSVP website or event page is created** in this phase.
3. Creating a project instantiates the design with the user's text. The client then fills venue/contact placeholder layers and saves the document via the standard creative document save endpoint.
4. The saved design can be exported as JPEG (device capture → private media → export completion → share sheet) or opened in Creative Studio/Print Studio.
5. **Share text only** renders a plain-text invitation summary (title, hosts, names, date/time, venue, dress code, message, contact) via the device share sheet. NOOR Together does not send invitations server-side or track recipients.

## Privacy and limitations

- Invitation projects are private by default; the user may mark them shared with their spouse.
- No RSVP collection, guest list, public URL, map embed or tracker is implemented. Contact information is visible only where the user typed it and shares/exports are their explicit action.
- Publishing is not integrated with any external service.
