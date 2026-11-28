// 座標は a₀ 単位、戻り値は a₀⁻³ᐟ² 単位の実波動関数。
export function wavefunction(orbital, x, y, z) {
  if (![x, y, z].every(Number.isFinite)) throw new RangeError("座標には有限の数値が必要です。");
  const r = Math.hypot(x, y, z);
  if (!Number.isFinite(r)) throw new RangeError("原点からの距離が数値範囲外です。");
  switch (orbital) {
    case "1s": return Math.exp(-r) / Math.sqrt(Math.PI);
    case "2s": return (2 - r) * Math.exp(-r / 2) / Math.sqrt(32 * Math.PI);
    case "2p_z": return z * Math.exp(-r / 2) / Math.sqrt(32 * Math.PI);
    default: throw new RangeError("未知の水素原子軌道です。");
  }
}

export function density(orbital, x, y, z) {
  return wavefunction(orbital, x, y, z) ** 2;
}

// 表示する立方体の半幅 [a₀]。n = 2 の軌道は 1s より広がるため2倍にする。
// 2s の節（r = 2）がどちらの格子でも格子点に乗るよう、間隔は 0.5・1・2 a₀ のいずれかにしている。
const extents = Object.freeze({ "1s": 6, "2s": 12, "2p_z": 12 });
export function extentOf(orbital) {
  if (!Object.hasOwn(extents, orbital)) throw new RangeError("未知の水素原子軌道です。");
  return extents[orbital];
}

export function sampleGrid(orbital, resolution) {
  if (![13, 25].includes(resolution)) throw new RangeError("一辺の格子点数は 13 または 25 です。");
  const extent = extentOf(orbital);
  const axis = Array.from({ length: resolution }, (_, i) => -extent + 2 * extent * i / (resolution - 1));
  const points = [];
  for (const x of axis) for (const y of axis) for (const z of axis) {
    points.push({ x, y, z, rho: density(orbital, x, y, z) });
  }
  return points;
}
