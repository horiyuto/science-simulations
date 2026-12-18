import { el } from "../ui.js";
import { equation, frac, math, pow, prose, root, sub } from "../math.js";
import { MAX_MODE, MAX_DT, advancePhase, frequency, interiorNodes } from "./membrane-model.js";
import { makeSurface } from "./membrane-surface.js";

export const notes = { limits: [
  "一様・等方な正方形膜の四辺を固定し、微小な横振動だけを扱います。波速は一定で、減衰・外力・複数モードの重ね合わせは含めません。",
  "高さは振幅 A で規格化し、見やすく拡大しています。曲面は解析解を 24 × 24 の格子面で近似した表示です。番号の上限は表示上の制限で、物理的な上限ではありません。",
  "金属板のクラドニ図形は板の曲げ振動によるもので、境界条件も支配方程式もこの膜とは異なります。節線の模様が似ていても同じ現象ではありません。",
] };

export function mount(container) {
  const text = (tag, value) => el(tag, { text: value });
  const modeSelect = () => el("select", {}, Array.from({ length: MAX_MODE }, (_, i) => text("option", String(i + 1))));
  const mInput = modeSelect(), nInput = modeSelect();
  const button = (label) => el("button", { type: "button", text: label });
  const play = button("再生"), pause = button("停止"), step = button("1 ステップ"), reset = button("初期化");
  const camera = button("視点リセット");
  const canvas = el("canvas", { className: "membrane-plot", width: 640, height: 384, tabindex: 0,
    role: "img", "aria-label": "正方形膜の変位曲面", "aria-describedby": "membrane-guide membrane-summary" });
  const ctx = canvas.getContext("2d");
  const summary = el("p", { id: "membrane-summary" }), clock = el("p");
  const motionHint = el("p"), error = el("p", { className: "field-error", role: "alert" });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const second = variable => frac([pow("∂", "2"), "u"], ["∂", pow(variable, "2")]);

  container.append(
    text("h2", "1. 固定した膜の波動方程式"),
    prose("一辺 ", math("L = 1"), " m、波速 ", math("c = 1"), " m/s の一様・等方な膜を考えます。変位 ", math("u"), " は次の波動方程式を満たし、四辺では常に ", math("u = 0"), " です。"),
    equation(second("t"), " = ", pow("c", "2"), "(", second("x"), " + ", second("y"), ")"),
    prose("モード番号 ", math("m, n"), " を選ぶと、固有関数と振動周波数が決まります。"),
    equation(sub("φ", "mn"), " = sin(", frac("mπx", "L"), ") sin(", frac("nπy", "L"), ")"),
    equation(sub("f", "mn"), " = ", frac("c", "2L"), root(pow("m", "2"), " + ", pow("n", "2"))),
    prose("振幅 ", math("A"), " から静かに離すと、変位は次のように変わります。"),
    equation(frac("u", "A"), " = ", sub("φ", "mn"), " cos(2π", sub("f", "mn"), "t)"),
    text("h2", "2. モードを選んで振動を観察"),
    el("div", { className: "filters" }, [
      el("label", { className: "filter" }, ["x 方向の番号 m", mInput]),
      el("label", { className: "filter" }, ["y 方向の番号 n", nInput]), play, pause, step, reset,
    ]),
    motionHint, error, canvas,
    el("p", { id: "membrane-guide", text: ctx
      ? "曲面をドラッグするか、曲面にフォーカスして矢印キーで回転します。実線の外枠は固定端、破線は内部の節線です。WebGL は使いません。"
      : "Canvas 2D を利用できないため、曲面の代わりに下の数値と節線の説明を表示します。" }),
    camera, summary, clock,
    text("h2", "3. 確かめる問い"),
    text("p", "山が谷に変わるとき、節線は移動するでしょうか。(1, 2) と (2, 1) を比べ、模様の向きと周波数のどちらが変わるか確かめましょう。"),
  );
  canvas.hidden = camera.hidden = !ctx;
  let m, n, surface, phase, yaw, tilt;
  let frame = null, previous = null;
  function draw() {
    if (!surface) return;
    const amplitude = Math.cos(2 * Math.PI * phase);
    if (ctx) surface(ctx, amplitude, yaw, tilt);
    clock.textContent = `位相 ${phase.toFixed(3)} 周 ／ 振幅の時間係数 ${amplitude.toFixed(3)}（開始時は +1）`;
  }
  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = null;
    play.disabled = reduced.matches || !surface;
    pause.disabled = true;
    step.disabled = !surface;
  }
  function selectMode() {
    stop();
    try {
      m = Number(mInput.value);
      n = Number(nInput.value);
      surface = makeSurface(m, n);
      phase = 0;
      step.disabled = false;
      play.disabled = reduced.matches;
      const describe = (axis, k) => {
        const nodes = interiorNodes(k);
        if (!nodes.length) return [`${axis} 方向の内部節線なし`];
        const positions = nodes.map((_, i) => [i ? ", " : "", frac(String(i + 1), String(k))]);
        return [math(frac(axis, "L"), " = ", positions), `（${nodes.length} 本）`];
      };
      summary.replaceChildren(`モード (${m}, ${n}) ／ 周波数 ${frequency(m, n).toFixed(3)} Hz。内部節線：`,
        ...describe("x", m), "、", ...describe("y", n), "。四辺と内部節線の変位は常に 0 です。");
      error.textContent = "";
      draw();
    } catch (e) {
      surface = null;
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      summary.textContent = clock.textContent = "";
      error.textContent = e.message;
      play.disabled = step.disabled = true;
    }
  }
  function resetView() { yaw = -0.62; tilt = 0.64; }
  function initialize() {
    mInput.value = "2";
    nInput.value = "1";
    resetView();
    selectMode();
  }
  function tick(now) {
    if (document.hidden || reduced.matches) return stop();
    // 遅いフレームの埋め合わせはしない。経過時間のうち最大 0.05 秒だけ進める。
    if (previous !== null) phase = advancePhase(phase, Math.min(MAX_DT, (now - previous) / 1000), m, n);
    previous = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  play.onclick = () => {
    if (frame !== null || document.hidden || reduced.matches) return;
    play.disabled = step.disabled = true;
    pause.disabled = false;
    frame = requestAnimationFrame(tick);
  };
  pause.onclick = stop;
  step.onclick = () => { phase = advancePhase(phase, MAX_DT, m, n); draw(); };
  reset.onclick = initialize;
  camera.onclick = () => { resetView(); draw(); };
  mInput.onchange = nInput.onchange = selectMode;
  function rotate(dx, dy) {
    yaw = (yaw + dx) % (2 * Math.PI);
    tilt = Math.min(1.0, Math.max(0.18, tilt + dy));
    draw();
  }
  canvas.onkeydown = (event) => {
    const delta = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[event.key];
    if (delta) { event.preventDefault(); rotate(...delta); }
  };
  let drag = null;
  canvas.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = [event.clientX, event.clientY];
  };
  canvas.onpointermove = (event) => {
    if (!drag || !canvas.hasPointerCapture(event.pointerId)) return;
    rotate((event.clientX - drag[0]) / 100, (drag[1] - event.clientY) / 100);
    drag = [event.clientX, event.clientY];
  };
  canvas.onlostpointercapture = () => { drag = null; };
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);
  function motionChanged() {
    stop();
    motionHint.textContent = reduced.matches
      ? "動きを減らす設定のため連続再生は停止しています。1 ステップで 0.05 秒ずつ進められます。"
      : "初期状態は停止です。1 ステップは 0.05 秒。番号を変えると開始位相に戻ります。";
  }
  reduced.addEventListener("change", motionChanged);
  motionChanged();
  initialize();
}
