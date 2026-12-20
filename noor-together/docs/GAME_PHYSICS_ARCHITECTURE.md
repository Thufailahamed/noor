# Game physics architecture

The shared game engine exposes `simulateShot` in `src/physics.ts`. Positions use a normalized 100×160 course. The server accepts angle (-180 to 180 degrees) and power (5–100). It computes initial velocity, then runs at 60 simulation steps per second with a maximum of 480 steps. Friction multiplies velocity by 0.98 each step; boundary and rectangle contacts reflect the relevant component with a restitution factor of 0.75. A slow enough ball within five units of the cup completes the level.

The authoritative result stores a sampled shot path and position. Only these computed values enter the game snapshot. The client can animate the sampled trajectory and adjust aim while retaining accessible tap controls. No idle simulation loop is needed. The current collision model uses expanded rectangles; slopes, moving colliders, rotation, angular momentum and general rigid-body systems are outstanding.
