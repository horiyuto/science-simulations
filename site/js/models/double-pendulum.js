// SI 単位。状態は [θ₁, θ₂, ω₁, ω₂]（絶対角 rad、角速度 rad/s）。
export const gravity = 9.81;
export const maxSteps = 12000;
export const ranges = Object.freeze({
  mass: [0.5, 2], length: [0.5, 2], angle: [-180, 180],
  offset: [0, 1], dt: [0.0025, 0.02],
});

function bounded(value, [min, max], name) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name}は ${min} ～ ${max} の有限値を指定してください。`);
  }
  return value;
}

function check(state, { m1, m2, l1, l2 }) {
  for (const [value, range, name] of [
    [m1, ranges.mass, "質量 m₁"], [m2, ranges.mass, "質量 m₂"],
    [l1, ranges.length, "長さ ℓ₁"], [l2, ranges.length, "長さ ℓ₂"],
  ]) bounded(value, range, name);
  if (state.length !== 4) throw new RangeError("角度と角速度は計4個必要です。");
  for (const value of state) bounded(value, [-4096, 4096], "計算中の角度・角速度");
}

export function initialStates(theta1, theta2, offset) {
  bounded(theta1, ranges.angle, "初期角 θ₁");
  bounded(theta2, ranges.angle, "初期角 θ₂");
  bounded(offset, ranges.offset, "比較角度差");
  return [theta2, theta2 + offset].map(angle => [theta1 * Math.PI / 180, angle * Math.PI / 180, 0, 0]);
}

export function accelerations(state, p) {
  check(state, p);
  const [a, b, u, v] = state;
  const { m1, m2, l1, l2 } = p;
  const m = m1 + m2, s = Math.sin(a - b), c = Math.cos(a - b);
  const r1 = -m * gravity * Math.sin(a) - m2 * l2 * s * v ** 2;
  const r2 = -gravity * Math.sin(b) + l1 * s * u ** 2;
  // 連立方程式を消去。m − m₂ cos²Δ と等価で、平行な棒でも正になる形。
  const d = m1 + m2 * s ** 2;
  if (!(l1 * l2 * d > 0)) throw new RangeError("運動方程式の分母が特異です。");
  return [(r1 - m2 * c * r2) / (l1 * d), (m * r2 - c * r1) / (l2 * d)];
}

export function integrate(state, p, dt, steps = 1) {
  bounded(dt, ranges.dt, "時間刻み");
  bounded(steps, [1, maxSteps], "ステップ数");
  if (!Number.isInteger(steps)) throw new RangeError("ステップ数は整数にしてください。");
  const derivative = q => [q[2], q[3], ...accelerations(q, p)];
  const shift = (q, k, h) => q.map((x, i) => x + h * k[i]);
  let q = state;
  for (let n = 0; n < steps; n++) {
    const k1 = derivative(q);
    const k2 = derivative(shift(q, k1, dt / 2));
    const k3 = derivative(shift(q, k2, dt / 2));
    const k4 = derivative(shift(q, k3, dt));
    q = q.map((x, i) => x + dt * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6);
    check(q, p);
  }
  return q;
}

export function energy(state, p) {
  check(state, p);
  const [a, b, u, v] = state;
  const { m1, m2, l1, l2 } = p;
  const m = m1 + m2;
  return (m * (l1 * u) ** 2 + m2 * (l2 * v) ** 2) / 2
    + m2 * l1 * l2 * u * v * Math.cos(a - b)
    - gravity * (m * l1 * Math.cos(a) + m2 * l2 * Math.cos(b));
}

export function positions(state, p) {
  check(state, p);
  const [a, b] = state;
  const x = p.l1 * Math.sin(a), y = p.l1 * Math.cos(a);
  return [[x, y], [x + p.l2 * Math.sin(b), y + p.l2 * Math.cos(b)]];
}
