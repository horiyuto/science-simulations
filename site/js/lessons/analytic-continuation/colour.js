// 複素数の値を色に変える（偏角 → 色相、大きさ → 明暗の縞）。DOM には触れない。

const TWO_PI = 2 * Math.PI;
export const PHASE_SECTORS = 12;

export const BACKGROUND = Object.freeze({
  colour: Object.freeze([43, 48, 56]),
  monochrome: Object.freeze([168, 175, 184]),
});
export const NOT_FINITE = Object.freeze({
  colour: Object.freeze([255, 255, 255]),
  monochrome: Object.freeze([0, 0, 0]),
});
export const HATCH = Object.freeze([12, 12, 12]);
const ZERO = Object.freeze([0, 0, 0]);
const PAPER = Object.freeze([252, 252, 252]);
const ZERO_PHASE_LINE = Object.freeze([0, 0, 0]);
const PHASE_LINE = Object.freeze([80, 80, 80]);
const MODULUS_LINE = Object.freeze([160, 160, 160]);

// 偏角 θ の色。θ = 0（正の実数）が赤、π/2（+i）が黄緑、π（負の実数）が水色、3π/2（−i）が青紫。
export function phaseColour(theta, shade = 1) {
  return [
    Math.round(255 * shade * (0.5 + 0.5 * Math.cos(theta))),
    Math.round(255 * shade * (0.5 + 0.5 * Math.cos(theta - TWO_PI / 3))),
    Math.round(255 * shade * (0.5 + 0.5 * Math.cos(theta + TWO_PI / 3))),
  ];
}

// |w| が 2 倍になるごとに、暗 → 明 をくり返す明るさ（0.58 以上 1 未満）。
export function modulusShade(size) {
  const level = Math.log2(size);
  return 0.58 + 0.42 * (level - Math.floor(level));
}

// 値 w = re + i·im の色（0 〜 255 の RGB）。値が 0 なら黒、無限大や NaN なら null。
export function domainColour(re, im) {
  if (!Number.isFinite(re) || !Number.isFinite(im)) return null;
  const size = Math.hypot(re, im);
  if (!Number.isFinite(size)) return null;
  if (size === 0) return [...ZERO];
  return phaseColour(Math.atan2(im, re), modulusShade(size));
}

// 偏角を 30° ごとに分けた番号（0 〜 11）。番号 11 と 0 の境目が「正の実数」の線。
export function phaseSector(re, im) {
  const theta = Math.atan2(im, re);
  return Math.floor(((theta < 0 ? theta + TWO_PI : theta) / TWO_PI) * PHASE_SECTORS) % PHASE_SECTORS;
}

// computePlaneRows の値を RGBA の画素にする。
// segmentByOwner が真なら、どの円にも含まれない画素は背景にし、白黒の線は同じ円の中だけで引く。
// 白黒表示では、正の実数になる線を太い黒線、偏角 30° ごとの線を濃い灰色、|w| = 2ⁿ の線を薄い灰色で描く。
export function colourPlane({
  values, owner, conflict = null, width, height, monochrome = false, segmentByOwner = false,
}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new RangeError("幅と高さは1以上の整数で指定してください。");
  }
  const count = width * height;
  if (values.length !== 2 * count || owner.length !== count || (conflict && conflict.length !== count)) {
    throw new RangeError("画素の配列の長さが幅×高さと一致しません。");
  }
  // 0: 背景、1: 計算できない値、2: 値あり、3: 値が 0
  const kind = new Uint8Array(count);
  const sectors = monochrome ? new Int8Array(count) : null;
  const bands = monochrome ? new Float64Array(count) : null;
  for (let i = 0; i < count; i += 1) {
    if (segmentByOwner && owner[i] < 0) continue;
    const re = values[2 * i];
    const im = values[2 * i + 1];
    const size = Math.hypot(re, im);
    if (!Number.isFinite(size)) {
      kind[i] = 1;
    } else if (size === 0) {
      kind[i] = 3;
    } else {
      kind[i] = 2;
      if (monochrome) {
        sectors[i] = phaseSector(re, im);
        bands[i] = Math.floor(Math.log2(size));
      }
    }
  }
  const comparable = (i, j) => j >= 0 && kind[j] === 2 && (!segmentByOwner || owner[j] === owner[i]);
  const monochromePixel = (i, x, y) => {
    const right = x + 1 < width ? i + 1 : -1;
    const down = y + 1 < height ? i + width : -1;
    const left = x > 0 ? i - 1 : -1;
    const up = y > 0 ? i - width : -1;
    for (const j of [right, down, left, up]) {
      if (!comparable(i, j)) continue;
      const a = sectors[i];
      const b = sectors[j];
      if ((a === 0 && b === PHASE_SECTORS - 1) || (a === PHASE_SECTORS - 1 && b === 0)) return ZERO_PHASE_LINE;
    }
    for (const j of [right, down]) if (comparable(i, j) && sectors[j] !== sectors[i]) return PHASE_LINE;
    for (const j of [right, down]) if (comparable(i, j) && bands[j] !== bands[i]) return MODULUS_LINE;
    return PAPER;
  };

  const pixels = new Uint8ClampedArray(4 * count);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      let rgb;
      if (kind[i] === 0) rgb = monochrome ? BACKGROUND.monochrome : BACKGROUND.colour;
      else if (kind[i] === 1) rgb = monochrome ? NOT_FINITE.monochrome : NOT_FINITE.colour;
      else if (kind[i] === 3) rgb = ZERO;
      else rgb = monochrome ? monochromePixel(i, x, y) : domainColour(values[2 * i], values[2 * i + 1]);
      if (conflict && conflict[i] && (x + y) % 10 < 3) rgb = HATCH;
      pixels[4 * i] = rgb[0];
      pixels[4 * i + 1] = rgb[1];
      pixels[4 * i + 2] = rgb[2];
      pixels[4 * i + 3] = 255;
    }
  }
  return pixels;
}
