# Dream Board Engine

- Reuses the existing `dream_boards` table (extended) with `dream_board_elements` and `dream_board_templates`.
- Boards support title, description, category, private/shared visibility, cover key, optional template key, normalized document JSON and version. Elements support text, image (private media authorization), original illustration, savings goal link, life goal link, shape/sticker metadata, normalized x/y/width/height, rotation, z-index and style JSON.
- Templates: 8 original seeded templates (future home, travel dreams, family hopes, education, business, financial freedom, pilgrimage, slow living) with palette/layout/cover metadata and provenance/licence.
- Editing: optimistic `baseVersion` conflict detection returns `409 version_conflict`. Mobile board supports drag via PanResponder and accessible nudge/resize buttons (up/down/left/right, smaller/bigger, remove). Linked savings/goal elements read authorized goal data only.
- Privacy: private boards owner-only; shared boards editable by both spouses. Media references must be owned private media; savings/goal links must be visible to the caller. Realtime event `dream.board.updated` carries board ID only.
- Integration target: board may include savings goal + milestone elements; virtual home planning-room link opens the board screen. It uses original procedural artwork rather than porting the full Creative Studio canvas engine into this screen (documented deviation).
