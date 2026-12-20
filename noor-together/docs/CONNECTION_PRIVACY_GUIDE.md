# Connection Privacy Guide (Phase 4.1)

This guide complements [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md), [MUTUAL_REVEAL_SECURITY.md](MUTUAL_REVEAL_SECURITY.md), [MEDIA_SECURITY.md](MEDIA_SECURITY.md) and [CONNECTION_PRIVACY_POLICY.md](CONNECTION_PRIVACY_POLICY.md). It states exactly what Phase 4.1 stores, who can read it, and where private content must never appear.

## Principles

1. **Private by default** — drafts, unrevealed answers, private moods/reflections, sealed Open When letters, drawings, voice letters and postcards are visible only to their author or the linked spouse at the authorized moment.
2. **Server-authorized** — hidden content is omitted server-side before serialization; the client never receives it early and hides it.
3. **No surveillance** — no GPS/location permission, no background tracking, no hidden reading of partner activity.
4. **No AI inference** — recommendations are deterministic over explicit preferences/feedback metadata; no private content is sent to any AI provider or inspected by an LLM.
5. **No E2EE claim** — data is encrypted in transit (TLS) and at rest by Cloudflare, and access-controlled at the application layer. We do not claim end-to-end encryption.
6. **No therapeutic claims** — reflection prompts and check-ins are not therapy, diagnosis or crisis support.

## Visibility matrix

| Data | Author | Spouse | Third account |
|---|---|---|---|
| Daily answer before mutual reveal | ✅ | ❌ (`partner` only `{answered, body:null}`) | ❌ |
| Daily photo/voice media id, drawing id | ✅ | ❌ until reveal (`partnerExtra` null) | ❌ |
| Question draft | ✅ only | ❌ | ❌ |
| Daily revealed exchange | ✅ | ✅ | ❌ |
| Mood entry set to private | ✅ | ❌ | ❌ |
| Mood entry shared (opt-in) | ✅ | ✅ while linked & sharing on | ❌ |
| Mood `whatHappened` / `supportNote` | stored with entry; follows entry visibility | only when entry shared | ❌ |
| Journey shared reflection | ✅ | ✅ | ❌ |
| Journey private reflection | ✅ only | ❌ | ❌ |
| Love note draft | ✅ only | ❌ | ❌ |
| Sent letter | ✅ | ✅ after send/open | ❌ |
| Drawing draft | ✅ only | ❌ | ❌ |
| Sent drawing | ✅ | ✅ | ❌ |
| Voice letter draft | ✅ only | ❌ | ❌ |
| Sent voice letter | ✅ | ✅ (audio via authorized `/media/:id`) | ❌ |
| Postcard (sent/opened) | ✅ | ✅ | ❌ |
| Open When draft | ✅ only | ❌ | ❌ |
| Sealed Open When letter | ✅ | metadata only (condition, title, availableFrom, locked); body/media/voice/drawing ids withheld; 403 on detail | ❌ |
| Open When letter after open / unlocked | ✅ | ✅ | ❌ |
| Open When `availableFrom` future | ✅ | metadata only, open returns `403 locked_until` | ❌ |
| Long-distance availability | ✅ | only if author enabled `shareAvailability` | ❌ |
| Together Time session/responses | ✅ | ✅ | ❌ |
| Inbox archive/save state | ✅ only | ❌ (per-user) | ❌ |
| Monthly recap | ✅ | ✅ (couple-shared, explicit selection) | ❌ |
| Custom ritual | ✅ | ✅ (visible only to owning couple) | ❌ |
| Relationship preferences (own words) | ✅ | only if opt-in shared | ❌ |
| Media asset | owner + active couple members | active couple members | ❌ |
| Analytics events | name + user id + couple id only | — | admin aggregate only |

## What never leaves the server in metadata channels

The following channels carry **no private content** (no answer text, letter body, recording content, postcard message, mood note, private reflection, drawing strokes, session responses, recap items):

- Push notifications: category + generic neutral title/body + route with id. For subtype studio messages (`voice_letter`, `postcard`, `drawing`, etc.) the generic partner message notification is skipped because the source item emits its own route-only notification.
- Realtime WebSocket events: event type + ids/version/flags only.
- Timeline `connection_events`: human-readable metadata such as "Sent a love letter" / "Opened a postcard" — never content bodies.
- Analytics `product_events`: event name + user id + couple id + timestamp. No free text, no target content, no mood values.
- Logs: request logging does not log bodies; error responses use generic validation messages. (Application-level logging policy: do not add content logging.)

## New Phase 4.1 privacy controls

- **Open When sealing** is enforced in serializers (`toOpenWhen`) and in the open endpoint, including date locking evaluated in the couple time zone.
- **Voice/audio validation** ensures only couple-owned audio MIME media ≤10 MB can be referenced; images must be images; drawings/voice letters referenced by postcards/Open When/daily answers must be authored by the same user in the same couple.
- **Long-distance availability** is hidden from the partner unless explicitly shared.
- **Per-user inbox state** is keyed by user id; actions never mutate the partner's archive.
- **Open When edit lock**: once opened, the author can no longer edit (`409 locked`).
- **Messaging subtypes**: reference ids are validated against couple/author ownership before insert; message serialization includes subtype/referenceId only for authorized couple messages.

## Analytics consent and controls

`POST /users/me/events` and server `track()` calls record content-free events; client-side events are skipped when the latest `analytics` consent is `false`. Connection privacy settings (`/connect/privacy`) explain current data use; there is no hidden third-party analytics SDK.

## Deletion and unlink behavior

- Author soft-delete for letters, drawings, voice letters, postcards, Open When drafts/sent (opened letters retained for recipient), custom rituals, moods, messages, etc.
- Unlinking ends immediate access to the shared space and abandons active journeys; future letters are cancelled (Phase 4 behavior).
- Account deletion (existing flow) removes R2 media objects owned by the user and deletes the account data per existing policy.
- Soft-deleted items are excluded from all lists, inbox derivation, recaps and partner reads.

## Limitations / verification

- Sharing links or physical device compromise are out of scope; the app relies on device lock and account auth.
- No independent security audit or penetration test has been performed. The server-side hiding is verified by automated tests (including third-account isolation), not by external audit.
- Media privacy relies on authorized streaming (`/media/:id`); clients must not persist or cache private audio/photos in shared locations. The mobile app requests audio/photos via authorized headers and uses `no-store` responses.
- Admin content tools expose catalog content (questions/templates), not couple-private data.
