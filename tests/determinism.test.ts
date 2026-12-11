import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RACES } from "../src/data/factions.js";
import { seconds } from "../src/sim/fixed.js";
import { hashWorld } from "../src/sim/hash.js";
import { World } from "../src/sim/world.js";
import { runBotGame } from "./helpers.js";

describe("determinism", () => {
  for (const a of RACES) {
    for (const b of RACES) {
      it(`${a} vs ${b}: identical runs produce identical state hashes`, () => {
        const r1 = runBotGame(11, [a, b], seconds(120));
        const r2 = runBotGame(11, [a, b], seconds(120));
        assert.deepEqual(r1.hashes, r2.hashes);
      });
    }
  }

  it("different seeds diverge", () => {
    const r1 = runBotGame(1, ["ironbound", "loom"], seconds(30));
    const r2 = runBotGame(2, ["ironbound", "loom"], seconds(30));
    assert.notEqual(r1.hashes.at(-1), r2.hashes.at(-1));
  });

  it("replaying the command log reproduces the game exactly", () => {
    const ticks = seconds(180);
    const original = runBotGame(21, ["aetheri", "ironbound"], ticks).world;

    const replay = new World({ seed: 21, races: ["aetheri", "ironbound"] });
    for (const sc of original.commandLog) replay.schedule(sc.cmd, sc.tick);
    replay.run(ticks);

    assert.equal(replay.tick, original.tick);
    assert.equal(hashWorld(replay), hashWorld(original));
    assert.equal(replay.commandLog.length, original.commandLog.length);
  });

  it("the hash reacts to a single changed field", () => {
    const w = new World({ seed: 1, races: ["loom", "loom"] });
    const before = hashWorld(w);
    w.owned(0, "worker")[0]!.x += 1;
    assert.notEqual(hashWorld(w), before);
  });
});
