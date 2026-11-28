import test from "node:test";
import assert from "node:assert/strict";
import { wavefunction, density, extentOf, sampleGrid } from "../site/js/models/hydrogen.js";
import { cutoffs } from "../site/js/lessons/hydrogen.js";

const orbitals = ["1s", "2s", "2p_z"];
const close = (actual, expected, tolerance = 1e-14) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected} (±${tolerance})`);

test("原点の密度と球対称な s 軌道の軸交換", () => {
  close(density("1s", 0, 0, 0), 1 / Math.PI);
  close(density("2s", 0, 0, 0), 1 / (8 * Math.PI));
  assert.equal(density("2p_z", 0, 0, 0), 0);
  for (const [orbital, expected] of [
    ["1s", Math.exp(-10) / Math.PI],
    ["2s", 9 * Math.exp(-5) / (32 * Math.PI)],
  ]) {
    close(density(orbital, 3, 0, -4), expected);
    close(density(orbital, 0, -4, 3), expected);
  }
});

test("2s の球面節と 2p_z の節面では ψ が消え、両側で符号が逆になる", () => {
  assert.equal(density("2s", 0, -2, 0), 0);
  assert.ok(wavefunction("2s", 1, 0, 0) > 0);
  assert.ok(wavefunction("2s", 3, 0, 0) < 0);
  assert.equal(density("2p_z", 2, -3, 0), 0);
  const atPole = 1 / (Math.E * Math.sqrt(8 * Math.PI));
  close(wavefunction("2p_z", 0, 0, 2), atPole);
  close(wavefunction("2p_z", 0, 0, -2), -atPole);
  close(density("2p_z", 0, 0, -2), atPole ** 2);
});

test("球座標の中点則：3軌道の全確率は 1（絶対誤差 0.0001 以内）", () => {
  // φ に依存しないので方位角積分は 2π。μ = cosθ を使い dV = r² dr dμ dφ。
  const dr = 0.05, dmu = 2 / 128;
  for (const orbital of orbitals) {
    let total = 0;
    for (let i = 0; i < 800; i++) {
      const r = (i + 0.5) * dr;
      for (let j = 0; j < 128; j++) {
        const mu = -1 + (j + 0.5) * dmu;
        total += density(orbital, r * Math.sqrt(1 - mu * mu), 0, r * mu) * r * r;
      }
    }
    close(total * dr * dmu * 2 * Math.PI, 1, 1e-4);
  }
});

test("格子の上限・端点・共通座標の密度と不正入力", () => {
  for (const n of [13, 25]) {
    const points = sampleGrid("2s", n);
    assert.equal(points.length, n ** 3);
    assert.deepEqual(points[0].x, -12);
    assert.equal(points.at(-1).z, 12);
    close(points.find(p => p.x === 0 && p.y === 0 && p.z === 0).rho, 1 / (8 * Math.PI));
  }
  for (const value of [NaN, Infinity, -Infinity, "1"]) {
    for (let axis = 0; axis < 3; axis++) {
      const xyz = [0, 0, 0];
      xyz[axis] = value;
      assert.throws(() => density("1s", ...xyz), RangeError);
    }
  }
  for (const n of [0, 1, 12, 27, 13.5, Infinity, NaN]) assert.throws(() => sampleGrid("1s", n), RangeError);
  assert.throws(() => density("3s", 0, 0, 0), RangeError);
  assert.throws(() => extentOf("3s"), RangeError);
  assert.throws(() => sampleGrid("3s", 13), RangeError);
});

test("表示する箱は全確率の99%以上を含み、どのしきい値でも表示点が箱の面に届かない", () => {
  assert.equal(extentOf("1s"), 6);
  for (const orbital of orbitals) {
    const extent = extentOf(orbital), n = 100, h = 2 * extent / n;
    let inside = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      inside += density(orbital, -extent + (i + 0.5) * h, -extent + (j + 0.5) * h, -extent + (k + 0.5) * h);
    }
    assert.ok(inside * h ** 3 > 0.99, `${orbital}: ${inside * h ** 3}`);
    for (const resolution of [13, 25]) {
      const points = sampleGrid(orbital, resolution);
      const peak = Math.max(...points.map((p) => p.rho));
      const onFace = points.filter((p) => [p.x, p.y, p.z].some((v) => Math.abs(v) === extent));
      for (const [ratio] of cutoffs) {
        assert.equal(onFace.filter((p) => p.rho >= peak * Number(ratio)).length, 0, `${orbital} ${resolution} ${ratio}`);
      }
    }
  }
});
