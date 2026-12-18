// 実装済み教材の登録。キーは学習カタログの単元IDと一致させる。
// ここに登録した教材だけをカタログで lesson.status = "implemented" にできる（test/catalogue.test.mjs で検査）。
// 各モジュールは mount(container) と notes.limits（前提と限界の説明）を公開する。

export const lessonRegistry = Object.freeze({
  "adv-game-of-life": {
    modulePath: "./game-of-life/view.js",
    load: () => import("./game-of-life/view.js"),
  },
  "adv-lorenz-attractor": { modulePath: "./lorenz.js", load: () => import("./lorenz.js") },
  "adv-n-body-gravity": { modulePath: "./n-body.js", load: () => import("./n-body.js") },
  "adv-rigid-body-rotation": {
    modulePath: "./rigid-body.js",
    load: () => import("./rigid-body.js"),
  },
  "adv-membrane-vibration": { modulePath: "./membrane.js", load: () => import("./membrane.js") },
  "adv-reaction-diffusion": {
    modulePath: "./reaction-diffusion.js",
    load: () => import("./reaction-diffusion.js"),
  },
  "adv-ising-model": { modulePath: "./ising.js", load: () => import("./ising.js") },
  "adv-double-pendulum": {
    modulePath: "./double-pendulum.js",
    load: () => import("./double-pendulum.js"),
  },
  "adv-hydrogen-orbitals": { modulePath: "./hydrogen.js", load: () => import("./hydrogen.js") },
  "adv-mandelbrot-julia": {
    modulePath: "./mandelbrot-julia/view.js",
    load: () => import("./mandelbrot-julia/view.js"),
  },
  "adv-analytic-continuation": {
    modulePath: "./analytic-continuation/view.js",
    load: () => import("./analytic-continuation/view.js"),
  },
});

export function lessonRoute(unitId) {
  return `lesson.html?id=${encodeURIComponent(unitId)}`;
}
