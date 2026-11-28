// 長さ L = 1 m、波速 c = 1 m/s。座標は x/L, y/L、変位は振幅で規格化する。
export const MAX_MODE = 4;
export const GRID = 24;
export const MAX_DT = 1 / 20;

function checkMode(k) {
  if (!Number.isInteger(k) || k < 1 || k > MAX_MODE) throw new RangeError("モード番号は 1～4 の整数です。");
}

function factor(k, coordinate) {
  checkMode(k);
  if (!Number.isFinite(coordinate) || coordinate < 0 || coordinate > 1) throw new RangeError("座標は 0～1 です。");
  const u = k * coordinate;
  return Number.isInteger(u) ? 0 : Math.sin(Math.PI * u);
}

export function modeValue(m, n, x, y) {
  const a = factor(m, x);
  const b = factor(n, y);
  return a === 0 || b === 0 ? 0 : a * b;
}

export function frequency(m, n) {
  checkMode(m);
  checkMode(n);
  return Math.hypot(m, n) / 2;
}

export function interiorNodes(k) {
  checkMode(k);
  return Array.from({ length: k - 1 }, (_, i) => (i + 1) / k);
}

export function advancePhase(phase, dt, m, n) {
  if (!Number.isFinite(phase) || phase < 0 || phase >= 1) throw new RangeError("位相は 0 以上 1 周未満です。");
  if (!Number.isFinite(dt) || dt < 0 || dt > MAX_DT) throw new RangeError("時間刻みは 0～0.05 秒です。");
  return (phase + dt * frequency(m, n)) % 1;
}
