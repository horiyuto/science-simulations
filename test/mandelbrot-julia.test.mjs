import test from "node:test";
import assert from "node:assert/strict";
import {
  computeEscapeRows,
  escapeIterations,
  MAX_DIMENSION,
  MAX_ITERATIONS,
  MAX_PIXELS,
} from "../site/js/models/mandelbrot-julia.js";
import { readFiniteNumber } from "../site/js/lessons/mandelbrot-julia/view.js";

const escape = (kind, real, imag, cReal = 0, cImag = 0, maxIterations = 20) =>
  escapeIterations({ kind, real, imag, cReal, cImag, maxIterations });

test("独立した既知値でマンデルブロ集合とジュリア集合の脱出回数を確かめる", () => {
  assert.deepEqual(escape("mandelbrot", 0, 0), { escaped: false, iterations: 20 });
  assert.deepEqual(escape("mandelbrot", 1, 0), { escaped: true, iterations: 3 });
  assert.deepEqual(escape("mandelbrot", 3, 0), { escaped: true, iterations: 1 });
  assert.deepEqual(escape("julia", 0, 0), { escaped: false, iterations: 20 });
  assert.deepEqual(escape("julia", 2, 0), { escaped: true, iterations: 1 });
});

test("最大反復数まで脱出しない点と各反復後の脱出を区別する", () => {
  assert.deepEqual(escape("mandelbrot", 0, 0, 0, 0, 1), { escaped: false, iterations: 1 });
  assert.deepEqual(escape("mandelbrot", 1, 0, 0, 0, 2), { escaped: false, iterations: 2 });
  assert.deepEqual(escape("mandelbrot", 1, 0, 0, 0, 3), { escaped: true, iterations: 3 });
});

test("非有限値・未知の集合・範囲外の反復数を拒否する", () => {
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.throws(() => escape("mandelbrot", value, 0), TypeError);
    assert.throws(() => escape("julia", 0, 0, value, 0), TypeError);
  }
  assert.throws(() => escape("unknown", 0, 0), TypeError);
  for (const maxIterations of [0, -1, 1.5, MAX_ITERATIONS + 1]) {
    assert.throws(() => escape("mandelbrot", 0, 0, 0, 0, maxIterations), RangeError);
  }
});

test("ピクセル行の計算は座標に応じた反復値を返し、上限を超える寸法を拒否する", () => {
  const rows = computeEscapeRows({
    kind: "mandelbrot",
    width: 3,
    height: 3,
    centerReal: 0,
    centerImag: 0,
    span: 4,
    cReal: 0,
    cImag: 0,
    maxIterations: 3,
  });
  assert.equal(rows.length, 9);
  assert.equal(rows[4], 4);
  assert.equal(rows[5], 2);
  assert.deepEqual(
    [...computeEscapeRows({
      kind: "julia", width: 1, height: 1, centerReal: 2, centerImag: 0, span: 2,
      cReal: 0, cImag: 0, maxIterations: 10,
    })],
    [1],
  );
  const base = {
    kind: "mandelbrot", width: 2, height: 2, centerReal: 0, centerImag: 0,
    span: 2, cReal: 0, cImag: 0, maxIterations: 10,
  };
  assert.throws(() => computeEscapeRows({ ...base, width: 0 }), RangeError);
  assert.throws(() => computeEscapeRows({ ...base, height: 1.5 }), RangeError);
  assert.throws(() => computeEscapeRows({ ...base, width: MAX_DIMENSION + 1 }), RangeError);
  assert.throws(() => computeEscapeRows({ ...base, width: MAX_DIMENSION, height: MAX_PIXELS / MAX_DIMENSION + 1 }), RangeError);
  assert.throws(() => computeEscapeRows({ ...base, centerReal: Infinity }), TypeError);
  assert.throws(() => computeEscapeRows({ ...base, centerImag: NaN }), TypeError);
  assert.throws(() => computeEscapeRows({ ...base, span: 0 }), RangeError);
  assert.throws(() => computeEscapeRows({ ...base, startRow: 2, endRow: 1 }), RangeError);
});

test("c の入力欄は空欄・解釈不能・非有限値を0などへ置き換えずに拒否する", () => {
  const input = (value, badInput = false) => ({ value, validity: { badInput } });
  assert.equal(readFiniteNumber(input("-0.8")), -0.8);
  assert.equal(readFiniteNumber(input(" 0.156 ")), 0.156);
  assert.equal(readFiniteNumber(input("0")), 0);
  assert.equal(readFiniteNumber(input("1e-3")), 0.001);
  for (const value of ["", "   ", "1e999", "-1e999", "Infinity", "NaN", "abc"]) {
    assert.equal(readFiniteNumber(input(value)), null, JSON.stringify(value));
  }
  assert.equal(readFiniteNumber(input("", true)), null);
  assert.equal(readFiniteNumber(input("1", true)), null);
});
