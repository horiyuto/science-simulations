export const DEFAULTS = Object.freeze({
  sigma: 10, rho: 28, beta: 8 / 3, x: 1, y: 1, z: 1, dt: 0.01, steps: 3000,
});
export const ranges = {
  sigma: [1, 20], rho: [0, 60], beta: [1, 5],
  x: [-20, 20], y: [-20, 20], z: [-20, 20], dt: [0.001, 0.02], steps: [1, 4000],
};

function check(key, value) {
  const [min, max] = ranges[key];
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${key} には ${min} ～ ${max} の有限な数を入力してください。`);
  }
}

function finite(point) {
  if (point.length !== 3 || !point.every(Number.isFinite)) {
    throw new RangeError("座標または導関数が有限の3成分ではありません。");
  }
  return point;
}

function slope([x, y, z], { sigma, rho, beta }) {
  return finite([sigma * (y - x), x * (rho - z) - y, x * y - beta * z]);
}

export function derivative(point, params) {
  for (const key of ["sigma", "rho", "beta"]) check(key, params[key]);
  return slope(finite(point), params);
}

function rk4(point, params) {
  const h = params.dt;
  const offset = (k, scale) => point.map((v, i) => v + scale * k[i]);
  const k1 = slope(point, params);
  const k2 = slope(offset(k1, h / 2), params);
  const k3 = slope(offset(k2, h / 2), params);
  const k4 = slope(offset(k3, h), params);
  return finite(point.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
}

export function createRun(settings) {
  const params = { ...settings };
  for (const key of Object.keys(ranges)) check(key, params[key]);
  if (!Number.isInteger(params.steps)) throw new RangeError("ステップ数は整数にしてください。");
  let count = 0;
  let a = [params.x, params.y, params.z];
  let b = [params.x + 0.001, params.y, params.z];
  return {
    get a() { return a; },
    get b() { return b; },
    get time() { return count * params.dt; },
    get done() { return count === params.steps; },
    step() {
      if (count === params.steps) throw new RangeError("終了時刻に達しました。");
      const nextA = rk4(a, params);
      b = rk4(b, params);
      a = nextA;
      count++;
    },
  };
}
