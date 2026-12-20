# Collection book

Journal renders the four species and four flower types, dimming undiscovered entries. It includes the visitor, resting pets, ribbon, furniture counts, wall finish and seasonal keepsakes. Achievements, inventory and collections links share this view.

The ribbon is an owned_items purchase. The salon furniture query selects furniture only so accessories cannot enter the editor. To add an accessory, seed the item in a migration and extend the purchase and wear handlers with a stable ID, compatible species, price and entitlement validation. Register its attachment positions in Portrait. The current boolean ownership mirror must become an ID set before adding a second wearable.

## Phase 3.1

Journal shows distinct species and flower counts plus a bounded history of flower cards. Cards never modify shared ownership.

Journal separates Today, Letters, Album and History. Select a pet or plant in Album to inspect the artwork. Letters offers shared flower display after opening. Silk variants appear in the pet wardrobe.
