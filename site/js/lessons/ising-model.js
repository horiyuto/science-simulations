// エネルギーは J、温度は J/kB を単位とする（J = kB = 1）。
export const MAX_SIZE = 16;
export const MAX_TEMPERATURE = 6;
export const MAX_SEED = 0xffffffff;

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label}は ${min}～${max} の整数で指定してください。`);
  }
}

function seededRandom(seed) {
  // Mulberry32：状態と整数積を32ビットに保つ。
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let z = Math.imul(seed ^ (seed >>> 15), seed | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 0x100000000;
  };
}

export function createIsing({ size, seed, initial }) {
  integer(size, 2, MAX_SIZE, "格子の一辺");
  integer(seed, 0, MAX_SEED, "seed");
  if (!["up", "random"].includes(initial)) throw new RangeError("初期状態が不正です。");
  const random = seededRandom(seed);
  const spins = Int8Array.from({ length: size * size }, () =>
    initial === "up" || random() < 0.5 ? 1 : -1);
  const at = (x, y) => spins[((y + size) % size) * size + (x + size) % size];

  function observe() {
    let energy = 0;
    let magnetization = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const s = at(x, y);
        energy -= s * (at(x + 1, y) + at(x, y + 1));
        magnetization += s;
      }
    }
    return { energy, magnetization, spins: spins.slice() };
  }

  function step(temperature, attempts = spins.length) {
    if (!Number.isFinite(temperature) || temperature < 0 || temperature > MAX_TEMPERATURE) {
      throw new RangeError(`温度は 0～${MAX_TEMPERATURE} の有限値で指定してください。`);
    }
    integer(attempts, 1, spins.length, "試行数");
    for (let n = 0; n < attempts; n++) {
      const i = Math.floor(random() * spins.length);
      const x = i % size;
      const y = Math.floor(i / size);
      const delta = 2 * spins[i] * (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1));
      if (delta <= 0 || (temperature > 0 && random() < Math.exp(-delta / temperature))) {
        spins[i] = -spins[i];
      }
    }
  }
  return { observe, step };
}
