import test from "node:test";
import assert from "node:assert/strict";
import { advance, conserved, initialBodies, limits } from "../site/js/models/n-body.js";

test("等質量の円軌道：周期4π、原点まわりの保存量を1周にわたり確認する", () => {
  const dt = 4 * Math.PI / 640;
  let bodies = initialBodies("circular");
  const initial = conserved(bodies);
  assert.deepEqual(initial, { energy: -0.25, momentum: [0, 0, 0], angular: [0, 0, 1] });
  for (let step = 1; step <= 640; step++) {
    bodies = advance(bodies, dt);
    const { r } = bodies[1], phi = dt * step / 2;
    assert.ok(Math.hypot(r[0] - Math.cos(phi), r[1] - Math.sin(phi), r[2]) < 0.0003);
    const { energy, momentum, angular } = conserved(bodies);
    assert.ok(Math.abs(energy - initial.energy) < 1e-9);
    assert.ok(Math.hypot(...momentum) < 1e-13);
    assert.ok(Math.hypot(angular[0], angular[1], angular[2] - 1) < 1e-13);
  }
});

test("刻みを半分にすると同じ時刻の位置誤差はおよそ1/4になる", () => {
  function error(dt) {
    let b = initialBodies("circular");
    for (let i = 0; i < 4 / dt; i++) b = advance(b, dt);
    return Math.hypot(b[1].r[0] - Math.cos(2), b[1].r[1] - Math.sin(2));
  }
  const ratio = error(0.04) / error(0.02);
  assert.ok(ratio > 3.9 && ratio < 4.1);
});

test("空間三体：同じ入力から同じ次状態を返し、元の状態を変更しない", () => {
  const b = initialBodies("triple"), copy = structuredClone(b);
  assert.deepEqual(advance(b, 0.02), advance(copy, 0.02));
  assert.deepEqual(b, copy);
  const q = conserved(b);
  let state = b;
  for (let i = 0; i < 1000; i++) state = advance(state, 0.005);
  const end = conserved(state);
  for (const key of ["angular", "momentum"]) {
    assert.ok(end[key].every((x, k) => Math.abs(x - q[key][k]) < 1e-12));
  }
  assert.ok(Math.abs(end.energy - q.energy) < 1e-5);
});

test("個数・刻み・質量・非有限値・特異点を拒否する", () => {
  const b = initialBodies("circular");
  for (const dt of [0, NaN, Infinity, limits.minDt / 2, limits.maxDt * 2]) assert.throws(() => advance(b, dt));
  for (const invalid of [[], [...b, ...b], [b[0], b[0]], [b[0], { ...b[1], m: -1 }],
    [b[0], { ...b[1], r: [NaN, 0, 0] }], [b[0], { ...b[1], v: [0, Infinity, 0] }]]) {
    assert.throws(() => conserved(invalid));
    assert.throws(() => advance(invalid, 0.02));
  }
  b[0].v[0] = 100;
  b[1].v[0] = -100;
  assert.throws(() => advance(b, 0.02), /距離/);
  b[1].v[0] = Number.MAX_VALUE;
  assert.throws(() => conserved(b), /非有限/);
});
