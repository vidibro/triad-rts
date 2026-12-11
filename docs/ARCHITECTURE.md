# Architecture

## Layers

```
 input (mouse, keys, bots)
        │  Command objects only
        ▼
 ┌─────────────────────────────┐
 │ src/sim — World.step()      │  deterministic, no DOM, no clock
 │  commands → production →    │
 │  harvest → movement → supply│
 └─────────────────────────────┘
        │  read-only
        ▼
 src/client (Canvas 2D, HUD)      tools/headless (Node)
```

The simulation never imports from `src/client`. The client never mutates simulation state;
it only calls `world.schedule(command)`. Bots use exactly the same command interface as a
human player.

## Determinism rules

Lockstep multiplayer, replays and the balance lab all depend on these. Breaking one is a bug,
even when the game still looks right.

1. **Integers only in state.** Positions are in sub-units (`SUB = 256` per tile). Speeds are
   sub-units per tick. Use `isqrt`, `idiv` and `Math.trunc`; never store a float.
2. **No hidden inputs.** No `Math.random()`, `Date`, `performance.now()` or anything
   environment-dependent inside `src/sim`. Randomness comes from `world.rng`.
3. **Stable iteration order.** Iterate `world.entities` (a `Map` in ascending id order) or
   sort by id. Never iterate a `Set` of objects or rely on object identity for ordering.
4. **All input is a Command,** applied at the start of a tick. Valid commands are appended
   to `world.commandLog` with their tick, which is a complete replay.
5. **Everything that affects the future goes into `hashWorld`.** Render-only data (previous
   positions for interpolation, selection) stays out of the World.

`tests/determinism.test.ts` checks rules 1–4 across all nine race pairings and checks
that replaying the command log reproduces the final hash.

## Tick order

1. Apply commands scheduled for this tick (validated in `commands.ts`)
2. `productionSystem`: count down queues, spawn finished units, apply rally points
3. `harvestSystem`: worker state machine (toField → mining → toBase)
4. `movementSystem`: path following
5. Recompute supply
6. `tick++`

New systems (combat, vision, abilities) slot into this list; their order matters and should be
documented here.

## Data-driven balance

Every number a designer would tune lives in `src/data/factions.ts`. Systems read definitions
through `getDef(kind)`. The balance lab will load modified copies of these tables, so no
system may hard-code a unit-specific number.

## Client

- Fixed-timestep accumulator in `main.ts`; rendering interpolates between the previous and
  the current tick (`RenderState.prev`, `alpha`).
- Terrain is pre-rendered to an offscreen canvas once.
- `window.__triad` exposes the world, the selection and the camera for debugging and
  Playwright tests.
