import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, createRun, derivative } from "../site/js/models/lorenz.js";

test("標準パラメータでの導関数", () => {
  assert.deepEqual(derivative([0, 0, 0], DEFAULTS), [0, 0, 0]);
  assert.deepEqual(derivative([1, 0, 0], DEFAULTS), [-10, 28, 0]);
  assert.deepEqual(derivative([2, 3, 6], DEFAULTS), [10, 41, -10]);
});

test("z 軸上の厳密解 z(t)=3 exp(−βt)：同じ終了時刻で刻みを半減すると誤差が減る", () => {
  function error(dt) {
    const run = createRun({ ...DEFAULTS, x: 0, y: 0, z: 3, dt, steps: 1 / dt });
    while (!run.done) run.step();
    assert.equal(run.time, 1);
    const [x, y, z] = run.a;
    assert.deepEqual([x, y], [0, 0]);
    return Math.abs(z - 3 * Math.exp(-DEFAULTS.beta));
  }
  const coarse = error(0.02);
  const fine = error(0.01);
  assert.ok(coarse > 0 && fine < coarse / 10 && fine < 3e-9, `${coarse}, ${fine}`);
});

test("初期値を少しずらした二本の軌道を指定回数だけ進める", () => {
  const run = createRun({ ...DEFAULTS, steps: 1 });
  assert.deepEqual(run.a, [1, 1, 1]);
  assert.deepEqual(run.b, [1.001, 1, 1]);
  run.step();
  assert.notDeepEqual(run.a, run.b);
  assert.equal(run.done, true);
  assert.throws(() => run.step(), RangeError);
  assert.equal(run.time, DEFAULTS.dt);
});

test("非有限値・範囲外・過大な計算・分数のステップ数は拒否する", () => {
  for (const [key, value] of [
    ["x", NaN], ["y", Infinity], ["z", -21], ["sigma", 0], ["rho", 61],
    ["beta", "2"], ["dt", 0], ["dt", -0.01], ["dt", 1], ["steps", 0],
    ["steps", 4001], ["steps", 1.5], ["steps", Infinity],
  ]) {
    assert.throws(() => createRun({ ...DEFAULTS, [key]: value }), RangeError, key);
  }
  assert.throws(() => derivative([Infinity, 0, 1], DEFAULTS), RangeError);
  assert.throws(() => derivative([1e300, 1e300, 1], DEFAULTS), RangeError);
});
