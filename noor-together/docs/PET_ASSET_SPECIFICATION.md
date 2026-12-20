# Sprite assets v1

The generated RGBA PNGs in apps/mobile/assets are 1254 pixels square. Bloom contains the Persian, maple the tabby, mist the British Shorthair and honey the lop. Four columns are 313.5 source pixels apart. Mobile crops come from scripts/atlas.py and crops.json. The foot anchor is near (73,140) inside a 146 unit square with a separate contact shadow and a one-cell navigation footprint. Bow offsets vary by pose. Sleep and feeding hide the bow.

Garden uses measured alpha bounds for lavender, sunflower, tulip and rose. Each row goes from seed to bloom. The admin preview shares measured crop bounds with mobile.

Use new versioned filenames for replacement sheets. Update literal Metro imports, database catalog keys, the admin preview copy and SHA-256 entries in scripts/check-assets.mjs. Run node scripts/check-assets.mjs. Check crop bleed, paw contact, mirroring, bow registration and small-scale readability manually. Generated art still needs an animation and alpha-edge review.

## Phase 3.1

Run blender -b -P scripts/render-companion.py -- model.glb 1 8 output, then python3 scripts/pack-companion.py output with Pillow installed. Supply grounded animated models facing negative Y. Inspect shadows separately and check all poses for clipping before registration.

The second Persian atlas snow-care-v1.png provides frames 12–27. Run python3 scripts/atlas.py with Pillow to validate and regenerate measured bounds. The profile and terrace illustrations are nook.png and terrace.png. Both Persian layers stay mounted during expression changes to prevent stale frames.
