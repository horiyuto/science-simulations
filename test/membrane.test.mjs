import test from "node:test";
import assert from "node:assert/strict";
import { advancePhase, frequency, interiorNodes, modeValue } from "../site/js/lessons/membrane-model.js";

test("基本モードの中央は腹で、固定した四辺は全モードで変位ゼロ", () => {
  assert.equal(modeValue(1, 1, 0.5, 0.5), 1);
  for (let m = 1; m <= 4; m++) for (let n = 1; n <= 4; n++) {
    for (const [x, y] of [[0, 0.4], [1, 0.4], [0.4, 0], [0.4, 1]]) assert.equal(modeValue(m, n, x, y), 0);
  }
});

test("正方形は (1,2) と (2,1) が縮退し、(3,4) は 2.5 Hz", () => {
  assert.equal(frequency(1, 2), frequency(2, 1));
  assert.equal(frequency(3, 4), 2.5);
  assert.equal(advancePhase(0.9375, 0.05, 3, 4), 0.0625);
});

test("(3,2) の内部節線と、その両側の腹の符号", () => {
  assert.deepEqual(interiorNodes(1), []);
  assert.deepEqual(interiorNodes(3), [1 / 3, 2 / 3]);
  assert.deepEqual(interiorNodes(2), [0.5]);
  for (const x of [1 / 3, 2 / 3]) assert.equal(modeValue(3, 2, x, 0.25), 0);
  assert.equal(modeValue(3, 2, 0.5, 0.5), 0);
  assert.equal(modeValue(3, 2, 1 / 6, 0.25), 1);
  assert.equal(modeValue(3, 2, 0.5, 0.25), -1);
});

test("範囲外・非有限の入力を拒否する", () => {
  for (const invalid of [0, -1, 1.5, 5, Infinity, NaN, "2"]) {
    assert.throws(() => frequency(invalid, 1), RangeError);
    assert.throws(() => modeValue(1, invalid, 0, 0), RangeError);
    assert.throws(() => interiorNodes(invalid), RangeError);
  }
  for (const x of [-0.1, 1.1, NaN, Infinity]) assert.throws(() => modeValue(1, 2, 0, x), RangeError);
  for (const dt of [-1, 0.051, NaN, Infinity]) assert.throws(() => advancePhase(0, dt, 1, 1), RangeError);
  for (const phase of [-1, 1, NaN, Infinity]) assert.throws(() => advancePhase(phase, 0, 1, 1), RangeError);
});
