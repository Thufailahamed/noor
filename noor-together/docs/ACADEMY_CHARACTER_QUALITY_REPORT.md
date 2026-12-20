# Academy Character Quality Report & Character Bible Summary

**Universe:** 6 fictional couples, 12 fictional adult characters — established in
`packages/academy/src/immersive.ts` (`COUPLES`, `CHARACTERS`) and seeded to
`academy_characters`. The earlier stale 6-couple list in `engines.ts` (`ACADEMY_CHARACTERS`)
was removed in 10.2 and its seed loop deleted so there is one consistent bible. All are
labelled fictional; no depiction of Allah or Prophets; no real users or religious authorities.

## Character bible

| Key | Name | Couple | Stage / narrative role | Personality & growth | Palette (skin / hair / clothing / accent / hijab) | Cultural notes | Common environments |
| --- | --- | --- | --- | --- | --- | --- | --- |
| adam | Adam | adam-maryam | Newlyweds; unspoken expectations | Earnest, quietly assumes; learns to ask/design routines | #C68E5E / #2B2118 / #327A62 / #C5A46D | Levantine family; tea-and-walk evenings | cozy-living-room, kitchen, study-room |
| maryam | Maryam | adam-maryam | Newlyweds; communicates needs | Organised, warm, carrying needs silently → names them early | #A9744F / #1E1710 / #B77D79 / #80AC91 / hijab #7A4E68 | South Asian family; weekend cooking | cozy-living-room, ramadan-dining, kitchen |
| yusuf | Yusuf | yusuf-amina | Working professionals | Supportive, demanding job, calendar honesty | #8F5E3B / #171310 / #26334D / #C5A46D | North African family; weekend football | modern-apartment, home-office |
| amina-fintech | Amina | yusuf-amina | Working professionals; career/study | Ambitious, thoughtful, values sequencing support | #6E4525 / #120D0A / #C78D73 / #327A62 / hijab #24506B | West African family; book club | modern-apartment, park, finance-workspace |
| ibrahim | Ibrahim | ibrahim-safiya | Parents; mental load | Hands-on father learning ownership not “helping” | #D3A071 / #3A2A1A / #25463C / #E8DDCD | Turkish family; park weekends | childrens-playroom, kitchen, family-dining-room |
| safiya | Safiya | ibrahim-safiya | Parents; routines/ambition | Values predictable routines, gentle honesty | #E8B98A / #5A3A22 / #A6A4C8 / #FAF7EF / hijab #8A7CA8 | British Muslim convert; library story-time | childrens-playroom, home-office |
| omar | Omar | omar-hana | Long-distance marriage | Communicates by voice note; learns scheduled calls | #B57E52 / #201812 / #80AC91 / #26334D | Egyptian family; airport goodbyes | airport-waiting, home-office, evening-balcony |
| hana | Hana | omar-hana | Long-distance marriage | Holds home ground; protects rhythm/rest | #D9A066 / #241611 / #327A62 / #C78D73 / hijab #4E7A5E | Indonesian family; morning calls | home-office, kitchen, evening-balcony |
| zayd | Zayd | zayd-layla | Young professionals/finance | Spreadsheet-loving; saving includes peace of mind | #9C6B43 / #1C130C / #C5A46D / #25463C | Pakistani family; Friday calls | finance-workspace, study-room |
| layla-finance | Layla | zayd-layla | Young professionals/finance | Generous planner pairing joy with goals | #C98A5B / #2A1B12 / #B77D79 / #80AC91 / hijab #96604A | Moroccan family; market Saturdays | finance-workspace, kitchen |
| hassan | Hassan | hassan-khadija | Older couple/lifelong | Gardener, adapting to emptier house | #A97A4E / #8A8378 / #E8DDCD / #327A62 | Yemeni family; courtyard mornings | traditional-courtyard, park, evening-balcony |
| khadija-elder | Khadija | hassan-khadija | Older couple/lifelong | Keeper of stories, new rhythms | #7C5230 / #4A4038 / #C78D73 / #FAF7EF / hijab #6B4A3A | Sudanese family; storytelling evenings | traditional-courtyard, family-gathering |

## Consistency guarantees

- Same palette/name/couple keys across `academy_characters`, story definitions, API detail,
  mobile SVG renderer and character sheet artwork assets (12 rows seeded in 10.2).
- Story validator enforces every referenced `characterKey` exists, is in the story cast, and
  expressions are one of `neutral, happy, thoughtful, concerned, surprised, tired, reflective`.
- Hijab presence/colour is defined per palette and rendered consistently in `AnimatedCharacter`.
- Relationships/interactions appear only as respectful, modest everyday scenes; no romanticized
  depiction of abuse/coercion; safety content is separate and not gamified.
- Common environments per character reuse the 20-environment registry (see illustration report).

## Remaining gaps

- Figures are original procedural SVG illustration (not hand-drawn character plates/skeletal
  rigs); see animation report. Facial consistency is enforced in code paths and palettes, but
  visual review on devices is Blocked.
