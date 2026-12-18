function checkProgress(t) {
  if (!Number.isFinite(t) || t < 0 || t > 1) throw new RangeError("進行度は0から1までです。");
}

export function population(t) {
  checkProgress(t);
  return Math.round(48 / (1 + 11 * Math.exp(-6 * t)));
}

// 隣り合う残基間の距離を一定にした幾何学的な補間。安定構造の予測ではない。
export function foldingChain(t) {
  checkProgress(t);
  const points = [[0, 0, 0]];
  for (let i = 1; i < 60; i++) {
    const [x, y, z] = points.at(-1);
    // 3本のらせんを短い折り返しでつなぐ架空の形。接線の向きだけを補間する。
    const reverse = i >= 22 && i < 39;
    const a = (reverse ? i : -i) * 2 * Math.PI / 3.6;
    let dx = reverse ? -0.4 : 0.4;
    let dy = Math.cos(a), dz = Math.sin(a);
    if (i >= 18 && i <= 21) [dx, dy, dz] = [0, 1, 0.35];
    if (i >= 39 && i <= 42) [dx, dy, dz] = [0, -0.36, 1];
    dx = 1 - t + t * dx;
    dy *= t;
    dz *= t;
    const length = Math.hypot(dx, dy, dz);
    points.push([x + 11 * dx / length, y + 11 * dy / length, z + 11 * dz / length]);
  }
  const center = [0, 1, 2].map(k => points.reduce((s, point) => s + point[k], 0) / points.length);
  return points.map(point => point.map((v, k) => v - center[k]));
}

export function growingChain(t) {
  checkProgress(t);
  const count = Math.min(60, 1 + Math.floor(100 * t));
  const folding = Math.max(0, (t - 0.6) / 0.4);
  return { count, folding };
}

export function cohort(t) {
  checkProgress(t);
  const generation = Math.floor(4 * t);
  // 2型の相対適応度を2:1とした非重複世代の決定論的な例。
  const round = Math.round(32 / (1 + 2 ** -generation));
  return { generation, round, spiked: 32 - round };
}

export function embryo(t) {
  checkProgress(t);
  const cells = 2 ** Math.min(3, Math.floor(4 * t));
  return { cells, radius: 102 / Math.cbrt(cells) };
}
