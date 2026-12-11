// Headless runner: plays bot-vs-bot economy games without a browser and prints
// per-race income figures. This is the seed of the balance lab (see
// docs/ROADMAP.md): today it only measures economy, later it will run full
// matches across seeds and strategies in parallel worker threads.
//
// Usage:
//   node build/tools/headless.js [--seed N] [--seconds S] [--races a,b] [--matrix] [--seeds K]

import { EconomyBot } from "../src/ai/economyBot.js";
import { RACES, type RaceId } from "../src/data/factions.js";
import { seconds, TICK_RATE } from "../src/sim/fixed.js";
import { hashHex } from "../src/sim/hash.js";
import { World } from "../src/sim/world.js";

interface Args {
  seed: number;
  seconds: number;
  races: [RaceId, RaceId];
  matrix: boolean;
  seeds: number;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { seed: 1, seconds: 300, races: ["ironbound", "loom"], matrix: false, seeds: 5 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === "--seed" && v) (args.seed = Number(v)), i++;
    else if (a === "--seconds" && v) (args.seconds = Number(v)), i++;
    else if (a === "--seeds" && v) (args.seeds = Number(v)), i++;
    else if (a === "--matrix") args.matrix = true;
    else if (a === "--races" && v) {
      const [x, y] = v.split(",") as [RaceId, RaceId];
      if (!RACES.includes(x) || !RACES.includes(y)) throw new Error(`Unknown race in ${v}`);
      args.races = [x, y];
      i++;
    }
  }
  return args;
}

interface GameStats {
  hash: string;
  ticks: number;
  ms: number;
  players: { race: RaceId; oreMined: number; workers: number; supply: string }[];
}

function play(seed: number, races: [RaceId, RaceId], secs: number): GameStats {
  const world = new World({ seed, races });
  const bots = [new EconomyBot(0), new EconomyBot(1)];
  const ticks = seconds(secs);
  const t0 = performance.now();
  for (let t = 0; t < ticks; t++) {
    for (const b of bots) b.update(world);
    world.step();
  }
  const ms = performance.now() - t0;
  return {
    hash: hashHex(world),
    ticks,
    ms,
    players: world.players.map((p) => ({
      race: p.race,
      oreMined: p.oreMined,
      workers: world.owned(p.id, "worker").length,
      supply: `${p.supplyUsed}/${p.supplyCap}`,
    })),
  };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (!args.matrix) {
    const s = play(args.seed, args.races, args.seconds);
    console.log(`seed ${args.seed}, ${args.seconds}s (${s.ticks} ticks) in ${s.ms.toFixed(0)} ms — ` +
      `${((s.ticks / s.ms) * 1000 / TICK_RATE).toFixed(0)}x real time`);
    console.log(`final state hash ${s.hash}`);
    console.table(s.players);
    return;
  }

  // Income per race, averaged over seeds and both start positions.
  const totals = new Map<RaceId, { mined: number; games: number }>();
  for (const r of RACES) totals.set(r, { mined: 0, games: 0 });
  for (let seed = args.seed; seed < args.seed + args.seeds; seed++) {
    for (const a of RACES) {
      for (const b of RACES) {
        const s = play(seed, [a, b], args.seconds);
        for (const p of s.players) {
          const t = totals.get(p.race)!;
          t.mined += p.oreMined;
          t.games++;
        }
      }
    }
  }
  console.log(`Average ore mined in ${args.seconds}s by the economy bot (${args.seeds} seeds × 9 pairings):`);
  console.table(
    RACES.map((r) => {
      const t = totals.get(r)!;
      return { race: r, avgOreMined: Math.round(t.mined / t.games), samples: t.games };
    }),
  );
}

main();
