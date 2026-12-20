# Salon navigation

Tile index equals x + 10y. The renderer expands each rotated floor footprint with hearth.cells. Wall art, surface pieces and rugs add no blocked floor. Indoor pots reserve free tiles before the pet chooses a destination. Adjacent open cells form possible furniture interaction points.

Breadth-first search visits at most 100 cells. It reconstructs a shortest cardinal route through parent links, excluding the start. Invalid, disconnected and identical destinations yield no steps. A new layout cancels the active animation and recalculates availability. A blocked starting position moves to a free tile. No open tile means no walker. Door links await playable adjacent rooms.

Run the mobile salon tests for boundary wrapping, furniture and reachable endpoints. The benchmark is in scripts/benchmark-world.ts.

## Phase 3.1

A resting guest reserves one tile. The planner retries reachable candidates before pausing. Pot preferences use Manhattan distance and share the furniture grid.

Two independent walkers reserve both ends of a step in Occupancy. JS callbacks recheck the next edge before native travel. Each cleanup releases only its own reservations. The second walker also responds to local touch.
