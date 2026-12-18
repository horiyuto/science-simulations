import test from "node:test";
import assert from "node:assert/strict";
import {
  EXAMPLE_IDS,
  MAX_DISKS,
  MAX_TERMS,
  analyseChain,
  checkNextCenter,
  coefficients,
  computePlaneRows,
  createChain,
  extendChain,
  partialSum,
  planeMapping,
  principalValue,
  retractChain,
  seriesSum,
  stepAroundSingularity,
  stepTarget,
  surfaceMesh,
  valuesAt,
} from "../site/js/models/analytic-continuation.js";
import { BACKGROUND, HATCH, colourPlane, domainColour, phaseSector } from "../site/js/lessons/analytic-continuation/colour.js";
import { describeChange, formatComplex, readFiniteNumber } from "../site/js/lessons/analytic-continuation/format.js";
import { SURFACE_QUAD_BUDGET, meshOptionsFor } from "../site/js/lessons/analytic-continuation/surface.js";

const TWO_PI = 2 * Math.PI;

function near(actual, expected, tolerance, message = "") {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message} ${actual} と ${expected} の差が ${tolerance} を超える`);
}

function nearComplex(actual, expected, tolerance = 1e-12, message = "") {
  near(actual.re, expected.re, tolerance, `${message} 実部`);
  near(actual.im, expected.im, tolerance, `${message} 虚部`);
}

function loop(id, direction, steps, chain = createChain(id)) {
  let result = chain;
  for (let i = 0; i < steps; i += 1) result = stepAroundSingularity(result, direction);
  return result;
}

const valueAt = (rows, width, x, y) => ({ re: rows.values[2 * (y * width + x)], im: rows.values[2 * (y * width + x) + 1] });

test("出発点とつないだ円の係数が、既知のテイラー展開と一致する", () => {
  const known = {
    geometric: [1, 1, 1, 1, 1],
    rational: [1, 0, -1, 0, 1, 0, -1],
    log: [0, 1, -1 / 2, 1 / 3, -1 / 4, 1 / 5],
    sqrt: [1, 1 / 2, -1 / 8, 1 / 16, -5 / 128, 7 / 256],
  };
  for (const [id, values] of Object.entries(known)) {
    const actual = coefficients(createChain(id), 0, values.length);
    values.forEach((value, k) => nearComplex(actual[k], { re: value, im: 0 }, 1e-15, `${id} c${k}`));
  }
  // 1/(1 − z) を b = −1/2 で展開すると cₖ = 1/(3/2)ᵏ⁺¹
  const shifted = coefficients(extendChain(createChain("geometric"), { re: -0.5, im: 0 }), 1, 3);
  [2 / 3, 4 / 9, 8 / 27].forEach((value, k) => nearComplex(shifted[k], { re: value, im: 0 }, 1e-15));
  // log z を b = i で展開すると iπ/2 − i(z − i) + (z − i)²/2 + i(z − i)³/3 − …
  const atI = loop("log", 1, 2);
  nearComplex(atI.germs.at(-1).center, { re: 0, im: 1 }, 1e-15);
  const terms = coefficients(atI, 2, 4);
  [{ re: 0, im: Math.PI / 2 }, { re: 0, im: -1 }, { re: 0.5, im: 0 }, { re: 0, im: 1 / 3 }]
    .forEach((value, k) => nearComplex(terms[k], value, 1e-12, `c${k}`));
});

test("収束半径は中心から最も近い特異点までの距離で、実軸に沿って延ばすと 1/(1 + x²) の値に届く", () => {
  assert.equal(createChain("geometric").germs[0].radius, 1);
  assert.equal(createChain("rational").germs[0].radius, 1);
  let chain = createChain("rational");
  for (const x of [0.8, 1.6, 2.4, 3]) {
    chain = extendChain(chain, { re: x, im: 0 });
    near(chain.germs.at(-1).radius, Math.hypot(1, x), 1e-12, `x = ${x}`);
  }
  nearComplex(chain.germs.at(-1).value, { re: 0.1, im: 0 }, 1e-12);
  // 中心 2.4 の級数の部分和でも x = 3 の値 1/10 になる（係数の式の検算）
  nearComplex(partialSum(chain, 3, { re: 3, im: 0 }, MAX_TERMS), { re: 0.1, im: 0 }, 1e-12);
});

test("部分和は円の内側で関数の値に近づき、外側では項を増やすほど大きくなる", () => {
  // 1 + z + … + z⁹ = (1 − z¹⁰)/(1 − z)
  nearComplex(partialSum(createChain("geometric"), 0, { re: 0.5, im: 0 }, 10), { re: 2 * (1 - 2 ** -10), im: 0 }, 1e-15);
  nearComplex(partialSum(createChain("log"), 0, { re: 1.5, im: 0 }, MAX_TERMS), { re: Math.log(1.5), im: 0 }, 1e-12);
  nearComplex(partialSum(createChain("sqrt"), 0, { re: 1.5, im: 0 }, MAX_TERMS), { re: Math.sqrt(1.5), im: 0 }, 1e-12);
  const rational = createChain("rational");
  nearComplex(partialSum(rational, 0, { re: 0.5, im: 0 }, MAX_TERMS), { re: 0.8, im: 0 }, 1e-12);
  // 実数 x = 1.5 でも、z = ±i の極のせいで原点中心の級数は発散する
  const sizes = [20, 40, 60].map((n) => Math.abs(partialSum(rational, 0, { re: 1.5, im: 0 }, n).re));
  assert.ok(sizes[0] > 1e3 && sizes[1] > 100 * sizes[0] && sizes[2] > 100 * sizes[1], sizes.join(", "));
});

test("図の色に使う級数の和（和の公式）は、つないだ円の中でも 80 項の部分和と一致する", () => {
  for (const id of EXAMPLE_IDS) {
    const chain = loop(id, 1, 5);
    chain.germs.forEach((germ, index) => {
      for (const [fraction, angle] of [[0, 0], [0.3, 1], [0.6, 2.5], [0.7, -2]]) {
        const z = {
          re: germ.center.re + fraction * germ.radius * Math.cos(angle),
          im: germ.center.im + fraction * germ.radius * Math.sin(angle),
        };
        nearComplex(partialSum(chain, index, z, MAX_TERMS), seriesSum(chain, index, z), 1e-9, `${id} 円${index + 1}`);
      }
    });
  }
});

test("log z：原点のまわりを一周すると出発点の値が 2πi 変わり、逆向きに一周すると元に戻る", () => {
  const once = loop("log", 1, 8);
  const analysis = analyseChain(once);
  nearComplex(analysis.start.continuedValue, { re: 0, im: TWO_PI });
  near(analysis.winding[0].angle, TWO_PI, 1e-12);
  assert.ok(analysis.mismatches.some(({ first, second }) => first === 0 && second === 8));
  for (const mismatch of analysis.mismatches) nearComplex(mismatch.difference, { re: 0, im: TWO_PI }, 1e-9);

  const groups = valuesAt(once, { re: Math.SQRT1_2, im: Math.SQRT1_2 });
  assert.deepEqual(groups.map((group) => group.indices), [[0, 1, 2], [8]]);
  nearComplex(groups[0].value, { re: 0, im: Math.PI / 4 });
  nearComplex(groups[1].value, { re: 0, im: Math.PI / 4 + TWO_PI });

  nearComplex(analyseChain(loop("log", -1, 8)).start.continuedValue, { re: 0, im: -TWO_PI });
  const back = analyseChain(loop("log", -1, 8, once));
  nearComplex(back.start.continuedValue, { re: 0, im: 0 });
  near(back.winding[0].angle, 0, 1e-12);
});

test("−1 での値は通った道で変わり、公式による主値は上半平面を通った値と一致する", () => {
  nearComplex(loop("log", 1, 4).germs.at(-1).value, { re: 0, im: Math.PI });
  nearComplex(loop("log", -1, 4).germs.at(-1).value, { re: 0, im: -Math.PI });
  nearComplex(principalValue("log", { re: -1, im: 0 }), { re: 0, im: Math.PI }, 1e-15);
  nearComplex(principalValue("sqrt", { re: -4, im: 0 }), { re: 0, im: 2 }, 1e-15);
});

test("√z：一周で符号が反対になり、二周で元に戻る", () => {
  const one = analyseChain(loop("sqrt", 1, 8));
  nearComplex(one.start.continuedValue, { re: -1, im: 0 });
  const two = analyseChain(loop("sqrt", 1, 16));
  nearComplex(two.start.continuedValue, { re: 1, im: 0 });
  near(two.winding[0].angle, 2 * TWO_PI, 1e-12);
  assert.ok(two.mismatches.some(({ first, second }) => first === 0 && second === 8));
  assert.ok(!two.mismatches.some(({ first, second }) => first === 0 && second === 16));
  for (const { firstValue, secondValue } of [...one.mismatches, ...two.mismatches]) {
    nearComplex({ re: firstValue.re + secondValue.re, im: firstValue.im + secondValue.im }, { re: 0, im: 0 }, 1e-9);
  }
});

test("1/(1 − z)：極 z = 1 のまわりを一周しても値は変わらず、食い違う重なりもない", () => {
  const analysis = analyseChain(loop("geometric", 1, 8));
  near(analysis.winding[0].angle, TWO_PI, 1e-12);
  assert.deepEqual(analysis.mismatches, []);
  nearComplex(analysis.start.continuedValue, { re: 1, im: 0 });
});

test("新しい中心の条件と不正な入力を、理由つきで拒否する", () => {
  const log = createChain("log");
  assert.throws(() => extendChain(log, { re: 2.5, im: 0 }), /最新の円の外/);
  assert.throws(() => extendChain(log, { re: 1.96, im: 0 }), /縁に近すぎ/);
  assert.throws(() => extendChain(log, { re: 1, im: 0 }), /中心と同じ点/);
  const inner = extendChain(log, { re: 0.5, im: 0 });
  assert.equal(inner.germs.at(-1).radius, 0.5);
  assert.throws(() => extendChain(inner, { re: 0.03, im: 0 }), /特異点に近すぎ/);
  assert.equal(log.germs.length, 1);
  for (const bad of [{ re: Number.NaN, im: 0 }, { re: 0, im: Infinity }, null, "1"]) {
    assert.throws(() => extendChain(log, bad), TypeError);
  }
  assert.throws(() => createChain("zeta"), TypeError);
  assert.throws(() => retractChain(log), RangeError);
  assert.throws(() => stepAroundSingularity(log, 0), RangeError);
  assert.throws(() => seriesSum(log, 0, { re: -0.5, im: 0 }), RangeError);
  for (const [index, count] of [[0, 0], [0, MAX_TERMS + 1], [1, 3]]) {
    assert.throws(() => coefficients(log, index, count), RangeError);
  }
  const full = loop("log", 1, MAX_DISKS - 1);
  assert.equal(full.germs.length, MAX_DISKS);
  assert.equal(checkNextCenter(full, stepTarget(full, 1)).ok, false);
  assert.throws(() => stepAroundSingularity(full, 1), /最大24個/);
  assert.equal(retractChain(full).germs.length, MAX_DISKS - 1);
});

test("平面の計算：円の内外、部分和、主値、値が食い違う重なりを区別する", () => {
  const view = { width: 5, height: 5, centerRe: 0, centerIm: 0, span: 4 };
  const mapping = planeMapping(view);
  assert.deepEqual(mapping.toComplex(0, 0), { re: -2, im: 2 });
  assert.deepEqual(mapping.toComplex(4, 4), { re: 2, im: -2 });
  assert.deepEqual(mapping.toPixel(1, 0), [3, 2]);

  const geometric = createChain("geometric");
  const sum = computePlaneRows({ chain: geometric, mode: "sum", ...view });
  assert.equal(sum.owner[2 * 5 + 2], 0);
  nearComplex(valueAt(sum, 5, 2, 2), { re: 1, im: 0 });
  assert.equal(sum.owner[0], -1);
  assert.ok(Number.isNaN(valueAt(sum, 5, 0, 0).re));
  // z = −2 + 2i：1 + z + z² = −1 − 6i、1/(1 − z) = (3 + 2i)/13
  nearComplex(valueAt(computePlaneRows({ chain: geometric, mode: "partial", terms: 3, ...view }), 5, 0, 0), { re: -1, im: -6 });
  nearComplex(valueAt(computePlaneRows({ chain: geometric, mode: "principal", ...view }), 5, 0, 0), { re: 3 / 13, im: 2 / 13 });

  const top = computePlaneRows({ chain: geometric, mode: "sum", ...view, startRow: 0, endRow: 2 });
  const bottom = computePlaneRows({ chain: geometric, mode: "sum", ...view, startRow: 2, endRow: 5 });
  assert.deepEqual(Int16Array.from([...top.owner, ...bottom.owner]), sum.owner);
  assert.deepEqual(Float64Array.from([...top.values, ...bottom.values]), sum.values);

  // log z を一周したあとの z = 1.2：最新の円 9 の値は log 1.2 + 2πi で、円 1 と食い違う
  const near12 = { width: 3, height: 3, centerRe: 1.2, centerIm: 0, span: 0.2 };
  const rows = computePlaneRows({ chain: loop("log", 1, 8), mode: "sum", ...near12 });
  assert.equal(rows.owner[4], 8);
  assert.equal(rows.conflict[4], 1);
  nearComplex(valueAt(rows, 3, 1, 1), { re: Math.log(1.2), im: TWO_PI });

  assert.throws(() => computePlaneRows({ chain: geometric, mode: "bogus", ...view }), TypeError);
  assert.throws(() => computePlaneRows({ chain: geometric, mode: "sum", ...view, startRow: 3, endRow: 3 }), RangeError);
  assert.throws(() => computePlaneRows({ chain: geometric, mode: "partial", terms: 0, ...view }), RangeError);
  assert.throws(() => planeMapping({ ...view, span: 0 }), RangeError);
  assert.throws(() => planeMapping({ ...view, width: 1000, height: 1000 }), RangeError);
});

test("立体図：log z は一周で高さが 2π 上がり、√z は二周で元の高さに戻る", () => {
  const log = surfaceMesh(loop("log", 1, 8), { rings: 2, sectors: 8 });
  assert.equal(log.heightPart, "im");
  assert.equal(log.quads.length, 9 * 2 * 8);
  assert.equal(log.quads.filter((quad) => quad.rim).length, 9 * 8);
  log.path.forEach(([, , height], k) => near(height, (k * Math.PI) / 4, 1e-12, `円${k + 1}`));
  const sqrt = surfaceMesh(loop("sqrt", 1, 16), { rings: 2, sectors: 8 });
  assert.equal(sqrt.heightPart, "re");
  near(sqrt.path[0][2], 1, 1e-12);
  near(sqrt.path[8][2], -1, 1e-12);
  near(sqrt.path[16][2], 1, 1e-12);
  assert.throws(() => surfaceMesh(createChain("geometric")), RangeError);
  assert.throws(() => surfaceMesh(createChain("log"), { rings: 0 }), RangeError);
  assert.throws(() => surfaceMesh(createChain("log"), { radiusFraction: 1 }), RangeError);
});

test("立体図の分割は、円が最大数でも四辺形の総数を上限以内に抑える", () => {
  assert.deepEqual(meshOptionsFor(1), { rings: 7, sectors: 28, radiusFraction: 0.97 });
  for (let disks = 1; disks <= MAX_DISKS; disks += 1) {
    const options = meshOptionsFor(disks);
    assert.ok(disks * options.rings * options.sectors <= SURFACE_QUAD_BUDGET, `円 ${disks} 個`);
    assert.ok(options.rings >= 3 && options.sectors >= 10, `円 ${disks} 個`);
  }
  assert.equal(surfaceMesh(loop("log", 1, MAX_DISKS - 1), meshOptionsFor(MAX_DISKS)).quads.length <= SURFACE_QUAD_BUDGET, true);
  assert.throws(() => meshOptionsFor(0), RangeError);
});

test("色：偏角で色相、大きさで明暗が決まり、計算できない値・円の外・食い違いを区別する", () => {
  assert.deepEqual(domainColour(1, 0), [148, 37, 37]);
  assert.deepEqual(domainColour(-1, 0), [0, 111, 111]);
  assert.deepEqual(domainColour(2, 0), domainColour(1, 0));
  assert.notDeepEqual(domainColour(Math.SQRT2, 0), domainColour(1, 0));
  assert.deepEqual(domainColour(0, 0), [0, 0, 0]);
  assert.equal(domainColour(Number.NaN, 0), null);
  assert.equal(domainColour(Infinity, 0), null);
  assert.equal(phaseSector(1, 1e-9), 0);
  assert.equal(phaseSector(1, -1e-9), 11);
  assert.equal(phaseSector(0, 1), 3);

  const values = new Float64Array([1, 0, Number.NaN, Number.NaN]);
  const hatched = colourPlane({ values, owner: new Int16Array([0, -1]), conflict: new Uint8Array([1, 0]), width: 2, height: 1, segmentByOwner: true });
  assert.deepEqual([...hatched], [...HATCH, 255, ...BACKGROUND.colour, 255]);
  const plain = colourPlane({ values, owner: new Int16Array([0, 0]), width: 2, height: 1 });
  assert.deepEqual([...plain], [148, 37, 37, 255, 255, 255, 255, 255]);
  // 白黒表示：正の実数をまたぐ隣どうしに黒い線
  const lines = colourPlane({ values: new Float64Array([1, 1e-6, 1, -1e-6]), owner: new Int16Array([0, 0]), width: 2, height: 1, monochrome: true });
  assert.deepEqual([...lines], [0, 0, 0, 255, 0, 0, 0, 255]);
  assert.throws(() => colourPlane({ values: new Float64Array(2), owner: new Int16Array(2), width: 2, height: 1 }), RangeError);
});

test("表示用の文：2πi の差や符号の反転を言い添え、扱えない入力を拒否する", () => {
  assert.equal(formatComplex({ re: 0, im: TWO_PI }), "0.0000 + 6.2832i");
  assert.equal(formatComplex({ re: -1, im: -0.5 }), "−1.0000 − 0.5000i");
  assert.equal(formatComplex({ re: -1e-12, im: -1e-12 }), "0.0000 + 0.0000i");
  assert.equal(formatComplex({ re: Infinity, im: 0 }), "計算できない値（無限大など）");
  assert.equal(describeChange({ re: 0, im: 0 }, { re: 1e-12, im: TWO_PI }), "差 0.0000 + 6.2832i（= 2πi）");
  assert.equal(describeChange({ re: 0, im: 0 }, { re: 0, im: -2 * TWO_PI }), "差 0.0000 − 12.5664i（= −4πi）");
  assert.equal(describeChange({ re: 1, im: 0 }, { re: -1, im: 0 }), "差 −2.0000 + 0.0000i（符号が反対）");
  assert.equal(describeChange({ re: 0.5, im: 0.25 }, { re: 0.5, im: 0.25 }), "差は 0（一致）");
  assert.equal(readFiniteNumber({ value: " 1.5 " }), 1.5);
  for (const value of ["", "abc", "Infinity", "NaN"]) assert.equal(readFiniteNumber({ value }), null);
  assert.equal(readFiniteNumber({ value: "1", validity: { badInput: true } }), null);
});
