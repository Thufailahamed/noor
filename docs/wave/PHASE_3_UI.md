# Phase 3 prayer pages: premium layout

The global prayer pages share one set of surfaces in `apps/quran/mobile/src/wave/prayer/surfaces.tsx`:

- **Panel**: a glass card lit from its leading corner in the colour of what it holds (the next prayer, the night, a setting group).
- **Eyebrow**, **PanelHeader**, **IconTile**: labels in small capitals (Arabic keeps its letter shapes) and tinted icon tiles.
- **Badge**, **PillButton**: statuses in words with their colour. "Live" breathes unless the person prefers less motion.
- **Segmented**: short options in one track, read as radio buttons.
- **PRAYER_TONE**: prayer colours lifted until text in them is readable on panels. The globe keeps its own colours.

Pages: the explorer (sky header, haloed globe, layer panel with the count, time panel with a large UTC clock, a day-gradient scrubber and transport controls, legend, prayer card, grouped links), the city explorer (search field and city cards with local time), a city (today and tomorrow as timelines with the current prayer marked "Now"), Tahajjud (share of places, tonight's countdown and thirds, the hadith as a quotation), how it works (one panel per topic) and settings (one panel per group).

Nothing about behaviour changed: explored time still drives only the globe, and every colour still comes with words.

Screenshots (rendered with react-native-web, globe replaced by a still image): `screenshots/phase3-ui/`.
