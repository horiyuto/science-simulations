// 図・シミュレーションのページの登録。キーはテーマ一覧（curriculum/catalogue.json）のIDと一致させる。
// ここに登録したテーマだけを lesson.status = "implemented"（図あり）にできる（test/catalogue.test.mjs で検査）。
// 各モジュールは mount(container, unit) と notes.limits（前提と限界の説明）を公開する。
// notes.limitsHeading を持つモジュールは、前提と限界の見出しをその文言に置き換える。

const biology = { modulePath: "./biology.js", load: () => import("./biology.js") };

export const lessonRegistry = Object.freeze({
  "hs-bio-life": biology,
  "hs-bio-regulation": biology,
  "hs-bio-diversity": biology,
  "hs-bio-evolution": biology,
  "hs-bio-metabolism": biology,
  "hs-bio-expression": biology,
  "hs-bio-response": biology,
  "hs-bio-ecology": biology,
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
  "protein-synthesis": {
    modulePath: "./protein-synthesis.js",
    load: () => import("./protein-synthesis.js"),
  },
  "adv-double-pendulum": {
    modulePath: "./double-pendulum.js",
    load: () => import("./double-pendulum.js"),
  },
  "adv-hydrogen-orbitals": { modulePath: "./hydrogen.js", load: () => import("./hydrogen.js") },
  "adv-mandelbrot-julia": {
    modulePath: "./mandelbrot-julia/view.js",
    load: () => import("./mandelbrot-julia/view.js"),
  },
  "analytic-continuation": {
    modulePath: "./analytic-continuation/view.js",
    load: () => import("./analytic-continuation/view.js"),
  },
});

export function lessonRoute(unitId) {
  return `lesson.html?id=${encodeURIComponent(unitId)}`;
}
