# Race design

Three races, each asymmetric along the same three axes: **how they produce units**,
**how they provide supply** and **how they sustain units**. Balance comes from these
axes interacting, not from mirrored stats.

Current implementation: every race has an HQ, a worker and one combat unit with distinct
stats, but all three share the generic production queue and HQ-only supply. Everything
below marked *planned* is design intent.

## Ironbound

Industrial and adaptable. Mid-cost, sturdy units; strong defence; flexible positioning.

| Axis | Design |
|---|---|
| Production | Classic per-building queues; add-ons unlock advanced units *(planned)* |
| Supply | Supply depots that can be lowered to let units pass *(planned)* |
| Sustain | Workers repair mechanical units and buildings for ore *(planned)* |
| Signature | Buildings lift off and relocate; artillery can deploy into a stationary mode *(planned)* |

Units today: Foundry Core (HQ, 15 supply), Rigger (worker), Trooper (ranged infantry).

## The Loom

Self-replicating constructs. Cheap, fast and fragile; wins by numbers and map control.

| Axis | Design |
|---|---|
| Production | All units are woven at the Spindle from a regenerating pool of "threads", not a queue *(planned)* |
| Supply | Supply nodes that also extend the lattice *(planned)* |
| Sustain | Slow self-repair for every unit; faster on the lattice *(planned)* |
| Signature | A ground lattice that spreads from structures, speeds up Loom units and is required for building *(planned)* |

Units today: Spindle (HQ, 12 supply), Weaver (worker), Lancer (fast melee).

The lattice is a mechanical construct network. It is deliberately **not** biological, and the
race has no infection, disease or plague mechanics.

## Aetheri

Crystal-bound. Few, expensive, durable units with powerful abilities.

| Axis | Design |
|---|---|
| Production | Warp units in near beacons after a cooldown; buildings need beacon power *(planned)* |
| Supply | Beacons provide supply and power *(planned)* |
| Sustain | Regenerating shields on top of hit points; hit points do not regenerate *(planned)* |
| Signature | Short-range blink for some units; energy-based abilities *(planned)* |

Units today: Sanctum (HQ, 15 supply), Acolyte (worker), Warden (heavy melee).

## Content limits

The game must not contain nuclear weapons, missiles or rockets, realistic explosions,
disease or infection mechanics, or anything modelled on real weapons. Projectiles are
abstract (energy bolts, shells, thrown shards), and hit effects are stylised flashes.
