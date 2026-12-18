import { el } from "../ui.js";
import { equation, frac, indexedPower, math, pow, prose, root, sub, sum } from "../math.js";
import { bodyAxes, createRotation, DT } from "./rigid-body-model.js";
import { drawBox } from "./rigid-body-view.js";

export const notes = { limits: [
  "一様で変形しない箱を重心のまわりで回す。外力トルクはゼロとし、空気抵抗・衝突・並進は扱わない。箱は平行投影で、座標軸の長さは模式的。",
  "角速度と姿勢を4次のルンゲ＝クッタ法（固定刻み 1/240 s）で同時に積分する。姿勢は毎ステップ長さ1に戻す四元数で表す。正規化は回転の表現を保つためで、エネルギーや角運動量の保存を強制するものではない。",
  "表示は丸め値。数値解には離散化誤差と丸め誤差があり、長時間の厳密な保存は保証しない。再生が遅れたときは1フレーム最大24刻みに制限し、遅れを追いかけない。",
] };

const text = (tag, value) => el(tag, { text: value });
const axisNames = ["e₁", "e₂", "e₃"];
const formatVector = v => `(${v.map(n => n.toFixed(3)).join(", ")})`;

export function mount(container) {
  const section = el("section", { className: "panel rotation" });
  const controls = el("div", { className: "rotation-controls" });
  function choice(label, options, initial) {
    const select = el("select", {}, options.map(([value, name]) => el("option", { value, text: name })));
    select.value = initial;
    controls.append(el("label", {}, [text("span", label), select]));
    select.addEventListener("change", reset);
    return select;
  }
  const length = choice("箱の辺 a × b × c（m）", [["3", "3 × 2 × 1"], ["4", "4 × 2 × 1"]], "3");
  const axis = choice("回す主軸", [["0", "最小 e₁"], ["1", "中間 e₂"], ["2", "最大 e₃"]], "1");
  const offset = choice("横向きの摂動（rad/s）", [["0", "0（主軸に一致）"], ["0.08", "0.08（2%）"]], "0.08");
  const actions = el("div", { className: "rotation-controls" });
  function button(label, fn) {
    const btn = el("button", { type: "button", text: label });
    btn.addEventListener("click", fn);
    actions.append(btn);
    return btn;
  }
  const canvas = el("canvas", { width: 640, height: 360, tabindex: 0, role: "img",
    "aria-label": "回転する箱と主慣性軸。図にフォーカスして矢印キーで視点を回せます。", "aria-describedby": "rotation-summary" });
  const ctx = canvas.getContext("2d");
  const initial = text("p", "");
  const stats = text("p", "");
  const summary = el("p", { id: "rotation-summary" });
  const camera = { yaw: -0.62, pitch: 0.40 };
  let yaw = camera.yaw, pitch = camera.pitch;
  let model, lengths, baseline, running = false, frame, last, carry;
  function render() {
    const s = model.snapshot(), axes = bodyAxes(s.q), n = Number(axis.value);
    if (ctx) drawBox(ctx, axes, lengths, yaw, pitch);
    stats.textContent = `t = ${s.time.toFixed(2)} s ｜ T = ${s.energy.toFixed(5)} J（初期差 ${(s.energy-baseline.energy).toExponential(1)} J）｜ |L| = ${s.momentumNorm.toFixed(5)} kg·m²/s（初期差 ${(s.momentumNorm-baseline.momentumNorm).toExponential(1)} kg·m²/s）`;
    const cos = axes[n][n];
    summary.textContent = `物体系の ω = ${formatVector(s.omega)} rad/s。空間系で見た ${axisNames[n]} の方向は ${formatVector(axes[n])}。初期方向との内積は ${cos.toFixed(3)}（${cos < 0 ? "初期と反対側" : "初期と同じ側"}）。`;
  }
  function stop() {
    running = false;
    cancelAnimationFrame(frame);
    play.disabled = reduced.checked;
    pause.disabled = true;
    step.disabled = false;
  }
  function tick(now) {
    if (!running || document.hidden) { stop(); return; }
    if (last !== null) carry += Math.min((now-last)/1000, 24*DT);
    last = now;
    const steps = Math.min(24, Math.floor(carry/DT));
    if (steps) {
      model.advance(steps);
      carry -= steps*DT;
      render();
    }
    frame = requestAnimationFrame(tick);
  }
  const play = button("再生", () => {
    if (running || document.hidden || reduced.checked) return;
    running = true;
    last = null; carry = 0;
    play.disabled = step.disabled = true;
    pause.disabled = false;
    frame = requestAnimationFrame(tick);
  });
  const pause = button("停止", stop);
  const step = button("ステップ（0.1 s）", () => { model.advance(24); render(); });
  button("初期化", reset);
  button("視点リセット", () => { yaw = camera.yaw; pitch = camera.pitch; render(); });
  function reset() {
    stop();
    const n = Number(axis.value);
    lengths = [Number(length.value), 2, 1];
    const moments = lengths.map((_, i) => lengths[(i+1)%3]**2 + lengths[(i+2)%3]**2); // m/12 = 1 kg
    const omega = [0, 0, 0];
    omega[n] = 4;
    omega[(n+1)%3] = Number(offset.value);
    model = createRotation(moments, omega);
    baseline = model.snapshot();
    initial.textContent = `I = (${moments.join(", ")}) kg·m²、初期 ω = ${formatVector(omega)} rad/s。初期姿勢では e₁, e₂, e₃ が空間に固定した X, Y, Z と一致する。`;
    render();
  }
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = el("input", { type: "checkbox" });
  reduced.checked = media.matches;
  reduced.addEventListener("change", stop);
  media.addEventListener("change", () => { reduced.checked = media.matches; stop(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);

  function orbit(dx, dy) {
    yaw += dx;
    pitch = Math.max(-1.5, Math.min(1.5, pitch + dy));
    render();
  }
  canvas.addEventListener("keydown", e => {
    const delta = { ArrowLeft: [-0.12,0], ArrowRight: [0.12,0], ArrowUp: [0,0.12], ArrowDown: [0,-0.12] }[e.key];
    if (delta) { e.preventDefault(); orbit(...delta); }
  });
  let drag;
  canvas.addEventListener("pointerdown", e => {
    if (drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    orbit((e.clientX-drag.x)*0.01, (drag.y-e.clientY)*0.01);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });

  section.append(text("h2", "1. どの軸が裏返るか"), text("p", "わずかに主軸からずらして回したとき、どの軸が元と反対を向くだろう？　最小・中間・最大を切り替えて比べよう。条件を変えると時刻は0に戻る。"),
    controls, initial, text("h2", "2. 箱と座標軸"), actions,
    el("label", {}, [reduced, document.createTextNode(" 動きを減らす（ステップのみ）")]),
    ctx ? canvas : text("p", "Canvas 2D を利用できません。以下の角速度・軸の方向と保存量で比較できます。"),
    text("p", "中央は箱に固定した主軸、左下は空間の基準軸。ドラッグまたは図にフォーカスして矢印キーで視点を変更できます。WebGLは不要です。"),
    stats, summary, text("h2", "3. 式で読み解く"),
    prose("主軸は重心での慣性テンソルの固有方向。各軸からの距離を ", math(sub("r", "⊥")), " とすると、主慣性モーメント（kg·m²）は次の積分で定まる。右の式は質量 12 kg の一様な箱の例。"),
    equation(sub("I", "i"), " = ∫", indexedPower("r", "⊥", "2"), " dm, ", sub("I", "1"), " = ", frac(["m(", pow("b", "2"), " + ", pow("c", "2"), ")"], "12")),
    prose(math(sub("I", "2"), ", ", sub("I", "3")), " は辺 a, b, c を巡回して求める。外力トルクがないと、空間系で角運動量 L は一定。物体系では ", math(sub("L", "i"), " = ", sub("I", "i"), sub("ω", "i")), " で、次のオイラー方程式が成り立つ。"),
    equation(sub("I", "1"), frac(["d", sub("ω", "1")], "dt"), " = (", sub("I", "2"), " − ", sub("I", "3"), ")", sub("ω", "2"), sub("ω", "3")),
    prose("残りの2式は添字を ", math("1 → 2 → 3 → 1"), " と入れ替える。回転エネルギーと角運動量の大きさはともに保存される。"),
    equation("T = ", frac("1", "2"), sum("i"), sub("I", "i"), indexedPower("ω", "i", "2"), ", |L| = ", root(sum("i"), pow(["(", sub("I", "i"), sub("ω", "i"), ")"], "2"))),
    prose("摂動ゼロならどの主軸でも回り続ける。", math(sub("I", "1"), " < ", sub("I", "2"), " < ", sub("I", "3")), " の中間軸だけは、小さな横向き成分が成長する。反転するのは空間の L ではなく箱の向き。初期方向との内積が +1 から −1 近くに変わるかに注目しよう。"));
  container.append(section);
  reset();
}
