// 無次元のニュートン重力。各状態は固定刻みの velocity Verlet 法で更新する。
export const limits = Object.freeze({ bodies: 3, minDt: 0.005, maxDt: 0.04, steps: 12000, trail: 240, separation: 0.08 });

export function initialBodies(example) {
  const speed = { circular: 0.5, elliptic: 0.36, triple: 0.5 }[example];
  if (typeof speed !== "number") throw new RangeError("未知の初期条件です。");
  const bodies = [-1, 1].map(s => ({ m: 1, r: [s, 0, 0], v: [0, s * speed, 0] }));
  if (example === "triple") bodies.push({ m: 0.2, r: [0, 2.5, 0.8], v: [-0.65, 0, 0.15] });
  return bodies;
}

function finite(value) {
  if (!Number.isFinite(value)) throw new RangeError("計算に非有限値があります。");
  return value;
}

function validate(bodies) {
  if (!Array.isArray(bodies) || bodies.length < 2 || bodies.length > limits.bodies) throw new RangeError("質点数は2〜3個です。");
  for (const { m, r, v } of bodies) {
    if (finite(m) <= 0) throw new RangeError("質量は正でなければなりません。");
    for (const vec of [r, v]) {
      if (!Array.isArray(vec) || vec.length !== 3) throw new RangeError("位置と速度には3成分が必要です。");
      for (const x of vec) finite(x);
    }
  }
}

function distance(d) {
  const length = finite(Math.hypot(...d));
  if (length <= limits.separation) throw new RangeError(`質点間の距離が ${limits.separation} 以下になるため停止しました。`);
  return length;
}

function pairs(bodies, visit) {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const d = bodies[j].r.map((x, k) => finite(x - bodies[i].r[k]));
      visit(i, j, d, distance(d));
    }
  }
}

function acceleration(bodies) {
  const a = bodies.map(() => [0, 0, 0]);
  pairs(bodies, (i, j, d, length) => {
    for (let k = 0; k < 3; k++) {
      const g = d[k] / length / length / length;
      a[i][k] = finite(a[i][k] + bodies[j].m * g);
      a[j][k] = finite(a[j][k] - bodies[i].m * g);
    }
  });
  return a;
}

export function advance(bodies, dt) {
  validate(bodies);
  if (finite(dt) < limits.minDt || dt > limits.maxDt) throw new RangeError("時間刻みが範囲外です。");
  const a = acceleration(bodies);
  const next = bodies.map(({ m, r, v }, i) => {
    const half = v.map((x, k) => finite(x + dt / 2 * a[i][k]));
    return { m, r: r.map((x, k) => finite(x + dt * half[k])), v: half };
  });
  // ドリフト区間の最近接点も調べ、1刻みで質点がすり抜ける場合を見落とさない。
  pairs(bodies, (i, j, d) => {
    const u = next[j].v.map((x, k) => finite(x - next[i].v[k]));
    const speed = finite(Math.hypot(...u));
    if (speed === 0) return;
    const along = finite(d.reduce((sum, x, k) => sum + x * (u[k] / speed), 0));
    const t = Math.min(dt, Math.max(0, -along / speed));
    distance(d.map((x, k) => x + t * u[k]));
  });
  const end = acceleration(next);
  for (const [i, body] of next.entries()) body.v = body.v.map((x, k) => finite(x + dt / 2 * end[i][k]));
  return next;
}

export function conserved(bodies) {
  validate(bodies);
  const momentum = [0, 0, 0], angular = [0, 0, 0];
  let energy = 0;
  for (const { m, r, v } of bodies) {
    energy += 0.5 * m * Math.hypot(...v) ** 2;
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3, l = (k + 2) % 3;
      momentum[k] = finite(momentum[k] + m * v[k]);
      angular[k] = finite(angular[k] + m * (r[j] * v[l] - r[l] * v[j]));
    }
  }
  pairs(bodies, (i, j, d, length) => { energy -= bodies[i].m * bodies[j].m / length; });
  return { momentum, angular, energy: finite(energy) };
}
