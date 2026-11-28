import test from "node:test";
import assert from "node:assert/strict";
import { accelerations, energy, gravity, initialStates, integrate, maxSteps, positions } from "../site/js/models/double-pendulum.js";

const p = { m1: 1.5, m2: 1, l1: 1, l2: 0.75 };
const close = (x, y, tol) => assert.ok(Math.abs(x - y) <= tol, `${x} ≠ ${y} (±${tol})`);

test("鉛直下向きの静止平衡では、位置・エネルギーが変わらない", () => {
  const q = Object.freeze([0, 0, 0, 0]);
  assert.deepEqual(integrate(q, p, 0.02, 100), q);
  assert.deepEqual(positions(q, p), [[0, 1], [0, 1.75]]);
  close(energy(q, p), -(2.5 + 0.75) * gravity, 1e-12);
});

test("両棒が水平で静止なら、第1質点は自由落下を始め第2棒の角加速度はゼロ", () => {
  const [a, b] = accelerations([Math.PI / 2, Math.PI / 2, 0, 0], p);
  close(a, -gravity / p.l1, 1e-12);
  close(b, 0, 1e-12);
});

test("固定時刻1秒で、刻みを半分にするとエネルギー誤差と先端位置誤差が減少する", () => {
  const [q] = initialStates(100, 60, 0.1);
  const run = dt => integrate(q, p, dt, Math.round(1 / dt));
  const reference = positions(run(0.0025), p)[1];
  const errors = dt => {
    const end = run(dt), [x, y] = positions(end, p)[1];
    return [Math.abs(energy(end, p) - energy(q, p)), Math.hypot(x - reference[0], y - reference[1])];
  };
  const coarse = errors(0.02), fine = errors(0.01);
  for (let i = 0; i < 2; i++) {
    assert.ok(fine[i] < coarse[i] / 4, `${coarse[i]} → ${fine[i]}`);
    close(fine[i], 0, i === 0 ? 1e-4 : 1e-5);
  }
});

test("比較系は初期の第2角だけが異なり、不正入力や過大な計算を拒否する", () => {
  const [a, b] = initialStates(30, 45, 0.1);
  close(b[1] - a[1], Math.PI / 1800, 1e-14);
  assert.deepEqual([a[0], ...a.slice(2)], [b[0], ...b.slice(2)]);
  for (const args of [[181, 0, 0], [0, NaN, 0], [0, 0, -1]]) assert.throws(() => initialStates(...args), RangeError);
  for (const bad of [{ m1: 0 }, { l2: 0 }, { m2: Infinity }, { l1: 3 }]) {
    assert.throws(() => accelerations(a, { ...p, ...bad }), RangeError);
  }
  for (const [dt, steps] of [[0, 1], [0.03, 1], [NaN, 1], [0.01, 0.5], [0.01, maxSteps + 1]]) {
    assert.throws(() => integrate(a, p, dt, steps), RangeError);
  }
  for (const value of [Infinity, NaN, 4097]) assert.throws(() => integrate([0, 0, value, 0], p, 0.01), RangeError);
});

test("既定の初期条件ではAとBが分かれ、θ₂ = 90° では規則的な運動にとどまる", async () => {
  const { defaults } = await import("../site/js/lessons/double-pendulum.js");
  const params = { m1: defaults.m1, m2: defaults.m2, l1: defaults.l1, l2: defaults.l2 };
  const maxTipGap = (theta2, seconds) => {
    let [a, b] = initialStates(defaults.a, theta2, defaults.offset);
    let gap = 0;
    for (let n = 0; n < Math.round(seconds / defaults.dt); n++) {
      a = integrate(a, params, defaults.dt);
      b = integrate(b, params, defaults.dt);
      const [[xa, ya], [xb, yb]] = [positions(a, params)[1], positions(b, params)[1]];
      gap = Math.max(gap, Math.hypot(xa - xb, ya - yb));
    }
    return gap;
  };
  assert.ok(maxTipGap(defaults.b, 10) > 0.5);
  assert.ok(maxTipGap(90, 30) < 0.05);
});
