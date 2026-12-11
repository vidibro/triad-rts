# Roadmap

**Project success:** a full match is playable against a scripted AI with any race,
replays reproduce matches exactly, and every matchup lands at 45–55% win rate in the
balance lab across several scripted strategies.

Each milestone should leave the game playable, tested and documented.

## Done: foundation

Deterministic simulation core, maps, A* pathfinding, worker economy, production queues,
command-log replays, browser client, economy bot, headless runner and tests.

## Milestone 1: economy, construction and tech for all three races

- Workers construct buildings (placement preview, footprint validation, build time)
- Supply structures per race; each race's production model (queues / thread pool / warp-in)
- Tech requirements and a second tier of units per race
- Second resource type for advanced units
- One field per worker at a time, with workers moving to free fields when one is busy

## Milestone 2: combat

- Attack, attack-move, hold position, target acquisition and leashing
- Damage and armour types, projectiles (abstract), death and cleanup
- Sustain mechanics: repair, self-repair, shields
- Victory and defeat conditions

## Milestone 3: movement at scale

- Unit collision and separation steering
- Flow fields for group moves; formations that keep relative positions
- 200+ units at 20 ticks per second, with profiling numbers

## Milestone 4: fog of war and vision

- Per-player visibility grid, explored and unexplored areas, sight ranges
- Simulation queries respect vision (AI can't cheat)

## Milestone 5: scripted AI

- Build-order scripts per race, scouting, attack timing, simple micro (focus fire, retreat)
- Several strategies per race (rush, economy, tech)

## Milestone 6: balance lab

- Run N matches per matchup × strategy × seed in parallel `worker_threads`
- Win-rate matrix with confidence intervals, game length, cost-efficiency of trades
- Parameter sweeps over `factions.ts` (e.g. "Trooper damage 5–8")
- Browser dashboard for results

## Milestone 7: replays and lockstep readiness

- Save and load replay files; replay viewer with seek
- Periodic state hashes in replays, with drift detection pointing to the first divergent tick

## Milestone 8: map editor

- Paint terrain, place bases and resources, symmetry tools, validation (connectivity, fairness)

## Known issues in the foundation

- Units overlap (no collision yet)
- Several workers can mine one field at the same time
- Supply is capped by the HQ alone (Loom at 12, others at 15) because supply structures don't
  exist yet. The headless matrix shows the resulting income gap (`npm run headless -- --matrix`).
