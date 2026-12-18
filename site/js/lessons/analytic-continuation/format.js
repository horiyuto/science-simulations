// 数値・複素数を学習者向けの文字列にする。DOM には触れない。

export function formatNumber(value, digits = 4) {
  if (Number.isNaN(value)) return "計算不能";
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "−∞";
  const size = Math.abs(value);
  if (size < 0.5 * 10 ** -digits) return (0).toFixed(digits);
  const text = size >= 1e5 ? value.toExponential(3) : value.toFixed(digits);
  return text.replace("-", "−");
}

// 誤差のような 0 以上の小さな量。とても小さい値も 0 と書かずに指数で示す。
export function formatMagnitude(value) {
  if (!Number.isFinite(value)) return formatNumber(value);
  if (value === 0) return "0";
  return value < 1e-3 || value >= 1e5 ? value.toExponential(2).replace("-", "−") : value.toFixed(4);
}

export function formatComplex(z, digits = 4) {
  if (!Number.isFinite(z.re) || !Number.isFinite(z.im)) return "計算できない値（無限大など）";
  const zero = formatNumber(0, digits);
  const imaginary = formatNumber(Math.abs(z.im), digits);
  const sign = z.im < 0 && imaginary !== zero ? "−" : "+";
  return `${formatNumber(z.re, digits)} ${sign} ${imaginary}i`;
}

// 差が 2πi の整数倍（0 以外）なら、その整数 k を返す。
export function multipleOfTwoPiI(difference, tolerance = 1e-6) {
  const k = Math.round(difference.im / (2 * Math.PI));
  if (k === 0 || Math.abs(difference.re) > tolerance || Math.abs(difference.im - 2 * Math.PI * k) > tolerance) {
    return null;
  }
  return k;
}

// 2 つの値 first → second の違いを文で表す（2πi の整数倍や符号の反転を言い添える）。
export function describeChange(first, second) {
  const difference = { re: second.re - first.re, im: second.im - first.im };
  const scale = Math.max(1, Math.hypot(first.re, first.im), Math.hypot(second.re, second.im));
  if (Math.hypot(difference.re, difference.im) <= 1e-9 * scale) return "差は 0（一致）";
  const notes = [];
  const k = multipleOfTwoPiI(difference);
  if (k !== null) notes.push(`= ${k < 0 ? "−" : ""}${Math.abs(2 * k)}πi`);
  if (Math.hypot(first.re + second.re, first.im + second.im) <= 1e-9 * scale) notes.push("符号が反対");
  return `差 ${formatComplex(difference)}${notes.length ? `（${notes.join("、")}）` : ""}`;
}

// 空欄、ブラウザーが数値として解釈できない入力（validity.badInput）、非有限値は null を返す。
export function readFiniteNumber(input) {
  if (input.validity?.badInput) return null;
  const text = String(input.value ?? "").trim();
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}
