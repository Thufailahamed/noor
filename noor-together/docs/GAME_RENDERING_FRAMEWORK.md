# Game rendering framework

The existing React Native session route dispatches to game-specific components. Connect Four uses a flex grid, Mini Golf uses normalized scene coordinates and native Animated trajectory interpolation, and Cooking uses a native virtual plate and ordered task controls. Game state arrives from redacted server snapshots. Rendering has no game-authority responsibilities and never submits final scores.

Connect Four and Mini Golf check the existing reduced-motion setting. Neither needs a continuous idle render loop. General camera controls, sprites, texture atlases, particles, transitions, object pooling and a reusable continuous scene loop remain future Phase 5.1 work.
