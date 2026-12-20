# Game performance report

Final Worker dry-run: 1,457.43 KiB raw, 268.09 KiB gzip. Final iOS and Android Expo JS bundles: about 7.1 MB each. All 27 games are registered, and game-specific artwork is bundled locally as optimized WebP. Golf has at most 480 simulation ticks per action, drawing batches points, and turn-based games render on state updates. These are local build and design measurements. Actual device frame pacing, memory, battery, end-to-end request latency, launch time and production infrastructure costs are not yet measured.
