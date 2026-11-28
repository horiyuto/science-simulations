import test from "node:test";
import assert from "node:assert/strict";
import { bodyAxes, createRotation, DT } from "../site/js/lessons/rigid-body-model.js";

const I = [5, 10, 13];
const near = (a, b, tol) => assert.ok(Math.abs(a-b) <= tol, `${a} ≠ ${b} (±${tol})`);

test("主軸に厳密に沿うと、角速度は一定で姿勢は角度 ωt の回転になる", () => {
  for (let axis = 0; axis < 3; axis++) {
    const omega = [0, 0, 0];
    omega[axis] = Math.PI;
    const model = createRotation(I, omega);
    model.advance(120);
    const result = model.snapshot();
    assert.deepEqual(result.omega, omega);
    // 半秒で正方向に90度：次の基底ベクトルは、その次の基底に移る。
    const rotated = bodyAxes(result.q)[(axis+1)%3];
    rotated.forEach((v, i) => near(v, i === (axis+2)%3 ? 1 : 0, 1e-9));
  }
});

test("固定刻み RK4（1/240 s）：20秒間の各刻みで T と |L| の相対誤差 < 1e-8", () => {
  const model = createRotation(I, [1, 4, -2], 1/240);
  const energy = (5 + 160 + 52) / 2, momentum = Math.hypot(5, 40, -26);
  for (let i = 0; i < 4800; i++) {
    model.advance();
    const s = model.snapshot();
    near(s.energy/energy, 1, 1e-8);
    near(s.momentumNorm/momentum, 1, 1e-8);
    near(Math.hypot(...s.q), 1, 1e-14);
    const axes = bodyAxes(s.q);
    [5, 40, -26].forEach((L, k) =>
      near(axes.reduce((sum, e, n) => sum + e[k]*I[n]*s.omega[n], 0), L, 1e-6));
  }
});

test("同じ微小摂動で、中間主軸だけが初期の空間方向と逆向きになる", () => {
  for (let axis = 0; axis < 3; axis++) {
    const omega = [0, 0, 0];
    omega[axis] = 4;
    omega[(axis+1)%3] = 0.08;
    const model = createRotation(I, omega);
    let minCos = 1, minSpin = 4;
    for (let i = 0; i < 10/DT; i++) {
      model.advance();
      const s = model.snapshot();
      minCos = Math.min(minCos, bodyAxes(s.q)[axis][axis]);
      minSpin = Math.min(minSpin, s.omega[axis]);
    }
    assert.ok(axis === 1 ? minCos < -0.95 && minSpin < -3.8 : minCos > 0.95 && minSpin > 3.8);
  }
});

test("不正な慣性・角速度・刻み幅・計算量は明示的に拒否する", () => {
  for (const value of [0, -1, NaN, Infinity, 101, 1e-300, "5"]) {
    assert.throws(() => createRotation([value, 10, 13], [0, 0, 0]), /主慣性/);
  }
  for (const v of [[1, 2], [1, , 3], [NaN, 0, 0], [Infinity, 0, 0], [11, 0, 0]]) {
    assert.throws(() => createRotation(I, v), /初期角速度/);
  }
  for (const dt of [0, -DT, 1, Infinity, NaN]) assert.throws(() => createRotation(I, [1, 2, 3], dt), /刻み幅/);
  const model = createRotation(I, [0, 0, 0]);
  for (const n of [0, -1, 241, 1.5, Infinity, NaN]) assert.throws(() => model.advance(n), /ステップ/);
  assert.equal(model.snapshot().time, 0);
});
