import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ECONOMY, getDef, hqFor, RACES, workerFor } from "../src/data/factions.js";
import { seconds } from "../src/sim/fixed.js";
import { nearestField } from "../src/sim/systems/harvest.js";
import { World } from "../src/sim/world.js";
import { runBotGame } from "./helpers.js";

describe("world setup", () => {
  for (const race of RACES) {
    it(`${race}: starts with HQ, workers, ore and supply`, () => {
      const w = new World({ seed: 5, races: [race, race] });
      assert.equal(w.owned(0, "hq").length, 1);
      assert.equal(w.owned(0, "worker").length, ECONOMY.startingWorkers);
      assert.equal(w.player(0).ore, ECONOMY.startingOre);
      assert.equal(w.player(0).supplyUsed, ECONOMY.startingWorkers);
      assert.equal(w.player(0).supplyCap, hqFor(race).supplyProvided);
    });
  }
});

describe("harvesting", () => {
  it("a worker completes mining trips and deposits ore", () => {
    const w = new World({ seed: 9, races: ["ironbound", "loom"] });
    const worker = w.owned(0, "worker")[0]!;
    const field = nearestField(w, worker.x, worker.y)!;
    w.schedule({ type: "harvest", player: 0, units: [worker.id], field: field.id });
    w.run(seconds(60));
    const mined = w.player(0).oreMined;
    assert.ok(mined >= ECONOMY.carryAmount * 5, `one worker mined only ${mined} in 60s`);
    assert.equal(mined % ECONOMY.carryAmount, 0);
    assert.equal(w.player(0).ore, ECONOMY.startingOre + mined);
  });

  it("ore fields deplete and are removed", () => {
    const w = new World({ seed: 9, races: ["ironbound", "loom"] });
    const worker = w.owned(0, "worker")[0]!;
    const field = nearestField(w, worker.x, worker.y)!;
    field.amount = ECONOMY.carryAmount * 2;
    w.schedule({ type: "harvest", player: 0, units: [worker.id], field: field.id });
    w.run(seconds(40));
    assert.equal(w.get(field.id), undefined);
    assert.ok(w.player(0).oreMined >= ECONOMY.carryAmount * 2);
  });

  for (const race of RACES) {
    it(`${race}: bot economy grows over five minutes`, () => {
      const { world } = runBotGame(3, [race, race], seconds(300));
      const p = world.player(0);
      assert.ok(p.oreMined > 1500, `${race} mined ${p.oreMined}`);
      assert.ok(world.owned(0, "worker").length > ECONOMY.startingWorkers);
      assert.ok(p.supplyUsed <= p.supplyCap);
    });
  }
});

describe("production", () => {
  it("training costs ore, takes buildTime ticks, and spawns the unit", () => {
    const w = new World({ seed: 4, races: ["aetheri", "loom"] });
    const hq = w.owned(0, "hq")[0]!;
    const wd = workerFor("aetheri");
    w.schedule({ type: "train", player: 0, building: hq.id, unit: wd.id });
    w.step();
    assert.equal(w.player(0).ore, ECONOMY.startingOre - wd.cost);
    assert.equal(hq.queue.length, 1);
    w.run(wd.buildTime - 1);
    assert.equal(w.owned(0, "worker").length, ECONOMY.startingWorkers + 1);
    assert.equal(hq.queue.length, 0);
  });

  it("rejects training without enough ore", () => {
    const w = new World({ seed: 4, races: ["aetheri", "loom"] });
    const hq = w.owned(0, "hq")[0]!;
    w.player(0).ore = 10;
    w.schedule({ type: "train", player: 0, building: hq.id, unit: workerFor("aetheri").id });
    w.step();
    assert.equal(hq.queue.length, 0);
    assert.equal(w.commandLog.length, 0);
  });

  it("rejects training beyond the supply cap", () => {
    const w = new World({ seed: 4, races: ["loom", "loom"] });
    const hq = w.owned(0, "hq")[0]!;
    w.player(0).ore = 10_000;
    const cap = w.player(0).supplyCap;
    for (let i = 0; i < 10; i++) w.schedule({ type: "train", player: 0, building: hq.id, unit: workerFor("loom").id });
    w.step();
    assert.equal(hq.queue.length, Math.min(5, cap - ECONOMY.startingWorkers));
    assert.ok(w.player(0).supplyUsed <= cap);
  });

  it("rejects units the building cannot train and buildings owned by others", () => {
    const w = new World({ seed: 4, races: ["ironbound", "loom"] });
    const hq0 = w.owned(0, "hq")[0]!;
    const hq1 = w.owned(1, "hq")[0]!;
    w.player(0).ore = 1000;
    w.schedule({ type: "train", player: 0, building: hq0.id, unit: "loom.weaver" });
    w.schedule({ type: "train", player: 0, building: hq1.id, unit: "loom.weaver" });
    w.step();
    assert.equal(hq0.queue.length + hq1.queue.length, 0);
  });

  it("cancel refunds the last queued item", () => {
    const w = new World({ seed: 4, races: ["ironbound", "loom"] });
    const hq = w.owned(0, "hq")[0]!;
    w.player(0).ore = 500;
    const unit = getDef("ironbound.trooper");
    w.schedule({ type: "train", player: 0, building: hq.id, unit: unit.id });
    w.schedule({ type: "cancel", player: 0, building: hq.id });
    w.step();
    assert.equal(w.player(0).ore, 500);
    assert.equal(hq.queue.length, 0);
  });
});
