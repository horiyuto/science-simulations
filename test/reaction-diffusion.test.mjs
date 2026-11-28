import test from "node:test";
import assert from "node:assert/strict";
import { createGrid, step, defaults, limits } from "../site/js/models/reaction-diffusion.js";

test("拡散なしの一様格子：手計算した反応だけの1ステップ", () => {
  const grid = createGrid(8, 0);
  grid.u.fill(0.5);
  grid.v.fill(0.25);
  const next = step(grid, { du: 0, dv: 0, feed: 0.04, kill: 0.06, dt: 0.5 });
  // uv² = 0.03125, F(1−u) = 0.02, (F+k)v = 0.025
  for (const u of next.u) assert.ok(Math.abs(u - 0.494375) < 1e-14);
  for (const v of next.v) assert.ok(Math.abs(v - 0.253125) < 1e-14);
  assert.ok(grid.u.every(u => u === 0.5) && grid.v.every(v => v === 0.25));
  assert.equal(grid.iteration, 0);
  assert.equal(next.iteration, 1);
});

test("左上のパルスは周期境界を越えて上下左右のみに拡散する", () => {
  const grid = createGrid(8, 1);
  grid.u.fill(0);
  grid.u[0] = 1;
  grid.v.fill(0);
  const next = step(grid, { du: 0.125, dv: 0, feed: 0, kill: 0, dt: 1 });
  const expected = new Float64Array(64);
  expected[0] = 0.5;
  for (const i of [1, 7, 8, 56]) expected[i] = 0.125;
  assert.deepEqual(next.u, expected);
});

test("seedは初期ゆらぎを変え、同じseedは軌跡を再現する", () => {
  let a = createGrid(64, 42), b = createGrid(64, 42);
  assert.notDeepEqual(a.v, createGrid(64, 43).v);
  for (let i = 0; i < 10; i++) {
    assert.deepEqual(a, b);
    a = step(a, defaults);
    b = step(b, defaults);
  }
});

test("格子・seed・反復上限・刻み・非有限値を拒否する", () => {
  for (const [size, seed] of [[Infinity, 0], [limits.side + 1, 0], [8, -1], [8, 1.5], [8, 2 ** 32]]) {
    assert.throws(() => createGrid(size, seed), RangeError);
  }
  const grid = createGrid(8, 0);
  for (const params of [{ dt: 0 }, { dt: 2 }, { dt: 1, dv: 0.3 }, { feed: NaN }, { kill: -1 }]) {
    assert.throws(() => step(grid, { ...defaults, ...params }), RangeError);
  }
  assert.throws(() => step({ ...grid, iteration: limits.iterations }, defaults), RangeError);
  grid.v[0] = NaN;
  assert.throws(() => step(grid, defaults), RangeError);
  grid.v[0] = Number.MAX_VALUE;
  assert.throws(() => step(grid, defaults), RangeError);
});
