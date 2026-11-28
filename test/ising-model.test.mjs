import test from "node:test";
import assert from "node:assert/strict";
import { createIsing } from "../site/js/lessons/ising-model.js";

const config = { size: 2, seed: 0, initial: "up" };

test("2×2 の周期格子には8結合あり、整列状態は T=0 で変わらない", () => {
  const model = createIsing(config);
  const initial = model.observe();
  assert.equal(initial.energy, -8);
  assert.equal(Math.abs(initial.magnetization), 4);
  model.step(0);
  assert.deepEqual(model.observe(), initial);
});

test("T=0 の各反転はエネルギーを増やさず、磁化を ±2 変える", () => {
  const model = createIsing({ size: 8, seed: 7, initial: "random" });
  let prev = model.observe();
  let downhill = 0;
  let flat = 0;
  for (let n = 0; n < 512; n++) {
    model.step(0, 1);
    const next = model.observe();
    assert.ok(next.energy <= prev.energy);
    if (next.magnetization !== prev.magnetization) {
      assert.equal(Math.abs(next.magnetization - prev.magnetization), 2);
      if (next.energy < prev.energy) downhill++;
      else flat++;
    }
    prev = next;
  }
  assert.ok(downhill > 0 && flat > 0);
});

test("同じseedと温度・試行列は初期配置から観測列まで再現する", () => {
  function run(seed) {
    const model = createIsing({ size: 10, seed, initial: "random" });
    const trace = [model.observe()];
    for (const t of [0, 1, 2.25, 6, 3]) {
      model.step(t);
      trace.push(model.observe());
    }
    return trace;
  }
  assert.deepEqual(run(0), run(0));
  assert.notDeepEqual(run(123)[0], run(0)[0]);
});

test("正温度では上り坂も受理するが、常に受理するわけではない", () => {
  let flips = 0;
  for (let seed = 0; seed < 1000; seed++) {
    const model = createIsing({ ...config, seed });
    model.step(4, 1); // ΔE=8: exp(-8/4) ≈ 0.135
    const { energy, magnetization } = model.observe();
    if (magnetization === 2) {
      assert.equal(energy, 0);
      flips++;
    } else assert.equal(energy, -8);
  }
  assert.ok(flips > 100 && flips < 170);
});

test("範囲外・非有限値は拒否し、無効な試行で状態を変更しない", () => {
  for (const overrides of [{ size: 1 }, { size: 17 }, { size: 2.5 }, { seed: NaN },
    { seed: -1 }, { seed: 2 ** 32 }, { initial: "" }]) {
    assert.throws(() => createIsing({ ...config, ...overrides }), RangeError);
  }
  const model = createIsing(config);
  const before = model.observe();
  for (const t of [NaN, Infinity, -1, 6.01, ""]) assert.throws(() => model.step(t), RangeError);
  for (const n of [0, 1.5, 5, Infinity]) assert.throws(() => model.step(2, n), RangeError);
  assert.deepEqual(model.observe(), before);
});
