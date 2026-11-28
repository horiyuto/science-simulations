// 主軸に沿った物体系の角速度 [rad/s] と、物体系→空間系の単位四元数 [w,x,y,z]。
export const DT = 1 / 240;

function derivative([x, y, z, w, a, b, c], [i, j, k]) {
  return [
    (j - k) / i * y * z, (k - i) / j * z * x, (i - j) / k * x * y,
    -(a*x + b*y + c*z)/2, (w*x + b*z - c*y)/2,
    (w*y + c*x - a*z)/2, (w*z + a*y - b*x)/2,
  ];
}

function shifted(state, slope, dt) {
  return state.map((v, i) => v + dt * slope[i]);
}

function rk4(state, moments, dt) {
  const a = derivative(state, moments);
  const b = derivative(shifted(state, a, dt/2), moments);
  const c = derivative(shifted(state, b, dt/2), moments);
  const d = derivative(shifted(state, c, dt), moments);
  const next = state.map((v, i) => v + dt/6 * (a[i] + 2*b[i] + 2*c[i] + d[i]));
  const norm = Math.hypot(...next.slice(3));
  if (!next.every(Number.isFinite) || !Number.isFinite(norm) || norm === 0) {
    throw new RangeError("姿勢または角速度の計算が数値範囲を超えました。");
  }
  return next.map((v, i) => i < 3 ? v : v / norm);
}

export function createRotation(moments, omega, dt = DT) {
  const triple = (v) => Array.isArray(v) && v.length === 3 && [...v].every(Number.isFinite);
  if (!triple(moments) || moments.some(i => i < 0.1 || i > 100)
      || moments.some((i, n) => i > moments[(n+1)%3] + moments[(n+2)%3])) {
    throw new RangeError("主慣性モーメントは 0.1～100 kg·m² で、各値が他の2値の和以下である必要があります。");
  }
  if (!triple(omega) || Math.hypot(...omega) > 10) throw new RangeError("初期角速度は大きさ 10 rad/s 以下の有限な3成分で指定してください。");
  if (!Number.isFinite(dt) || dt < 1/10000 || dt > 1/120) throw new RangeError("刻み幅は 1/10000～1/120 s の範囲で指定してください。");
  const inertia = [...moments];
  let state = [...omega, 1, 0, 0, 0];
  let ticks = 0;
  return {
    advance(steps = 1) {
      if (!Number.isInteger(steps) || steps < 1 || steps > 240) throw new RangeError("1回の計算は1～240ステップです。");
      for (let i = 0; i < steps; i++) {
        state = rk4(state, inertia, dt);
        ticks++;
      }
    },
    snapshot() {
      const omega = state.slice(0, 3);
      const momentum = omega.map((v, i) => inertia[i] * v);
      return {
        omega, q: state.slice(3), time: ticks * dt,
        energy: momentum.reduce((sum, L, i) => sum + L * omega[i], 0) / 2,
        momentumNorm: Math.hypot(...momentum),
      };
    },
  };
}

// 単位四元数が表す回転行列の列（空間系から見た e₁, e₂, e₃）。
export function bodyAxes([w, x, y, z]) {
  return [
    [1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y)],
    [2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x)],
    [2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y)],
  ];
}
