# NOOR Together visual refinement

17 December 2026 · [Simulator gallery](screenshots/refinement/index.html) · [Design system](DESIGN_SYSTEM.md) · [Visual test procedure](VISUAL_TESTING_GUIDE.md)

## Evidence and scope

The gallery contains 48 after captures from an iPhone 17 Pro simulator running iOS 26.5, plus five baseline captures. Open a screen, compare the four palettes, or select **Before and after** for any main tab. Images are compressed WebP at native capture dimensions. Development fixtures remain labelled. Only existing Together mobile code, assets, tests and documentation were targeted. No database, server, billing, account or deployment changes.

The source inventory includes 105 dynamic routes. A baseline simulator sweep attempted 100 of those, excluding private question, history, device and account/profile detail screens. Some frames caught navigation mid-transition. The sweep informed the audit and does not certify all routes. The final set covers twelve screens. The signed-in session was preserved. Signed-out, pairing, destructive actions and private-answer states did not get complete end-to-end visual review.

## Structural pass

| Surface | Baseline finding | Implemented change |
| --- | --- | --- |
| Home | The stage competed with a separate animation row and debugging controls. Quick contact required scrolling. | Wider room, warm framing, floating pause, linked avatars, compact wrapping tools, direct check-in and question actions. Shared scene state and edit history stay intact. |
| Connect | The question was a flat tint. Mood shortcuts lacked press feedback. | A tea scene frames the question. Compact writing view, spring mood presses, three love-action tints and an explicit mutual-reveal check. |
| Play | Large generic icons and repeated construction badges pushed discovery down. | Daily split cover, individual illustrated tiles, compact preview steps. Filtering hides the featured block. Availability stays visible. |
| Journey | Similar tinted cards clipped descriptions. | Scrapped the line limit. A wide camera scene leads to individually colored Deen, Future and learning rows. |
| Profile | The invite pill was inert and subscription status was buried. | Working invitation entry, conditional wedding date and countdown, plan status and direct home editing. |
| Our Deen | A repeated heading and blue pattern dominated. | Garden panorama, green architecture and a geometric band. No generated scripture. |
| Memories and Future | Menu-only entry, blank thumbnails, generic goal state. | Scrapbook cover, larger memory art, illustrated goal entry, anniversary art, neutral weekday strip and visible selected event dot. |
| Furniture | The entire room preceded products. Three narrow columns crowded names. | Collapsible room in Shop, two larger product columns, clear filters shortcut, larger server preview and automatic first selection. |
| Plus | Duplicate promotional text and a generic illustration. | Night-sky artwork, editorial heading, existing server prices and disabled billing action. |
| Entry and onboarding | Repeated vector headers. | Illustrated intro, registration, login, reset and relationship surfaces. Shared form refinements extend to profile, identity, pairing and preferences. |
| Settings, notifications, widgets, learning, AI, rewards and other module pages | Repeated banners, heavy outlines and crowded rows. | Shared compact availability notice, focus styling, quieter grouped rows, illustrated empty states and larger controls. These routes mainly inherit component changes. |

## Visual pass

The first new screenshots showed oversized raster heights overlapping game text and cropping panoramas. Explicit aspect ratios with cleared intrinsic heights corrected both. Dark screenshots also exposed unreadable status icons. Native stack status styles now follow the resolved scheme.

| Mode | Background | Surface | Text | Primary | Button |
| --- | --- | --- | --- | --- | --- |
| Azure light | #F7F9FE | #FFFFFF | #18243D | #405FE0 | #405FE0 |
| Azure dark | #101629 | #1A2238 | #F1F5FF | #9DB5FF | #9DB5FF |
| Blossom light | #FFF8FB | #FFFFFF | #392330 | #D45D8C | #AF396A |
| Blossom dark | #201522 | #302033 | #FFF0F6 | #F7A6C7 | #F7A6C7 |

The existing licensed font packages contain SIL OFL 1.1 notices. Plus Jakarta Sans carries the interface. Cormorant Garamond 600 remains the editorial face to avoid another font download. Noto Sans Arabic covers RTL interface headings too. Noto Naskh Arabic remains reserved for verified reading content. No Quran verses or new Quran-specific font were added. [Type scale](TYPOGRAPHY_GUIDE.md).

The [illustration registry](ILLUSTRATION_GUIDE.md) adds six scenes covering tea, letters, mosque gardens, photography, balloons and moonlight. The tiles depict interlocking hearts, a signpost, birds, a key, domes, paired cards, paints, a cottage, a Ferris wheel, a scrapbook, an envelope, bingo, speech bubbles, puzzle pieces and sunrise. A spare tea tile is included. Furniture continues to use real sprites. The development gallery includes the full game set and panoramas.

## Interaction pass

- Tab transitions, intro paging, toast feedback, dialogs, answer entry, loading and product previews honor reduced motion. The mood shortcut now uses the shared press spring.
- Daily answers and mood notes use an in-memory cache scoped to user, couple and field, with question ID for answers. Successful submissions clear the text. Inactive drafts expire after 30 minutes and sign-out clears the cache. Process termination loses drafts.
- Field labels and search borders respond to focus. Errors retain live announcements. Segments wrap, calendar selections retain a contrasting event marker, and list chevrons mirror in RTL.
- The theme override used for the gallery is development-only and leaves stored preferences untouched. The simulator was returned to Home without an override.

## Verification and remaining work

- Mobile, UI and design-token TypeScript checks passed. Mobile Vitest passed 16 tests across three files, including route registration, room logic, contrast pairs, theme overrides and game artwork presence. All 53 gallery references resolved.
- Expo exported both targets locally. Metro reported 5.84 s for iOS and 9.98 s for Android, with 6.1 MB Hermes bundles each. New WebP assets total 622,088 bytes. These are build metrics. Startup, GPU memory, frame pacing and 60 FPS remain unmeasured.
- No native release compilation, Android device run, small-screen or tablet matrix, VoiceOver/TalkBack session, full RTL or extreme dynamic-type session, paired-device synchronization test or live purchase test was performed. Existing font scaling caps remain. Review modal and keyboard states on hardware.
- Game sessions, love messages, photo libraries, goals, religious planners, seasonal rooms, pet collections and purchasing remain limited by existing implementations. No fake recent sessions, spouse activity, photos, prices or success animations were added. Full-screen memory browsing, playable games, additional room transitions and unavailable milestones still require underlying product work.
