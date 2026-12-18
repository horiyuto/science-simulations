import { DEFAULTS, createRun, ranges } from "../models/lorenz.js";
import { el } from "../ui.js";
import { equation, frac, math, prose } from "../math.js";
import { drawDistance, drawOrbit } from "./lorenz-plot.js";

const FRAME_STEPS = 8;
export const notes = { limits: [
  "座標・パラメータ・時間は無次元です。これは大気の実測値や天気予報ではありません。パラメータや初期値によってはカオスにならず、平衡点に近づきます。",
  "固定刻みの4次ルンゲ＝クッタ法（RK4）による近似数値解です。滑らかな解では同じ有限時刻の離散化誤差はおおむね刻み幅の4乗に比例します。丸め誤差もあり、カオスでは小さな誤差が増幅されるため、長時間の各点の一致は保証できません。",
  `入力範囲は計算・描画のための制約で、物理法則の境界ではありません。各軌道は初期点込みで最大4001点、終了時刻は最大80、再生時は1フレームにつき各軌道最大${FRAME_STEPS}ステップです。`,
] };

const labels = { sigma: "σ", rho: "ρ", beta: "β", x: "初期 x", y: "初期 y", z: "初期 z", dt: "刻み幅 Δt", steps: "ステップ数 N" };
const paragraph = (text) => el("p", { text });
const button = (text) => el("button", { type: "button", text });

export function mount(container) {
  const fields = el("div", { className: "lorenz-fields" });
  const inputs = {};
  for (const [key, label] of Object.entries(labels)) {
    const [min, max] = ranges[key];
    inputs[key] = el("input", { type: "number", min, max, step: key === "steps" ? 1 : "any", value: DEFAULTS[key] });
    fields.append(el("label", { text: `${label}（${min} ～ ${max}）` }, [inputs[key]]));
  }
  const apply = button("入力値で初期化"), play = button("再生"), pause = button("停止"), step = button("1ステップ");
  const status = el("p", { role: "status" });
  const error = el("p", { className: "field-error", role: "alert" });
  const orbit = el("canvas", { width: 720, height: 440, tabindex: 0, "aria-label": "軌道の視点操作", "aria-describedby": "lorenz-help" });
  const distancePlot = el("canvas", { width: 720, height: 125, role: "img", "aria-label": "時刻と2点間の距離のグラフ" });
  const viewReset = button("視点を戻す");
  const angle = paragraph(""), coords = paragraph(""), separation = paragraph("");
  container.append(
    el("section", { className: "panel" }, [
      el("h2", { text: "1. 同じ式で、少し違う場所から出発する" }),
      equation(frac("dx", "dt"), " = σ(y − x)"),
      equation(frac("dy", "dt"), " = x(ρ − z) − y"),
      equation(frac("dz", "dt"), " = xy − βz"),
      prose("標準設定は ", math("σ = 10"), "、", math("ρ = 28"), "、", math("β = ", frac("8", "3")),
        "。軌道Aは (1, 1, 1) から、Bは ", math("x"), " だけ 0.001 大きい位置から出発します。初めは重なって見える2点が、いつ、どのくらい離れるか予想してみましょう。"),
    ]),
    el("section", { className: "panel" }, [
      el("h2", { text: "2. 計算条件を選ぶ" }),
      prose("変更後は「入力値で初期化」を押してください。どちらの軌道も ", math("t = 0"), " から ", math("Δt"), " ずつ進み、", math("t = N × Δt"), " で停止します。"),
      fields, el("div", { className: "lorenz-actions" }, [apply, play, pause, step]), error, status,
    ]),
    el("section", { className: "panel lorenz-plots" }, [
      el("h2", { text: "3. 軌道と距離を読む" }),
      el("p", { id: "lorenz-help", text: "実線・丸がA、破線・四角がBの現在点です。原点から正の x・y・z 軸を引き、奥行きによる遠近を付けずに正射影しています。図をドラッグするか、Tabで図に移動して矢印キーで回転してください。" }),
      orbit, angle, viewReset, coords,
      el("h3", { text: "時刻 t と2点間の距離" }),
      paragraph("横軸は開始から終了までの時間、縦軸は3次元空間での直線距離です。縦軸と軌道図の縮尺は自動で広がります。投影上で軌道が交差しても、同じ座標とは限りません。"),
      distancePlot, separation,
      prose(math("ρ"), " を 0.5 にして標準設定と比べると、軌道の形や距離の変化はどう違いますか？"),
    ]),
  );
  if (!orbit.getContext("2d")) orbit.before(paragraph("Canvasを利用できないため、図の代わりに下の数値を確認してください。"));

  let settings, run, samples, radius, maxDistance;
  let yaw = 32, pitch = 16, frame = null, dirty = false;
  function record() {
    const { a, b } = run;
    const distance = Math.hypot(...a.map((v, i) => v - b[i]));
    samples.push({ a, b, distance });
    maxDistance = Math.max(maxDistance, distance);
    for (const [x, y, z] of [a, b]) radius = Math.max(radius, Math.hypot(x, y, z - 20));
  }
  function drawView() {
    drawOrbit(orbit, samples, yaw, pitch, radius);
    angle.textContent = `視点：方位 ${yaw.toFixed(0)}°、仰角 ${pitch.toFixed(0)}°`;
  }
  function render() {
    drawView();
    drawDistance(distancePlot, samples, settings.steps, settings.dt, maxDistance);
    const xyz = (p) => p.map((v) => v.toFixed(4)).join(", ");
    coords.textContent = `時刻 t=${run.time.toFixed(4)} ／ ${(settings.steps * settings.dt).toFixed(4)}　座標 (x, y, z)：A (${xyz(run.a)})、B (${xyz(run.b)})`;
    separation.textContent = `現在の距離 ${samples.at(-1).distance.toPrecision(5)}（開始時 0.001）`;
  }
  function controls() {
    play.disabled = step.disabled = dirty || run.done || frame !== null;
    pause.disabled = frame === null;
    status.textContent = dirty ? "入力が変更されました。初期化して反映してください。" :
      run.done ? "終了時刻に達しました。" : frame === null ? "停止中" : "再生中";
  }
  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    controls();
  }
  function reset() {
    const next = Object.fromEntries(Object.entries(inputs).map(([k, input]) => [k, input.valueAsNumber]));
    try {
      run = createRun(next);
    } catch (e) {
      dirty = true;
      stop();
      error.textContent = e.message;
      return;
    }
    settings = next;
    dirty = false;
    samples = [];
    radius = 30;
    maxDistance = 0.001;
    error.textContent = "";
    stop();
    record();
    render();
  }
  function advance(count) {
    try {
      for (let i = 0; i < count && !run.done; i++) {
        run.step();
        record();
      }
    } catch (e) {
      dirty = true;
      error.textContent = e.message;
      stop();
    }
    render();
    if (run.done) stop();
  }
  play.addEventListener("click", () => {
    if (document.hidden || frame !== null) return;
    let last = performance.now(), budget = 0;
    function tick(now) {
      if (document.hidden) return stop();
      // 遅れを一括計算せず、壁時計1秒あたり最大240ステップを目安に進める。
      budget = Math.min(FRAME_STEPS, budget + Math.max(0, now - last) * 0.24);
      last = now;
      const count = Math.floor(budget);
      budget -= count;
      if (count) advance(count);
      if (frame !== null) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    controls();
  });
  fields.addEventListener("input", () => { dirty = true; error.textContent = ""; stop(); });
  apply.addEventListener("click", reset);
  pause.addEventListener("click", stop);
  step.addEventListener("click", () => { if (!document.hidden) advance(1); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);

  function rotate(dx, dy) {
    yaw = (yaw + dx) % 360;
    pitch = Math.max(-90, Math.min(90, pitch + dy));
    drawView();
  }
  let drag = null;
  orbit.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    orbit.setPointerCapture(e.pointerId);
  });
  orbit.addEventListener("pointermove", (e) => {
    if (drag?.id !== e.pointerId) return;
    rotate((e.clientX - drag.x) / 2, (drag.y - e.clientY) / 2);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  orbit.addEventListener("lostpointercapture", () => { drag = null; });
  orbit.addEventListener("keydown", (e) => {
    const turn = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
    if (turn) { e.preventDefault(); rotate(...turn); }
  });
  viewReset.addEventListener("click", () => { yaw = 32; pitch = 16; drawView(); });
  reset();
}
