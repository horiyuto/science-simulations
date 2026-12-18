// 解析接続の教材の計算部分。DOM には触れない。
// 複素数は { re, im } で表す。「円」は中心 b・収束半径 R・中心での値 f(b) の組で、
// その円の内側では f(z) = Σ cₖ (z − b)ᵏ が収束する。f(b) は、どの枝（値の階）にいるかを決める。
// 例の関数は、特異点の位置と係数の式が分かっている 4 つに限る。任意の関数を扱う仕組みではない。

export const MAX_DISKS = 24;
export const MAX_TERMS = 80;
export const MIN_RADIUS = 0.05;
export const MAX_STEP_RATIO = 0.95;
export const STEP_ANGLE = Math.PI / 4;
export const MAX_PLANE_DIMENSION = 1000;
export const MAX_PLANE_PIXELS = 250_000;
export const MAX_SURFACE_RINGS = 12;
export const MAX_SURFACE_SECTORS = 48;
export const PLANE_MODES = Object.freeze(["sum", "partial", "principal"]);

const TWO_PI = 2 * Math.PI;
// 2 つの級数の値を「一致」とみなす相対誤差。枝の違い（2πi の差や符号の反転）はこれより桁違いに大きい。
const AGREEMENT_TOLERANCE = 1e-9;

function finite(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} は有限の数値で指定してください。`);
  }
}

function toPoint(value, name) {
  if (value === null || typeof value !== "object") {
    throw new TypeError(`${name} は { re, im } の形の複素数で指定してください。`);
  }
  finite(value.re, `${name} の実部`);
  finite(value.im, `${name} の虚部`);
  return { re: value.re, im: value.im };
}

function integerInRange(value, name, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} は${min}以上${max}以下の整数で指定してください。`);
  }
}

const distance = (a, b) => Math.hypot(a.re - b.re, a.im - b.im);

function reciprocalInto(re, im, out) {
  const size = re * re + im * im;
  out[0] = re / size;
  out[1] = -im / size;
}

// z / b
function quotientInto(re, im, center, out) {
  const size = center.re * center.re + center.im * center.im;
  out[0] = (re * center.re + im * center.im) / size;
  out[1] = (im * center.re - re * center.im) / size;
}

// 主値の平方根。負の実軸上では上側から近づいた値 +i√|x| とする。
function sqrtInto(re, im, out) {
  const size = Math.hypot(re, im);
  if (size === 0) {
    out[0] = 0;
    out[1] = 0;
    return;
  }
  if (re >= 0) {
    const t = Math.sqrt(0.5 * (size + re));
    out[0] = t;
    out[1] = im / (2 * t);
  } else {
    const t = Math.sqrt(0.5 * (size - re));
    out[0] = Math.abs(im) / (2 * t);
    out[1] = im < 0 ? -t : t;
  }
}

// first, first·ratio, first·ratio², … の count 項。
function geometricTerms(first, ratio, count) {
  const terms = [];
  let re = first[0];
  let im = first[1];
  for (let k = 0; k < count; k += 1) {
    terms.push({ re, im });
    const nextRe = re * ratio[0] - im * ratio[1];
    im = re * ratio[1] + im * ratio[0];
    re = nextRe;
  }
  return terms;
}

function singularity(re, im, kind) {
  return { re, im, kind };
}

// 係数は桁あふれを防ぐため、dₖ = cₖ Rᵏ（R は収束半径）の形で返す。
const geometric = {
  id: "geometric",
  multivalued: false,
  heightPart: null,
  start: { re: 0, im: 0 },
  startValue: { re: 1, im: 0 },
  singularities: [singularity(1, 0, "pole")],
  view: { centerRe: 0.5, centerIm: 0 },
  sumInto(germ, re, im, out) {
    reciprocalInto(1 - re, -im, out);
  },
  principalInto(re, im, out) {
    reciprocalInto(1 - re, -im, out);
  },
  // 1/(1 − z) = Σ (z − b)ᵏ / (1 − b)ᵏ⁺¹
  coefficients(germ, count) {
    const first = [0, 0];
    reciprocalInto(1 - germ.center.re, -germ.center.im, first);
    return geometricTerms(first, [germ.radius * first[0], germ.radius * first[1]], count);
  },
};

const rational = {
  id: "rational",
  multivalued: false,
  heightPart: null,
  start: { re: 0, im: 0 },
  startValue: { re: 1, im: 0 },
  singularities: [singularity(0, 1, "pole"), singularity(0, -1, "pole")],
  view: { centerRe: 0, centerIm: 0 },
  sumInto(germ, re, im, out) {
    reciprocalInto(1 + re * re - im * im, 2 * re * im, out);
  },
  principalInto(re, im, out) {
    reciprocalInto(1 + re * re - im * im, 2 * re * im, out);
  },
  // 1/(1 + z²) = [1/(z − i) − 1/(z + i)] / (2i)、1/(z − p) = −Σ (z − b)ᵏ / (p − b)ᵏ⁺¹ から
  // cₖ = [1/(−i − b)ᵏ⁺¹ − 1/(i − b)ᵏ⁺¹] / (2i)。
  coefficients(germ, count) {
    const toUpper = [0, 0];
    const toLower = [0, 0];
    reciprocalInto(-germ.center.re, 1 - germ.center.im, toUpper);
    reciprocalInto(-germ.center.re, -1 - germ.center.im, toLower);
    const upper = geometricTerms(toUpper, [germ.radius * toUpper[0], germ.radius * toUpper[1]], count);
    const lower = geometricTerms(toLower, [germ.radius * toLower[0], germ.radius * toLower[1]], count);
    return upper.map((term, k) => {
      const dRe = lower[k].re - term.re;
      const dIm = lower[k].im - term.im;
      return { re: dIm / 2, im: -dRe / 2 };
    });
  },
};

const log = {
  id: "log",
  multivalued: true,
  heightPart: "im",
  start: { re: 1, im: 0 },
  startValue: { re: 0, im: 0 },
  singularities: [singularity(0, 0, "branch")],
  view: { centerRe: 0, centerIm: 0 },
  // f(b) + Log(z/b)。|z − b| < |b| なら z/b は右半平面にあり、
  // 主値の Log(1 + w) が級数 w − w²/2 + w³/3 − … の和と一致する（w = (z − b)/b）。
  sumInto(germ, re, im, out) {
    quotientInto(re, im, germ.center, out);
    const qRe = out[0];
    const qIm = out[1];
    out[0] = germ.value.re + 0.5 * Math.log(qRe * qRe + qIm * qIm);
    out[1] = germ.value.im + Math.atan2(qIm, qRe);
  },
  principalInto(re, im, out) {
    out[0] = 0.5 * Math.log(re * re + im * im);
    out[1] = Math.atan2(im, re);
  },
  // c₀ = f(b)、cₖ = (−1)ᵏ⁺¹ / (k bᵏ)（k ≥ 1）
  coefficients(germ, count) {
    const inverse = [0, 0];
    reciprocalInto(germ.center.re, germ.center.im, inverse);
    const ratio = [germ.radius * inverse[0], germ.radius * inverse[1]];
    const powers = geometricTerms(ratio, ratio, count);
    const terms = [{ re: germ.value.re, im: germ.value.im }];
    for (let k = 1; k < count; k += 1) {
      const factor = (k % 2 === 1 ? 1 : -1) / k;
      terms.push({ re: factor * powers[k - 1].re, im: factor * powers[k - 1].im });
    }
    return terms;
  },
};

const sqrt = {
  id: "sqrt",
  multivalued: true,
  heightPart: "re",
  start: { re: 1, im: 0 },
  startValue: { re: 1, im: 0 },
  singularities: [singularity(0, 0, "branch")],
  view: { centerRe: 0, centerIm: 0 },
  // f(b)·√(z/b)（主値）。|z − b| < |b| のとき二項級数 (1 + w)^(1/2) の和と一致する。
  sumInto(germ, re, im, out) {
    quotientInto(re, im, germ.center, out);
    sqrtInto(out[0], out[1], out);
    const sRe = out[0];
    const sIm = out[1];
    out[0] = germ.value.re * sRe - germ.value.im * sIm;
    out[1] = germ.value.re * sIm + germ.value.im * sRe;
  },
  principalInto(re, im, out) {
    sqrtInto(re, im, out);
  },
  // cₖ = f(b)·C(1/2, k) / bᵏ
  coefficients(germ, count) {
    const inverse = [0, 0];
    reciprocalInto(germ.center.re, germ.center.im, inverse);
    const ratio = [germ.radius * inverse[0], germ.radius * inverse[1]];
    const powers = geometricTerms([germ.value.re, germ.value.im], ratio, count);
    let binomial = 1;
    return powers.map((term, k) => {
      const result = { re: binomial * term.re, im: binomial * term.im };
      binomial *= (0.5 - k) / (k + 1);
      return result;
    });
  },
};

function freezeExample(example) {
  for (const key of ["start", "startValue", "view"]) Object.freeze(example[key]);
  example.singularities.forEach(Object.freeze);
  Object.freeze(example.singularities);
  return Object.freeze(example);
}

export const EXAMPLES = Object.freeze({
  geometric: freezeExample(geometric),
  rational: freezeExample(rational),
  log: freezeExample(log),
  sqrt: freezeExample(sqrt),
});
export const EXAMPLE_IDS = Object.freeze(Object.keys(EXAMPLES));

function exampleById(id) {
  if (typeof id !== "string" || !Object.hasOwn(EXAMPLES, id)) {
    throw new TypeError(`例の関数は ${EXAMPLE_IDS.join("、")} のどれかで指定してください。`);
  }
  return EXAMPLES[id];
}

function exampleOf(chain) {
  if (chain === null || typeof chain !== "object" || !Array.isArray(chain.germs) || chain.germs.length === 0) {
    throw new TypeError("円のつながり（chain）が不正です。createChain で作ってください。");
  }
  return exampleById(chain.exampleId);
}

function nearest(example, z) {
  let best = example.singularities[0];
  let bestDistance = distance(best, z);
  for (const candidate of example.singularities.slice(1)) {
    const d = distance(candidate, z);
    if (d < bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  return { singularity: best, distance: bestDistance };
}

export function nearestSingularity(exampleId, z) {
  return nearest(exampleById(exampleId), toPoint(z, "z"));
}

// 収束半径は「中心から最も近い特異点までの距離」。4 つの例ではこれが成り立つ（係数からの推定はしない）。
function makeGerm(example, center, value) {
  return Object.freeze({
    center: Object.freeze({ re: center.re, im: center.im }),
    radius: nearest(example, center).distance,
    value: Object.freeze({ re: value.re, im: value.im }),
  });
}

function makeChain(exampleId, germs) {
  return Object.freeze({ exampleId, germs: Object.freeze(germs) });
}

export function createChain(exampleId) {
  const example = exampleById(exampleId);
  return makeChain(example.id, [makeGerm(example, example.start, example.startValue)]);
}

function germAt(chain, index) {
  integerInRange(index, "円の番号", 0, chain.germs.length - 1);
  return chain.germs[index];
}

// 最新の円から、candidate を新しい中心にできるか。理由は学習者向けの文で返す。
export function checkNextCenter(chain, candidate) {
  const example = exampleOf(chain);
  const target = toPoint(candidate, "新しい中心");
  if (chain.germs.length >= MAX_DISKS) {
    return { ok: false, reason: `円は最大${MAX_DISKS}個までです。「1つ戻る」か「初期化」を使ってください。` };
  }
  const last = chain.germs.at(-1);
  const ratio = distance(target, last.center) / last.radius;
  if (ratio === 0) {
    return { ok: false, ratio, reason: "最新の円の中心と同じ点です。別の点を選んでください。" };
  }
  if (ratio >= 1) {
    return { ok: false, ratio, reason: "最新の円の外の点です。級数がそこでは収束しないので、新しい中心にできません。" };
  }
  if (ratio > MAX_STEP_RATIO) {
    return {
      ok: false,
      ratio,
      reason: `最新の円の縁に近すぎます。中心から半径の${Math.round(MAX_STEP_RATIO * 100)}%以内の点を選んでください。`,
    };
  }
  const radius = nearest(example, target).distance;
  if (radius < MIN_RADIUS) {
    return { ok: false, ratio, radius, reason: `特異点に近すぎます（新しい円の半径が${MIN_RADIUS}未満になります）。` };
  }
  return { ok: true, ratio, radius };
}

// 最新の円の級数の和で新しい中心の値を求め、その点を中心とする円を加える（もとの chain は変えない）。
export function extendChain(chain, candidate) {
  const check = checkNextCenter(chain, candidate);
  if (!check.ok) throw new RangeError(check.reason);
  const example = exampleOf(chain);
  const out = [0, 0];
  example.sumInto(chain.germs.at(-1), candidate.re, candidate.im, out);
  if (!Number.isFinite(out[0]) || !Number.isFinite(out[1])) {
    throw new RangeError("新しい中心での値を有限の数値として計算できませんでした。");
  }
  return makeChain(chain.exampleId, [...chain.germs, makeGerm(example, candidate, { re: out[0], im: out[1] })]);
}

export function retractChain(chain) {
  exampleOf(chain);
  if (chain.germs.length === 1) throw new RangeError("最初の円は取り除けません。");
  return makeChain(chain.exampleId, chain.germs.slice(0, -1));
}

// 最新の中心を、最も近い特異点のまわりに 45° 回した点（direction: 1 は反時計回り）。
export function stepTarget(chain, direction) {
  if (direction !== 1 && direction !== -1) {
    throw new RangeError("向きは 1（反時計回り）か −1（時計回り）で指定してください。");
  }
  const example = exampleOf(chain);
  const center = chain.germs.at(-1).center;
  const pivot = nearest(example, center).singularity;
  const angle = direction * STEP_ANGLE;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = center.re - pivot.re;
  const dy = center.im - pivot.im;
  return { re: pivot.re + dx * cos - dy * sin, im: pivot.im + dx * sin + dy * cos };
}

// stepTarget の点を新しい中心にして円をつなぐ。
export function stepAroundSingularity(chain, direction) {
  return extendChain(chain, stepTarget(chain, direction));
}

// index 番目の円の級数の和（項を無限に足した極限）。円の外では収束しないので拒否する。
export function seriesSum(chain, index, z) {
  const example = exampleOf(chain);
  const germ = germAt(chain, index);
  const target = toPoint(z, "z");
  if (!(distance(target, germ.center) < germ.radius)) {
    throw new RangeError("この点は円の外にあり、この円の級数は収束しません。");
  }
  const out = [0, 0];
  example.sumInto(germ, target.re, target.im, out);
  return { re: out[0], im: out[1] };
}

// dₖ = cₖ Rᵏ（k = 0 … count − 1）
export function normalizedCoefficients(chain, index, count) {
  const example = exampleOf(chain);
  const germ = germAt(chain, index);
  integerInRange(count, "項数", 1, MAX_TERMS);
  return example.coefficients(germ, count);
}

export function coefficients(chain, index, count) {
  const normalized = normalizedCoefficients(chain, index, count);
  const radius = chain.germs[index].radius;
  let power = 1;
  return normalized.map((term) => {
    const result = { re: term.re / power, im: term.im / power };
    power *= radius;
    return result;
  });
}

function flatten(terms) {
  const flat = new Float64Array(2 * terms.length);
  terms.forEach((term, k) => {
    flat[2 * k] = term.re;
    flat[2 * k + 1] = term.im;
  });
  return flat;
}

// Σ dₖ uᵏ（u = (z − b)/R）をホーナー法で計算する。
function hornerInto(flat, count, uRe, uIm, out) {
  let re = flat[2 * (count - 1)];
  let im = flat[2 * (count - 1) + 1];
  for (let k = count - 2; k >= 0; k -= 1) {
    const nextRe = re * uRe - im * uIm + flat[2 * k];
    im = re * uIm + im * uRe + flat[2 * k + 1];
    re = nextRe;
  }
  out[0] = re;
  out[1] = im;
}

// 最初の terms 項の和（部分和）。円の外でも計算できる（項を増やすと発散する）。
export function partialSum(chain, index, z, terms) {
  const flat = flatten(normalizedCoefficients(chain, index, terms));
  const germ = chain.germs[index];
  const target = toPoint(z, "z");
  const out = [0, 0];
  hornerInto(flat, terms, (target.re - germ.center.re) / germ.radius, (target.im - germ.center.im) / germ.radius, out);
  return { re: out[0], im: out[1] };
}

function close(a, b) {
  const scale = Math.max(1, Math.hypot(a.re, a.im), Math.hypot(b.re, b.im));
  return Math.hypot(a.re - b.re, a.im - b.im) <= AGREEMENT_TOLERANCE * scale;
}

// z を含むすべての円の級数の和を、値が一致する円ごとにまとめる。
export function valuesAt(chain, z) {
  const example = exampleOf(chain);
  const target = toPoint(z, "z");
  const groups = [];
  const out = [0, 0];
  chain.germs.forEach((germ, index) => {
    if (!(distance(target, germ.center) < germ.radius)) return;
    example.sumInto(germ, target.re, target.im, out);
    const value = { re: out[0], im: out[1] };
    const group = groups.find((candidate) => close(candidate.value, value));
    if (group) group.indices.push(index);
    else groups.push({ indices: [index], value });
  });
  return groups;
}

// 参考用：負の実軸に切れ目を置いた式の値（主値）。級数をつないだ値とは道によって一致しない。
export function principalValue(exampleId, z) {
  const example = exampleById(exampleId);
  const target = toPoint(z, "z");
  const out = [0, 0];
  example.principalInto(target.re, target.im, out);
  return { re: out[0], im: out[1] };
}

const analyses = new WeakMap();

// 中心をたどった道が各特異点のまわりを回った角度、重なっているのに値が食い違う円の組、
// 出発点が最新の円に含まれるときの出発点での値の比較をまとめる。
export function analyseChain(chain) {
  const example = exampleOf(chain);
  const cached = analyses.get(chain);
  if (cached) return cached;
  const germs = chain.germs;
  const out = [0, 0];
  const sumAt = (germ, point) => {
    example.sumInto(germ, point.re, point.im, out);
    return { re: out[0], im: out[1] };
  };
  const difference = (a, b) => ({ re: b.re - a.re, im: b.im - a.im });

  // 隣り合う中心を結ぶ線分は円の内側にあり特異点を通らないので、1 歩の角度は (−π, π) に収まる。
  const winding = example.singularities.map((pivot) => {
    let angle = 0;
    for (let j = 1; j < germs.length; j += 1) {
      const ax = germs[j - 1].center.re - pivot.re;
      const ay = germs[j - 1].center.im - pivot.im;
      const bx = germs[j].center.re - pivot.re;
      const by = germs[j].center.im - pivot.im;
      angle += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    }
    return Object.freeze({ singularity: pivot, angle });
  });

  // 2 つの円の重なりは凸で連結なので、一致の定理により 1 点で比べれば重なり全体の一致・不一致が分かる。
  // 隣り合う円はつないだときに一致させているので比べない。
  const mismatches = [];
  for (let i = 0; i < germs.length; i += 1) {
    for (let j = i + 2; j < germs.length; j += 1) {
      const first = germs[i];
      const second = germs[j];
      const dx = second.center.re - first.center.re;
      const dy = second.center.im - first.center.im;
      const gap = Math.hypot(dx, dy);
      if (!(gap < first.radius + second.radius)) continue;
      let point = first.center;
      if (gap > 0) {
        const t = (Math.max(-first.radius, gap - second.radius) + Math.min(first.radius, gap + second.radius)) / 2;
        point = { re: first.center.re + (dx / gap) * t, im: first.center.im + (dy / gap) * t };
      }
      const firstValue = sumAt(first, point);
      const secondValue = sumAt(second, point);
      if (close(firstValue, secondValue)) continue;
      mismatches.push(Object.freeze({
        first: i,
        second: j,
        point: Object.freeze({ re: point.re, im: point.im }),
        firstValue,
        secondValue,
        difference: difference(firstValue, secondValue),
      }));
    }
  }

  let start = null;
  const origin = germs[0];
  const last = germs.at(-1);
  if (germs.length > 1 && distance(origin.center, last.center) < last.radius) {
    const continuedValue = sumAt(last, origin.center);
    start = Object.freeze({
      point: origin.center,
      startValue: origin.value,
      continuedValue,
      difference: difference(origin.value, continuedValue),
    });
  }
  const result = Object.freeze({ winding: Object.freeze(winding), mismatches: Object.freeze(mismatches), start });
  analyses.set(chain, result);
  return result;
}

// 画素 (x, y) と複素数の対応。横軸が実部、縦軸が虚部（上が正）。
export function planeMapping({ width, height, centerRe, centerIm, span }) {
  integerInRange(width, "幅", 1, MAX_PLANE_DIMENSION);
  integerInRange(height, "高さ", 1, MAX_PLANE_DIMENSION);
  if (width * height > MAX_PLANE_PIXELS) throw new RangeError(`画素数は${MAX_PLANE_PIXELS}以下にしてください。`);
  finite(centerRe, "表示の中心の実部");
  finite(centerIm, "表示の中心の虚部");
  finite(span, "表示の縦幅");
  if (span <= 0) throw new RangeError("表示の縦幅は0より大きい有限値で指定してください。");
  const spanX = (span * width) / height;
  const xUnit = width === 1 ? 0 : spanX / (width - 1);
  const yUnit = height === 1 ? 0 : span / (height - 1);
  const left = centerRe - spanX / 2;
  const top = centerIm + span / 2;
  return Object.freeze({
    width,
    height,
    spanX,
    scaleX: xUnit === 0 ? 1 : 1 / xUnit,
    scaleY: yUnit === 0 ? 1 : 1 / yUnit,
    toComplex: (x, y) => ({
      re: width === 1 ? centerRe : left + x * xUnit,
      im: height === 1 ? centerIm : top - y * yUnit,
    }),
    toPixel: (re, im) => [width === 1 ? 0 : (re - left) / xUnit, height === 1 ? 0 : (top - im) / yUnit],
  });
}

// 図の行 startRow ～ endRow − 1 の値を計算する。
// mode: "sum" は各画素を含む最新の円の級数の和（どの円にも含まれない画素は NaN）、
// "partial" は最新の円の最初の terms 項の和、"principal" は主値。
// owner は画素を含む最新の円の番号（なければ −1）、conflict は値が食い違う 2 つの円の重なりなら 1。
export function computePlaneRows({
  chain, mode, terms = 1, width, height, centerRe, centerIm, span, startRow = 0, endRow = height,
}) {
  const example = exampleOf(chain);
  if (!PLANE_MODES.includes(mode)) throw new TypeError(`表示の種類は ${PLANE_MODES.join("、")} のどれかで指定してください。`);
  const mapping = planeMapping({ width, height, centerRe, centerIm, span });
  if (!Number.isInteger(startRow) || !Number.isInteger(endRow) || startRow < 0 || endRow > height || startRow >= endRow) {
    throw new RangeError("startRow と endRow は空でない有効な行範囲で指定してください。");
  }
  const germs = chain.germs;
  const count = germs.length;
  const centersRe = germs.map((germ) => germ.center.re);
  const centersIm = germs.map((germ) => germ.center.im);
  const radiiSquared = germs.map((germ) => germ.radius * germ.radius);
  const inside = (j, re, im) => {
    const dx = re - centersRe[j];
    const dy = im - centersIm[j];
    return dx * dx + dy * dy < radiiSquared[j];
  };
  const last = germs[count - 1];
  const flat = mode === "partial" ? flatten(normalizedCoefficients(chain, count - 1, terms)) : null;
  const pairs = mode === "sum" ? analyseChain(chain).mismatches.map(({ first, second }) => [first, second]) : [];
  const size = (endRow - startRow) * width;
  const values = new Float64Array(2 * size);
  const owner = new Int16Array(size);
  const conflict = new Uint8Array(size);
  const out = [0, 0];
  for (let y = startRow; y < endRow; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const { re, im } = mapping.toComplex(x, y);
      const index = (y - startRow) * width + x;
      let own = -1;
      for (let j = count - 1; j >= 0; j -= 1) {
        if (inside(j, re, im)) {
          own = j;
          break;
        }
      }
      owner[index] = own;
      if (mode === "sum") {
        if (own >= 0) {
          example.sumInto(germs[own], re, im, out);
          for (const [i, j] of pairs) {
            if (inside(i, re, im) && inside(j, re, im)) {
              conflict[index] = 1;
              break;
            }
          }
        } else {
          out[0] = Number.NaN;
          out[1] = Number.NaN;
        }
      } else if (mode === "partial") {
        hornerInto(flat, terms, (re - last.center.re) / last.radius, (im - last.center.im) / last.radius, out);
      } else {
        example.principalInto(re, im, out);
      }
      values[2 * index] = out[0];
      values[2 * index + 1] = out[1];
    }
  }
  return { startRow, endRow, values, owner, conflict };
}

// 立体表示用に、各円を同心円と角度で分けた四辺形にし、頂点の高さを
// log z では虚部（偏角を連続につないだ値）、√z では実部にする。rim は円の縁に接する四辺形
// （corners[1] → corners[2] が縁）。
export function surfaceMesh(chain, { rings = 7, sectors = 28, radiusFraction = 0.97 } = {}) {
  const example = exampleOf(chain);
  if (!example.heightPart) throw new RangeError("立体表示は多価関数（log z と √z）だけで使えます。");
  integerInRange(rings, "同心円の分割数", 1, MAX_SURFACE_RINGS);
  integerInRange(sectors, "角度の分割数", 3, MAX_SURFACE_SECTORS);
  finite(radiusFraction, "半径の割合");
  if (radiusFraction <= 0 || radiusFraction >= 1) {
    throw new RangeError("半径の割合は0より大きく1より小さい値で指定してください。");
  }
  const heightOf = example.heightPart === "im" ? (re, im) => im : (re) => re;
  const out = [0, 0];
  const quads = [];
  chain.germs.forEach((germ, disk) => {
    const sample = (radial, angle) => {
      const r = germ.radius * radiusFraction * radial;
      const re = germ.center.re + r * Math.cos(angle);
      const im = germ.center.im + r * Math.sin(angle);
      example.sumInto(germ, re, im, out);
      return { point: [re, im, heightOf(out[0], out[1])], value: { re: out[0], im: out[1] } };
    };
    const grid = [];
    for (let i = 0; i <= rings; i += 1) {
      const row = [];
      for (let k = 0; k < sectors; k += 1) row.push(sample(i / rings, (TWO_PI * k) / sectors).point);
      grid.push(row);
    }
    for (let i = 0; i < rings; i += 1) {
      for (let k = 0; k < sectors; k += 1) {
        const next = (k + 1) % sectors;
        quads.push(Object.freeze({
          disk,
          rim: i === rings - 1,
          corners: [grid[i][k], grid[i + 1][k], grid[i + 1][next], grid[i][next]],
          value: sample((i + 0.5) / rings, (TWO_PI * (k + 0.5)) / sectors).value,
        }));
      }
    }
  });
  const path = chain.germs.map((germ) => [germ.center.re, germ.center.im, heightOf(germ.value.re, germ.value.im)]);
  return Object.freeze({ heightPart: example.heightPart, quads, path });
}
