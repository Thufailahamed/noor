# Performance checks

The two PNGs occupy 4,748,713 bytes on disk. Two 1254-square RGBA buffers would occupy about 12 MiB before native scaling, duplicates or compositing. This is an estimate. The texture cache belongs to React Native. Store preview fetches are lazy, checked against R2 hashes and cached in memory by hash. Bundled art survives offline. Remote previews have retry but no persistent pack cache.

In a development build choose Inspect to see bounds, footprints, revision and JS frame callbacks per second. This is not a GPU frame measurement. Profile release builds with Instruments and Android Studio for idle power, frame times, peak memory and rapid inventory scrolling. Compare fit, 3× pan, rain and drag on physical mid-range devices. Motion pauses on blur or background and respects reduced motion. Culling, adaptive quality and gesture worklets remain open.
