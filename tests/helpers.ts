import { EconomyBot } from "../src/ai/economyBot.js";
import type { RaceId } from "../src/data/factions.js";
import { hashWorld } from "../src/sim/hash.js";
import { World } from "../src/sim/world.js";

/** Run a bot-vs-bot economy game, returning the world and hashes at checkpoints. */
export function runBotGame(seed: number, races: [RaceId, RaceId], ticks: number, every = 100) {
  const world = new World({ seed, races });
  const bots = [new EconomyBot(0), new EconomyBot(1)];
  const hashes: number[] = [];
  for (let t = 0; t < ticks; t++) {
    for (const b of bots) b.update(world);
    world.step();
    if (world.tick % every === 0) hashes.push(hashWorld(world));
  }
  return { world, hashes };
}
