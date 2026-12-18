import { el } from "../ui.js";
import { equation, frac, indexedPower, math, pow, prose, sub } from "../math.js";
import { energy, gravity, initialStates, integrate, maxSteps, positions, ranges } from "../models/double-pendulum.js";

const trailLimit = 300;
export const notes = { limits: [
  "平面内の質点と質量のない剛体棒を仮定し、支点を固定する。重力は一様で、摩擦・空気抵抗はない。質点の図形は識別用で、大きさは質量を表さない。",
  "固定刻みの4次ルンゲ・クッタ法は全エネルギーを厳密には保存しない。刻みを半分にして同じ時刻の結果を比較しよう。エネルギーのずれが小さくても、長時間の軌跡が正確とは限らない。",
  `1回の初期化につき各系 ${maxSteps} ステップで停止する。再生では経過時間に応じて固定刻みを進め、重いフレームでは遅れを最大0.05秒分だけ取り込む。`,
  "どの初期条件でもカオスになるわけではない。θ₁ = 120°、θ₂ = 90°（ほかは既定値）では運動が規則的で、30秒たってもAとBの先端の差は5 cm未満にとどまる。既定の θ₁ = θ₂ = 120° では約7秒で50 cmを超える。ずれの成長率（リアプノフ指数）はこの教材では計算しない。",
] };

export const defaults = Object.freeze({ a: 120, b: 120, offset: 0.1, m1: 1, m2: 1, l1: 1, l2: 1, dt: 0.01 });

function svg(tag, attrs) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function createPlot() {
  const plot = svg("svg", { viewBox: "-110 -110 220 220", class: "pendulum-plot", role: "img", "aria-label": "共通の支点から見た二重振り子A・Bと先端の軌跡。現在値は図の下に表示。" });
  const layers = [false, true].map(comparison => {
    const color = comparison ? "#a34705" : "#12649b";
    const style = { fill: "none", stroke: color, "stroke-dasharray": comparison ? "3 2" : "none" };
    const trail = svg("polyline", { ...style, "stroke-width": 0.8 });
    const rod = svg("polyline", { ...style, "stroke-width": 1.8 });
    const bobs = [0, 1].map(() => svg("circle", { r: comparison ? 3 : 2, stroke: color, fill: comparison ? "none" : color }));
    return { trail, rod, bobs };
  });
  plot.append(...layers.map(layer => layer.trail));
  for (const { rod, bobs } of layers) plot.append(rod, ...bobs);
  plot.append(svg("circle", { cx: 0, cy: 0, r: 1.8, fill: "#263746" }));
  return { plot, layers };
}

const paragraph = text => el("p", { text });
function equations() {
  const m = i => sub("m", i);
  const length = i => sub("ℓ", i);
  const speed = i => sub("ω", i);
  const acceleration = i => sub("α", i);
  const angle = i => sub("θ", i);
  const position = i => math("(", length(i), " sin ", angle(i), ", ", length(i), " cos ", angle(i), ")");
  return el("details", { className: "panel" }, [
    el("summary", { text: "3. 運動方程式とエネルギーを確かめる" }),
    prose("上の棒を1、下の棒を2とする。どちらも鉛直下向きから右向きに測った絶対角 ", math(angle("i")), " で、第2角は棒同士の角度ではない。計算では角度を rad に換算する。"),
    equation(speed("i"), " = ", frac(["d", angle("i")], "dt"), ", ", acceleration("i"), " = ", frac(["d", speed("i")], "dt")),
    prose(math("M = ", m("1"), " + ", m("2")), "、", math("Δ = ", angle("1"), " − ", angle("2")), " とおく。支点を原点、下向きを y 正とすると、第1質点の位置は ", position("1"), "。第2質点の位置はこれに ", position("2"), " を加えたもの。各位置の時間微分から運動エネルギーを求め、支点の高さを基準に位置エネルギーを定める。"),
    equation("T = ", frac(["M", indexedPower("ℓ", "1", "2"), indexedPower("ω", "1", "2"), " + ", m("2"), indexedPower("ℓ", "2", "2"), indexedPower("ω", "2", "2")], "2"),
      " + ", m("2"), length("1"), length("2"), speed("1"), speed("2"), " cos Δ"),
    equation("V = −g(M", length("1"), " cos ", angle("1"), " + ", m("2"), length("2"), " cos ", angle("2"), ")"),
    prose("摩擦がなければ ", math("E = T + V"), " は各系で一定。表示する ", math("ΔE"), " はその系の ", math("E(t) − E(0)"), "。"),
    prose(math("L = T − V"), " を次の式に代入し、棒の長さなどの共通因子を除くと、下の2式を得る。"),
    equation(frac("d", "dt"), "(", frac("∂L", ["∂", speed("i")]), ") = ", frac("∂L", ["∂", angle("i")])),
    equation("M", length("1"), acceleration("1"), " + ", m("2"), length("2"), " cos Δ · ", acceleration("2"),
      " = −Mg sin ", angle("1"), " − ", m("2"), length("2"), indexedPower("ω", "2", "2"), " sin Δ"),
    equation(length("1"), " cos Δ · ", acceleration("1"), " + ", length("2"), acceleration("2"),
      " = −g sin ", angle("2"), " + ", length("1"), indexedPower("ω", "1", "2"), " sin Δ"),
    prose("この連立方程式を各状態で解き、AとBを互いの力を及ぼさない別々の系として積分する。行列式は ", math(length("1"), length("2"), "(", m("1"), " + ", m("2"), pow("sin", "2"), " Δ)"), " で、正の質量・長さならゼロにならない。"),
  ]);
}

export function mount(container) {
  const controls = el("div", { className: "pendulum-fields" });
  const fields = {};
  for (const [key, label, range, value] of [
    ["a", "第1初期角 θ₁ (°)", ranges.angle], ["b", "第2初期角 θ₂ (°)", ranges.angle],
    ["offset", "Bの第2角に足す角度 (°)", ranges.offset],
    ["m1", "第1質量 m₁ (kg)", ranges.mass], ["m2", "第2質量 m₂ (kg)", ranges.mass],
    ["l1", "第1長さ ℓ₁ (m)", ranges.length], ["l2", "第2長さ ℓ₂ (m)", ranges.length],
    ["dt", "時間刻み Δt (s)", ranges.dt],
  ].map(([key, label, range]) => [key, label, range, defaults[key]])) {
    fields[key] = el("input", { type: "number", min: range[0], max: range[1], step: "any", required: "", value });
    controls.append(el("label", {}, [document.createTextNode(`${label}：${range.join(" ～ ")}`), fields[key]]));
  }
  const buttons = ["再生", "停止", "1ステップ", "初期化"].map(text => el("button", { type: "button", text }));
  const [play, pause, step, reset] = buttons;
  const status = el("p", { role: "status" }), error = el("p", { role: "alert", className: "field-error" });
  const { plot, layers } = createPlot();
  const summary = el("div", { "aria-label": "現在値", role: "group" });
  container.append(el("section", { className: "panel" }, [
    el("h2", { text: "1. 初期条件を決める" }),
    paragraph(`初期角速度はすべて 0 rad/s、重力加速度 g = ${gravity} m/s²。Bだけ第2角を少しずらす。条件の変更で両系は時刻0に戻る。`),
    controls,
  ]), el("section", { className: "panel" }, [
    el("h2", { text: "2. 先端が離れるまでを観察する" }),
    paragraph("Aは青の実線と塗り丸、Bは茶の破線と白抜き丸。最初の角度差を0にした場合と比べて、先端間の距離はいつから変わるだろう？"),
    el("div", { className: "pendulum-buttons" }, buttons), status, error, plot,
    paragraph(`棒の長さの合計を一定の表示半径に収め、縦横は同じ縮尺とする。細線は各系の先端の直近${trailLimit}ステップ分。`), summary,
  ]), equations());

  let p, dt, states, initialEnergy, trails, count, playing = false, frame, last, carry, lastSummary;
  function draw(updateSummary) {
    const scale = 100 / (p.l1 + p.l2);
    const points = states.map(q => positions(q, p));
    points.forEach((pair, i) => {
      const { rod, trail, bobs } = layers[i];
      rod.setAttribute("points", "0,0 " + pair.map(([x, y]) => `${scale*x},${scale*y}`).join(" "));
      trail.setAttribute("points", trails[i].join(" "));
      pair.forEach(([x, y], j) => {
        bobs[j].setAttribute("cx", scale*x);
        bobs[j].setAttribute("cy", scale*y);
      });
    });
    if (!updateSummary) return;
    const [[, [ax, ay]], [, [bx, by]]] = points;
    summary.replaceChildren(paragraph(`計算時刻 ${(count * dt).toFixed(4)} s ／ 先端間の距離 ${Math.hypot(ax-bx, ay-by).toFixed(5)} m`),
      ...states.map((q, i) => {
        const e = energy(q, p);
        return paragraph(`${i ? "B" : "A"}：θ₁ ${(q[0]*180/Math.PI).toFixed(2)}°、θ₂ ${(q[1]*180/Math.PI).toFixed(2)}° ／ E ${e.toFixed(5)} J、ΔE ${(e-initialEnergy[i]).toExponential(2)} J`);
      }));
  }
  function record() {
    states.forEach((q, i) => {
      const [x, y] = positions(q, p)[1], scale = 100 / (p.l1 + p.l2);
      trails[i].push(`${(x*scale).toFixed(3)},${(y*scale).toFixed(3)}`);
      if (trails[i].length > trailLimit) trails[i].shift();
    });
  }
  function stop(message) {
    cancelAnimationFrame(frame);
    playing = false;
    pause.disabled = true;
    step.disabled = play.disabled = count >= maxSteps;
    status.textContent = message;
  }
  function fail(e) {
    stop("計算できません。条件を確認してください。");
    play.disabled = step.disabled = true;
    error.textContent = e.message;
    plot.setAttribute("visibility", "hidden");
    summary.replaceChildren();
  }
  function initialize() {
    stop("停止中：初期状態");
    try {
      for (const input of Object.values(fields)) {
        if (!input.validity.valid) throw new RangeError(`${input.parentElement.textContent} の範囲の数値を入力してください。`);
      }
      const values = Object.fromEntries(Object.entries(fields).map(([k, input]) => [k, input.valueAsNumber]));
      ({ dt } = values);
      p = values;
      states = initialStates(values.a, values.b, values.offset);
      initialEnergy = states.map(q => energy(q, p));
      count = 0;
      trails = [[], []];
      record();
      error.textContent = "";
      plot.removeAttribute("visibility");
      play.disabled = step.disabled = false;
      draw(true);
    } catch (e) { fail(e); }
  }
  function advance() {
    states = states.map(q => integrate(q, p, dt));
    count++;
    record();
    if (count === maxSteps) stop("計算上限に達しました。初期化して再開できます。");
  }
  function tick(now) {
    try {
      carry += Math.min((now - last) / 1000, 0.05);
      last = now;
      while (playing && carry >= dt) { advance(); carry -= dt; }
      const update = !playing || now - lastSummary >= 200;
      draw(update);
      if (update) lastSummary = now;
      if (playing) frame = requestAnimationFrame(tick);
    } catch (e) { fail(e); }
  }
  play.addEventListener("click", () => {
    playing = true;
    play.disabled = step.disabled = true;
    pause.disabled = false;
    status.textContent = "再生中";
    last = lastSummary = performance.now();
    carry = 0;
    frame = requestAnimationFrame(tick);
  });
  const halt = () => { stop("停止中"); draw(true); };
  pause.addEventListener("click", halt);
  document.addEventListener("visibilitychange", () => { if (document.hidden && playing) halt(); });
  step.addEventListener("click", () => {
    try { advance(); draw(true); if (count < maxSteps) status.textContent = "停止中：1ステップ進めました。"; }
    catch (e) { fail(e); }
  });
  reset.addEventListener("click", initialize);
  controls.addEventListener("input", initialize);
  initialize();
}
