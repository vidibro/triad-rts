import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { connected, generateMap, TERRAIN_GROUND } from "../src/sim/map.js";

describe("map generation", () => {
  it("is deterministic per seed", () => {
    const a = generateMap(123);
    const b = generateMap(123);
    assert.deepEqual([...a.map.terrain], [...b.map.terrain]);
    assert.deepEqual(a.starts, b.starts);
  });

  it("produces different terrain for different seeds", () => {
    assert.notDeepEqual([...generateMap(1).map.terrain], [...generateMap(2).map.terrain]);
  });

  for (let seed = 1; seed <= 40; seed++) {
    it(`seed ${seed}: point-symmetric, connected, ore on open ground`, () => {
      const { map, starts, oreFields } = generateMap(seed);
      const n = map.width;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
          assert.equal(map.terrainAt(x, y), map.terrainAt(n - 1 - x, n - 1 - y), `asymmetry at ${x},${y}`);

      const [a, b] = starts;
      assert.ok(a && b);
      assert.ok(connected(map, { x: a.x + 1, y: a.y + 3 }, { x: b.x + 1, y: b.y - 1 }));
      for (const fields of oreFields) {
        assert.equal(fields.length, 8);
        for (const f of fields) assert.equal(map.terrainAt(f.x, f.y), TERRAIN_GROUND);
      }
    });
  }
});
