import { advance, conserved, initialBodies, limits } from "../models/n-body.js";
import { el } from "../ui.js";
import { equation, frac, math, pow, prose, sub, sum } from "../math.js";
import { orbitView } from "./orbit-view.js";

export const notes = { limits: [
  "孤立した質点系だけを扱います。点の大きさは描画用で、実天体の半径ではありません。潮汐・相対論・衝突後の運動は計算しません。",
  `重力は距離ゼロで特異になります。力を弱めてごまかすのではなく、更新中の直線移動で距離が ${limits.separation} 以下になると、その刻みを採用せず停止します。連続軌道の厳密な衝突判定ではありません。`,
  "速度ベルレ法は固定刻みの2次精度の積分法です。滑らかな軌道の同じ時刻で位置を比べると、刻みを半分にしたとき誤差はおよそ1/4になります。エネルギーは厳密には保存されず、近接時には特に誤差が増えます。",
  `最大${limits.bodies}体、軌跡は各${limits.trail}点、1回の初期化につき${limits.steps}ステップまで。再生は1フレーム最大8ステップとし、遅れを無制限に取り戻しません。`,
] };

function choose(label, options) {
  const select = el("select", {}, options.map(([value, text]) => el("option", { value, text })));
  return { select, label: el("label", { className: "filter" }, [label, select]) };
}

function dataTable(caption, headers) {
  const body = el("tbody");
  const table = el("table", {}, [
    el("caption", { text: caption }),
    el("thead", {}, [el("tr", {}, headers.map(text => el("th", { scope: "col", text })))]), body,
  ]);
  return { box: el("div", { className: "orbit-table" }, [table]), body };
}

function row(values) {
  return el("tr", {}, values.map((text, i) => i ? el("td", { text }) : el("th", { scope: "row", text })));
}

const vec = v => `(${v.map(x => x.toFixed(3)).join(", ")})`;
const p = text => el("p", { text });
const button = text => el("button", { type: "button", text });

export function mount(container) {
  const example = choose("初期条件", [["circular", "二体：等質量の円軌道"], ["elliptic", "二体：初速度を下げた楕円軌道"], ["triple", "三体：軌道面の外に質点を追加"]]);
  const timestep = choose("時間刻み Δt", [0.02, limits.minDt, 0.01, limits.maxDt].map(n => [n, String(n)]));
  const play = button("再生"), pause = button("停止"), step = button("1ステップ"), reset = button("初期化");
  const camera = button("視点を戻す"), status = el("p", { role: "status" }), clock = p("");
  const canvas = el("canvas", { width: 800, height: 440, tabindex: 0, className: "orbit-canvas",
    "aria-label": "質点の軌跡の3D投影", "aria-describedby": "orbit-help" });
  const coords = dataTable("質点の位置と初期条件（成分順は x, y, z）", ["質点", "質量 m", "初期位置", "初速度", "現在位置"]);
  const values = dataTable("系全体の保存量", ["量", "初期値", "現在値", "変化の大きさ"]);
  let bodies, start, base, current, trail, count, dt, frame = null, last, carry, ended;
  const view = orbitView(canvas, () => trail);
  const separation = () => [sub("r", "j"), " − ", sub("r", "i")];
  container.append(
    el("h2", { text: "1. 初速度を変えて比べる" }),
    prose("距離・質量・時間の基準を選び、重力定数 ", math("G = 1"), " とした無次元系です。表の位置・速度・時間・保存量もすべて無次元です。質点 ", math("i"), " の加速度は、ほかの質点から受ける寄与の和です。"),
    equation(sub("a", "i"), " = G", sum("j ≠ i"), frac([sub("m", "j"), "(", separation(), ")"], pow(["|", separation(), "|"], "3"))),
    p("円軌道では2体の距離は2、各質点の速さは0.5です。楕円軌道に切り替え、同じ位置から遅く出発すると2体がどう近づくか比べてください。条件や刻みを変えると時刻0に戻ります。"),
    el("div", { className: "filters" }, [example.label, timestep.label, play, pause, step, reset]), status,
    el("h2", { text: "2. 軌道を回して見る" }),
    el("p", { id: "orbit-help", text: "線は各質点の最近の軌跡、番号は表の質点に対応します。軸の交点は原点で、表示範囲は軌跡に合わせて変わります。図をドラッグ、または図にフォーカスして矢印キーで回転し、Homeキーで視点を戻せます。" }),
    view.available ? canvas : p("Canvas 2D を利用できません。下の表で位置と保存量を確認できます。"), camera, clock, coords.box,
    el("h2", { text: "3. 保存量を確かめる" }),
    prose("外力がないので、全運動量 ", math("P"), "、原点まわりの角運動量 ", math("L"), "、全エネルギー ", math("E"), "（運動エネルギーと重力位置エネルギーの和）は理論上一定です。"),
    equation("P = ", sum("i"), sub("m", "i"), sub("v", "i"), ", L = ", sum("i"), sub("r", "i"), " × ", sub("m", "i"), sub("v", "i")),
    p("右端は現在値と初期値の差の大きさで、0に近いほどよく保存されています。"), values.box,
  );
  camera.disabled = !view.available;
  function render() {
    clock.textContent = `時刻 t = ${(count * dt).toFixed(3)} ／ ${count} ステップ`;
    coords.body.replaceChildren(...bodies.map(({ m, r }, i) => row([i + 1, m, vec(start[i].r), vec(start[i].v), vec(r)])));
    values.body.replaceChildren(...[["全運動量 P", "momentum"], ["角運動量 L", "angular"]].map(([label, key]) =>
      row([label, vec(base[key]), vec(current[key]), Math.hypot(...current[key].map((x, i) => x - base[key][i])).toExponential(3)])),
    row(["全エネルギー E", base.energy.toFixed(8), current.energy.toFixed(8), Math.abs(current.energy - base.energy).toExponential(3)]));
    view.draw();
  }
  function stop(message) {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    play.disabled = step.disabled = ended;
    pause.disabled = true;
    status.textContent = message;
  }
  function initialize() {
    ended = false;
    stop("停止中：初期条件から始めます。");
    bodies = start = initialBodies(example.select.value);
    base = current = conserved(start);
    trail = [start.map(b => b.r)];
    dt = Number(timestep.select.value);
    count = 0;
    render();
  }
  function tick() {
    try {
      const next = advance(bodies, dt);
      current = conserved(next);
      bodies = next;
      trail.push(next.map(b => b.r));
      if (trail.length > limits.trail) trail.shift();
      if (++count === limits.steps) {
        ended = true;
        stop("計算上限に達しました。初期化すると再開できます。");
      }
    } catch (error) {
      ended = true;
      stop(`${error.message} 最後に計算できた状態を表示しています。初期化してやり直してください。`);
    }
  }
  function animate(now) {
    if (document.hidden) { stop("ページが非表示になったため停止しました。"); return; }
    carry = Math.min(8 * dt, carry + (now - last) / 1000);
    last = now;
    const steps = Math.floor(carry / dt);
    carry -= steps * dt;
    for (let i = 0; i < steps && !ended; i++) tick();
    if (steps) render();
    if (!ended) frame = requestAnimationFrame(animate);
  }
  play.addEventListener("click", () => {
    if (document.hidden || ended || frame !== null) return;
    play.disabled = step.disabled = true;
    pause.disabled = false;
    status.textContent = "再生中";
    last = performance.now(); carry = 0;
    frame = requestAnimationFrame(animate);
  });
  pause.addEventListener("click", () => stop("停止中"));
  step.addEventListener("click", () => { if (!document.hidden && !ended && frame === null) { tick(); render(); } });
  for (const control of [example, timestep]) control.select.addEventListener("change", initialize);
  reset.addEventListener("click", initialize);
  camera.addEventListener("click", view.reset);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame !== null) stop("ページが非表示になったため停止しました。");
  });
  initialize();
}
