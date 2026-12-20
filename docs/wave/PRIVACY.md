# NOOR Wave: privacy

Everything Wave knows stays on the device. Phase 1 makes no Wave network request of any kind.

## Kept on the device

| Data | Default | Removed by |
| --- | --- | --- |
| Open session: wave, start, pauses | While it is open | Leaving the completion page |
| Session history: wave, start, time open | **Off** | Deleting one, all, or all Wave data |
| Reflections and intentions | Only what the person writes | Deleting the entry, or all Wave data |
| Circle drafts | Only what the person makes | Deleting the circle, or all Wave data |
| Theme, reminders and other settings | Defaults | Deleting all Wave data |

The entry `noor-wave-v1` is not part of account backup or sync. "Export a copy" opens the share sheet with the person's
own data as text; where it goes is their choice.

Sessions under 30 seconds are never added to history. History records how long a session was open. It never claims that
someone prayed, read or finished anything.

## Place

Wave reads the prayer place already set in the app, to work out times on the device. The widest thing it could ever share
is one of fourteen broad regions, only after `shareRegion` is turned on. The coordinate and the city are not part of any
service contract or globe data type.

## Global prayer views (Phase 3)

The prayer layer, the region sheet, the city explorer, the Tahajjud sanctuary and the worship reminders are calculated on
the device from astronomy and the app's offline list of 2,264 places. No coordinate, city, time or setting is sent to
calculate them, and nothing about them is sent afterwards. Tapping a point on the globe never asks for or uses the
device's location. Recent and favourite cities (at most twelve each) are kept in `noor-wave-v1` and removed with all
Wave data. "Use as my place" in the city explorer changes the app's prayer place, as choosing a city in prayer settings
does. The globe shows calculated times only: no person, count of people or live adhan is shown.

## What a later phase may send

`POLICIES` in `src/wave/services/contracts.ts` lists every field each service may send. A change there is a privacy
change: update this page and the privacy policy with it. Presence will use a token that lives only as long as the session
and is not linked to an account. Nobody is counted unless they turn on anonymous participation, which starts off.

Before presence is switched on, the server must withhold small counts, so that a region with few people does not point
to one person.

## Analytics

No Wave event is sent. `src/wave/analytics.ts` is a contract only, because the server refuses names it does not know.
To switch one on: add it to the server's list, add it to the privacy policy, then send it through the existing queue and
its off switch. Which wave, when, for how long, where, and anything written are never allowed as properties.

## Never

Names of participants, exact location, rankings, streaks for worship, chat or free text between strangers, missed
prayers, who did not join, or advertising based on any of this.
