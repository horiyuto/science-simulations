export const limits = Object.freeze({ side: 80, iterations: 20000, perFrame: 8, seed: 0xffffffff });
export const defaults = Object.freeze({ du: 0.16, dv: 0.08, feed: 0.035, kill: 0.062, dt: 1 });

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label}は ${min}～${max} の整数にしてください。`);
  }
}

function seededRandom(seed) {
  integer(seed, 0, limits.seed, "seed");
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

export function createGrid(size, seed) {
  integer(size, 8, limits.side, "格子辺長");
  const random = seededRandom(seed);
  const u = new Float64Array(size * size).fill(1);
  const v = new Float64Array(size * size);
  for (let patch = 0; patch < 6; patch++) {
    const x = Math.floor(random() * size), y = Math.floor(random() * size);
    for (let dy = 0; dy < 6; dy++) {
      for (let dx = 0; dx < 6; dx++) {
        const i = ((y + dy) % size) * size + (x + dx) % size;
        u[i] = 0.5;
        v[i] = 0.25 + 0.05 * random();
      }
    }
  }
  return { size, u, v, iteration: 0 };
}

export function validateParameters({ du, dv, feed, kill, dt }) {
  for (const [label, value, min, max] of [
    ["Du", du, 0, 0.3], ["Dv", dv, 0, 0.3], ["F", feed, 0, 0.1],
    ["k", kill, 0, 0.1], ["Δt", dt, 0.01, 1],
  ]) {
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new RangeError(`${label}は ${min}～${max} の有限値にしてください。`);
    }
  }
  if (4 * Math.max(du, dv) * dt > 1) {
    throw new RangeError("拡散の安定条件を超えています。Δt または拡散係数を小さくしてください。");
  }
}

export function step({ size, u, v, iteration }, params) {
  validateParameters(params);
  const { du, dv, feed, kill, dt } = params;
  integer(size, 8, limits.side, "格子辺長");
  integer(iteration, 0, limits.iterations - 1, "更新前の反復数");
  if (u.length !== size * size || v.length !== size * size) throw new RangeError("格子の長さが一致しません。");
  const nextU = new Float64Array(u.length), nextV = new Float64Array(v.length);
  for (let y = 0; y < size; y++) {
    const above = ((y + size - 1) % size) * size, below = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const left = y * size + (x + size - 1) % size, right = y * size + (x + 1) % size;
      const lapU = u[left] + u[right] + u[above + x] + u[below + x] - 4 * u[i];
      const lapV = v[left] + v[right] + v[above + x] + v[below + x] - 4 * v[i];
      const reaction = u[i] * v[i] * v[i];
      nextU[i] = u[i] + dt * (du * lapU - reaction + feed * (1 - u[i]));
      nextV[i] = v[i] + dt * (dv * lapV + reaction - (feed + kill) * v[i]);
      if (!Number.isFinite(nextU[i]) || !Number.isFinite(nextV[i]) || nextU[i] < 0 || nextV[i] < 0) {
        throw new RangeError("格子値が非有限値または負になりました。Δt を小さくして初期化してください。");
      }
    }
  }
  return { size, u: nextU, v: nextV, iteration: iteration + 1 };
}
