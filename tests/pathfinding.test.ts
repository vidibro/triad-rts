import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GameMap, TERRAIN_ROCK } from "../src/sim/map.js";
import { findPath, rectOf } from "../src/sim/pathfinding.js";

function open(size = 20): GameMap {
  return new GameMap(size, size);
}

describe("A* pathfinding", () => {
  it("walks a straight line on open ground", () => {
    const res = findPath(open(), { start: { x: 2, y: 5 }, goal: rectOf(9, 5), mode: "enter" });
    assert.equal(res.complete, true);
    assert.equal(res.path.length, 7);
    assert.deepEqual(res.path.at(-1), { x: 9, y: 5 });
  });

  it("uses diagonals", () => {
    const res = findPath(open(), { start: { x: 0, y: 0 }, goal: rectOf(5, 5), mode: "enter" });
    assert.equal(res.path.length, 5);
  });

  it("routes around a wall", () => {
    const m = open();
    for (let y = 0; y < 15; y++) m.setTerrain(10, y, TERRAIN_ROCK);
    const res = findPath(m, { start: { x: 5, y: 5 }, goal: rectOf(15, 5), mode: "enter" });
    assert.equal(res.complete, true);
    for (const p of res.path) assert.ok(m.passable(p.x, p.y));
    assert.ok(res.path.some((p) => p.y >= 15), "path must go below the wall");
  });

  it("never cuts corners diagonally", () => {
    const m = open(5);
    m.setTerrain(1, 0, TERRAIN_ROCK);
    m.setTerrain(0, 1, TERRAIN_ROCK);
    const res = findPath(m, { start: { x: 0, y: 0 }, goal: rectOf(1, 1), mode: "enter" });
    assert.equal(res.complete, false);
  });

  it("returns the closest reachable tile when the goal is walled off", () => {
    const m = open();
    for (let i = 12; i <= 18; i++) {
      m.setTerrain(i, 12, TERRAIN_ROCK);
      m.setTerrain(i, 18, TERRAIN_ROCK);
      m.setTerrain(12, i, TERRAIN_ROCK);
      m.setTerrain(18, i, TERRAIN_ROCK);
    }
    const res = findPath(m, { start: { x: 2, y: 2 }, goal: rectOf(15, 15), mode: "enter" });
    assert.equal(res.complete, false);
    const end = res.path.at(-1)!;
    assert.ok(Math.max(Math.abs(end.x - 15), Math.abs(end.y - 15)) <= 4);
  });

  it("adjacent mode stops next to an occupied footprint", () => {
    const m = open();
    m.occupy(10, 10, 3, 99);
    const res = findPath(m, { start: { x: 2, y: 2 }, goal: rectOf(10, 10, 3), mode: "adjacent" });
    assert.equal(res.complete, true);
    const end = res.path.at(-1)!;
    const inside = end.x >= 10 && end.x <= 12 && end.y >= 10 && end.y <= 12;
    assert.equal(inside, false);
    assert.ok(end.x >= 9 && end.x <= 13 && end.y >= 9 && end.y <= 13);
  });

  it("is deterministic", () => {
    const m = open(40);
    for (let i = 5; i < 35; i += 3) m.setTerrain(i, 20, TERRAIN_ROCK);
    const a = findPath(m, { start: { x: 1, y: 1 }, goal: rectOf(38, 38), mode: "enter" });
    const b = findPath(m, { start: { x: 1, y: 1 }, goal: rectOf(38, 38), mode: "enter" });
    assert.deepEqual(a.path, b.path);
  });
});
