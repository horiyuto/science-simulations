import { createGrid, defaults, limits, step, validateParameters } from "../models/reaction-diffusion.js";
import { el } from "../ui.js";
import { equation, frac, math, pow, prose, sub } from "../math.js";

const size = 64;
export const notes = { limits: [
  "u、v は無次元の濃度、長さと時間もモデル内の数値単位です。平面内の反応と拡散だけを扱い、流れ・温度・厚みは考えません。実物質の反応や実験条件を予測するものではありません。",
  "64 × 64 の正方格子で間隔は 1。左右・上下の端をそれぞれつなぐ周期境界です。端から出た模様は反対側に続きます。",
  "陽的な更新では、拡散係数の大きい方と時間刻みの積を 0.25 以下に制限します。反応項まで含む精度の保証ではありません。負または非有限の結果は補正せず停止します。",
  `1フレーム最大 ${limits.perFrame} ステップ、合計 ${limits.iterations} ステップまで。表示の速さは物理時間ではありません。模様ができることだけでは、線形のチューリング不安定性の証明にはなりません。`,
] };

function describe(values) {
  let min = Infinity, max = -Infinity, sum = 0;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
  }
  return `最小 ${min.toFixed(3)} ／ 最大 ${max.toFixed(3)} ／ 平均 ${(sum / values.length).toFixed(3)}`;
}

export function mount(container) {
  const panel = (title, ...children) => el("section", { className: "panel" }, [el("h2", { text: title }), ...children]);
  const p = text => el("p", { text });
  const fields = {};
  function number(key, label, value, min, max, increment = "any") {
    const input = el("input", { type: "number", value, min, max, step: increment, id: `rd-${key}` });
    fields[key] = input;
    return el("div", { className: "filter" }, [el("label", { for: input.id, text: label }), input]);
  }
  const controls = el("div", { className: "rd-fields" }, [
    number("du", "u の拡散係数 Dᵤ", defaults.du, 0, 0.3),
    number("dv", "v の拡散係数 Dᵥ", defaults.dv, 0, 0.3),
    number("feed", "供給率 F", defaults.feed, 0, 0.1),
    number("kill", "追加除去率 k", defaults.kill, 0, 0.1),
    number("dt", "時間刻み Δt", defaults.dt, 0.01, 1),
    number("seed", "初期配置の seed", 42, 0, limits.seed, 1),
  ]);
  const button = text => el("button", { type: "button", text });
  const play = button("再生"), pause = button("停止"), single = button("1ステップ"), reset = button("初期化");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const still = el("input", { type: "checkbox", id: "rd-still" });
  still.checked = motion.matches;
  const status = el("p", { role: "status" }), error = el("p", { role: "alert", className: "field-error" });
  const canvas = el("canvas", { width: size, height: size, role: "img", "aria-label": "成分 v の格子分布。明るいほど v が多い。数値要約は図の下。", className: "rd-grid" });
  const ctx = canvas.getContext("2d");
  const pixels = ctx?.createImageData(size, size);
  const clock = el("p"), uStats = el("p"), vStats = el("p");
  container.append(
    panel("1. 反応と拡散を読み解く",
      equation(frac("∂u", "∂t"), " = ", sub("D", "u"), pow("∇", "2"), "u − u", pow("v", "2"), " + F(1 − u)"),
      equation(frac("∂v", "∂t"), " = ", sub("D", "v"), pow("∇", "2"), "v + u", pow("v", "2"), " − (F + k)v"),
      prose("局所の反応 ", math("u", pow("v", "2")), " で u が減り、同じだけ v が増えます。供給項 ", math("F(1 − u)"), " は u を 1 に近づけ、", math("(F + k)v"), " は v を取り除きます。", math(sub("D", "u")), "、", math(sub("D", "v")), " は各成分の広がりやすさです。"),
      prose("各点の ", math(pow("∇", "2")), " は上下左右の値の和から中心値の4倍を引いて近似します。各成分の次の値は「現在値 + Δt × 式の右辺」。格子全体を同じ時刻の値から更新します。")),
    panel("2. 条件を決める",
      prose("背景は ", math("u = 1"), "、", math("v = 0"), "。seed で決まる6か所の小領域に ", math("u = 0.5"), "、", math("0.25 ≤ v ≤ 0.30"), " の乱れを置きます。値を変えたら「初期化」で適用します。同じ条件と seed なら何度でも再現できます。"),
      prose("拡散の安定条件は ", math("4 × max(", sub("D", "u"), ", ", sub("D", "v"), ") × Δt ≤ 1"), " です。"),
      controls, el("label", { className: "rd-still" }, [still, document.createTextNode(" 動きを減らす（1ステップずつ操作）")]),
      el("div", { className: "rd-actions" }, [reset, single, play, pause]), status, error),
    panel("3. 模様の広がりを比べる",
      p("再生して、明るい部分の縁がどこへ広がるか観察してください。seed を固定して k だけを変えると、同じステップで明るい領域の形や v の平均はどう変わるでしょうか。"),
      ctx ? canvas : p("Canvas を使用できないため、以下の格子値で変化を確認してください。"),
      prose("暗いほど v が少なく、明るいほど多い分布です。明るさの尺度 ", math(frac("v", "v + 0.2")), " は全時刻で共通です。"),
      clock, uStats, vStats),
  );
  let grid, params, frame = null, ready = false;
  function draw() {
    if (ctx) {
      for (let i = 0; i < grid.v.length; i++) {
        const light = grid.v[i] / (grid.v[i] + 0.2);
        pixels.data.set([12 + 240 * light, 28 + 215 * light, 50 + 126 * light, 255], i * 4);
      }
      ctx.putImageData(pixels, 0, 0);
    }
    clock.textContent = `ステップ ${grid.iteration} ／ モデル時刻 ${(grid.iteration * params.dt).toFixed(2)}`;
    uStats.textContent = `u：${describe(grid.u)}`;
    vStats.textContent = `v：${describe(grid.v)}`;
  }
  function buttons() {
    play.disabled = !ready || still.checked || frame !== null;
    pause.disabled = frame === null;
    single.disabled = !ready || frame !== null;
  }
  function stop(message) {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    status.textContent = message;
    buttons();
  }
  function fail(e) {
    ready = false;
    error.textContent = e.message;
    stop("停止中。条件を確認して初期化してください。");
  }
  function initialize() {
    stop("停止中");
    try {
      const inputs = Object.fromEntries(Object.keys(defaults).map(key => [key, fields[key].valueAsNumber]));
      validateParameters(inputs);
      grid = createGrid(size, fields.seed.valueAsNumber);
      params = inputs;
      error.textContent = "";
      ready = true;
      draw();
      buttons();
    } catch (e) { fail(e); }
  }
  function advance(count) {
    try {
      for (let i = 0; i < count && grid.iteration < limits.iterations; i++) grid = step(grid, params);
      draw();
      if (grid.iteration === limits.iterations) {
        ready = false;
        stop("反復上限に達しました。初期化すると再開できます。");
      }
    } catch (e) { draw(); fail(e); }
  }
  function tick() {
    if (document.hidden) return stop("非表示のため停止しました。");
    advance(limits.perFrame);
    if (ready) frame = requestAnimationFrame(tick);
  }
  play.addEventListener("click", () => {
    if (document.hidden || play.disabled) return;
    frame = requestAnimationFrame(tick);
    status.textContent = "再生中";
    buttons();
  });
  pause.addEventListener("click", () => stop("停止中"));
  single.addEventListener("click", () => { if (!document.hidden) advance(1); });
  reset.addEventListener("click", initialize);
  controls.addEventListener("input", () => {
    ready = false;
    error.textContent = "";
    stop("条件が変更されました。「初期化」で適用してください。");
  });
  still.addEventListener("change", () => stop("停止中"));
  motion.addEventListener("change", () => { still.checked = motion.matches; stop("停止中"); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && frame !== null) stop("非表示のため停止しました。");
  });
  initialize();
}
