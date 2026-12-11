# Triad RTS

A browser-based real-time strategy game with three asymmetric races, built on a
deterministic simulation core. The same simulation code runs the playable game
in the browser and a headless **balance lab** in Node, which will run thousands
of scripted bot-vs-bot matches per matchup and turn race balance from guesswork
into measurement.

The races, names and art are original. Opponent AI is scripted rules only, with no machine learning.

## Status

Early prototype. What works today:

- Deterministic fixed-tick simulation (20 ticks/s, integer fixed-point maths, seeded RNG, FNV-1a state hash)
- Seeded, point-symmetric 64×64 maps with rock clusters and two mirrored bases
- A* pathfinding (8-directional, no corner cutting, deterministic tie-breaking)
- Worker economy: mine → carry → deposit loop, field depletion, spreading workers over a mineral line
- Production queues with cost, build time, supply checks, cancel/refund and rally points
- Command-log replays that reproduce a game bit for bit
- Three races with data-driven definitions (HQ, worker, one combat unit each)
- Canvas 2D client: box selection, context commands, minimap, HUD, interpolated rendering, game speed
- Scripted economy bot as a placeholder opponent
- Headless runner with a per-race income matrix
- 79 tests (`node:test`)

Not yet built: combat, construction, tech trees, the races' signature mechanics, fog of war,
unit collision and group steering, an army-controlling AI and the balance lab itself.
See [docs/ROADMAP.md](docs/ROADMAP.md).

## Running

Requires Node 22+. No runtime dependencies; TypeScript is the only dev dependency.

```bash
npm install        # installs TypeScript
npm run serve      # builds and serves on http://localhost:5173
npm test           # builds and runs the test suite
npm run headless -- --matrix --seeds 5     # per-race economy figures
npm run headless -- --seed 3 --races aetheri,loom --seconds 600
```

URL parameters: `?race=loom&enemy=aetheri&seed=42&autostart`.

### Controls

| Input | Action |
|---|---|
| Left click / drag | Select (Shift adds) |
| Right click | Move, harvest (workers on ore), set rally (buildings) |
| Q / W | Train first / second unit of the selected building |
| S | Stop |
| Arrows | Pan camera, or click the minimap |
| Space | Jump to your HQ |
| P, + / − | Pause, game speed |

## Layout

```
src/sim/      deterministic simulation: world, map, pathfinding, commands, systems, hash
src/data/     race and unit definitions (all balance numbers live here)
src/ai/       scripted bots
src/client/   browser client: renderer, camera, input, HUD, game loop
tools/        headless runner (future balance lab)
tests/        node:test suites
docs/         architecture, race design, roadmap
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design rules the simulation must keep.
