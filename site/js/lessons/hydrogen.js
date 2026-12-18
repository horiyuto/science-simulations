import { density, extentOf, sampleGrid } from "../models/hydrogen.js";
import { el } from "../ui.js";
import { equation, frac, indexedPower, math, pow, prose, root, sub } from "../math.js";

const radial = () => pow("e", ["−", frac("r", "2")]);
const states = {
  "1s": ["(1, 0, 0)", () => frac(pow("e", "−r"), root("π")), "球対称で、節はありません。原点で密度が最大になり、外側へ単調に減ります。"],
  "2s": ["(2, 0, 0)", () => frac(["(2 − r)", radial()], root("32π")), "球対称で、r = 2 の球面が節です。断面では中心と外側の分布の間に、密度がゼロの輪が現れます。"],
  "2p_z": ["(2, 1, 0)", () => frac(["z", radial()], root("32π")), "z = 0 の xy 平面が節です。z 軸の上下で ψ の符号は逆ですが、密度は鏡映対称で、二つのふくらみがあります。"],
};

export const notes = { limits: [
  "原子核を固定し、外場のない非相対論的な水素原子の定常状態だけを扱います。多電子原子や時間発展は扱いません。",
  "表示範囲は 1s で各軸 −6〜6 a₀、2s と 2p（z 方向）で各軸 −12〜12 a₀ です（n = 2 の軌道は外側まで広がるため）。軌道を切り替えると図の縮尺も変わります。最大 25³ = 15,625 格子点です。",
  "箱の中に入る確率は 1s で約 0.9999、2s で約 0.995、2p（z 方向）で約 0.998 です。残りは箱の外にあり、箱の中で規格化し直すことはありません。選べるどのしきい値でも、表示される点は箱の面に届きません。",
] };

export const cutoffs = Object.freeze([["0.002", "0.2%"], ["0.01", "1%"], ["0.05", "5%"]]);

function selector(label, choices) {
  const control = el("select", {}, choices.map(([value, text]) => el("option", { value, text })));
  return { control, field: el("label", { className: "filter" }, [label, control]) };
}

function figure(title, interactive) {
  const canvas = el("canvas", { width: 420, height: 420, role: "img", "aria-label": title, tabindex: interactive ? 0 : null });
  const panel = el("figure", {}, [el("figcaption", { text: title }), canvas]);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.hidden = true;
    panel.append(el("p", { text: "Canvas が利用できません。下の数値と節の説明で比較できます。" }));
  }
  return { panel, canvas, ctx };
}

export function mount(container) {
  const orbital = selector("軌道", Object.keys(states).map(id => [id, id === "2p_z" ? "2p（z 方向）" : id]));
  const gridSizes = [25, 13];
  const grid = selector("一辺の格子点数", gridSizes.map(size => [String(size), String(size)]));
  const gridOptions = [...grid.control.children];
  const cutoff = selector("表示しきい値（最大密度比）", cutoffs);
  const view = figure("立体図｜ドラッグまたは矢印キーで回転", true);
  const slice = figure("固定断面｜y = 0 を正面から見る", false);
  const reset = el("button", { type: "button", text: "視点を戻す" });
  const angle = el("span");
  const summary = el("div", { "aria-live": "polite" });
  const densitySymbol = () => pow("|ψ|", "2");
  const amplitudeUnit = () => indexedPower("a", "0", "−3/2");
  const tbody = el("tbody");
  const coords = [[0, 0, 0], [2, 0, 0], [0, 0, 2], [0, 0, -2], [0, 0, 4]];
  container.append(
    el("h2", { text: "1. どこで電子を見つけやすいか" }),
    prose("軌道は電子が通る道ではありません。核を原点とし、ボーア半径 ", math(sub("a", "0")), "（約 ", math("5.29 × ", pow("10", "−11")), " m）を長さの単位にします。この単位で測った座標から、核までの距離を求めます。"),
    equation("r = ", root(pow("x", "2"), " + ", pow("y", "2"), " + ", pow("z", "2"))),
    prose("波動関数 ", math("ψ"), " は確率振幅（単位 ", math(amplitudeUnit()), "）で、符号を持ちます。", math(densitySymbol()), " は単位体積あたりの存在確率（単位 ", math(indexedPower("a", "0", "−3")), "）。ある領域で電子を見つける確率は、その領域で確率密度を体積積分した値です。全空間では次のように規格化されます。"),
    equation("∫", densitySymbol(), " dV = 1"),
    el("h2", { text: "2. 分布を回して、断面と比べる" }),
    el("div", { className: "filters" }, [orbital.field, grid.field, cutoff.field, reset, angle]),
    el("div", { className: "orbital-views" }, [view.panel, slice.panel]),
    el("p", { text: "明るいほどその軌道内で密度が高く、弱い分布も見えるよう明るさに非線形の尺度を使います。立体図の点は測定した電子ではなく、奥行き方向に重なる格子点です。断面図は投影や積分ではなく、その面での密度です。" }),
    prose("暗い部分がすべて節とは限りません。しきい値未満の点も非表示です。格子の間隔やしきい値を変えても、同じ座標での ", math(densitySymbol()), " は変わりません。WebGL は使わず、Canvas 2D で投影します。"),
    el("h2", { text: "3. 節を数値で確かめる" }),
    prose("2s と ", math("2", sub("p", "z")), " で原点から同じ距離の (2, 0, 0) と (0, 0, 2) を比べましょう。ゼロになるのは球面でしょうか、それとも平面でしょうか？"),
    summary, el("table", { className: "orbital-values" }, [
      el("caption", { text: "代表点での確率密度（しきい値適用前）" }),
      el("thead", {}, [el("tr", {}, [
        el("th", { scope: "col" }, [math("(x, y, z) [", sub("a", "0"), "]")]),
        el("th", { scope: "col" }, [math(densitySymbol(), " [", indexedPower("a", "0", "−3"), "]")]),
      ])]), tbody,
    ]),
  );

  let samples, visible, extent;
  let azimuth = 30, elevation = 15;
  function drawView() {
    angle.textContent = `方位 ${Math.round(azimuth)}° ／ 仰角 ${Math.round(elevation)}°`;
    const ctx = view.ctx;
    if (!ctx) return;
    const a = azimuth * Math.PI / 180, b = elevation * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const k = 114 / extent;
    const u = (x, y) => 210 + k * (x * ca - y * sa);
    const v = (x, y, z) => 210 - k * (z * cb + (x * sa + y * ca) * sb);
    ctx.clearRect(0, 0, 420, 420);
    ctx.fillStyle = "#a0eaff";
    for (const { x, y, z, intensity } of visible) {
      ctx.globalAlpha = intensity;
      ctx.fillRect(u(x, y) - 2, v(x, y, z) - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#8b99a8";
    ctx.fillStyle = "#fff";
    ctx.font = "16px system-ui";
    const axisLength = extent * 4 / 3;
    for (const [label, x, y, z] of [["x", axisLength, 0, 0], ["y", 0, axisLength, 0], ["z", 0, 0, axisLength]]) {
      ctx.beginPath();
      ctx.moveTo(210, 210);
      ctx.lineTo(u(x, y), v(x, y, z));
      ctx.stroke();
      ctx.fillText(label, u(x, y) + 3, v(x, y, z));
    }
  }
  function update() {
    const id = orbital.control.value, n = Number(grid.control.value);
    extent = extentOf(id);
    gridSizes.forEach((size, i) => { gridOptions[i].textContent = `${size}（間隔 ${2 * extent / (size - 1)} a₀）`; });
    samples = sampleGrid(id, n);
    const peak = samples.reduce((max, p) => Math.max(max, p.rho), 0);
    visible = samples.filter(p => p.rho >= peak * Number(cutoff.control.value))
      .map(p => ({ ...p, intensity: (p.rho / peak) ** (1 / 3) }));
    drawView();
    const ctx = slice.ctx;
    if (ctx) {
      ctx.clearRect(0, 0, 420, 420);
      const step = 360 / n, scale = (360 - step) / (2 * extent);
      ctx.fillStyle = "#a0eaff";
      for (const { x, y, z, intensity } of visible) {
        if (y !== 0) continue;
        ctx.globalAlpha = intensity;
        ctx.fillRect(210 + scale * x - step / 2, 210 - scale * z - step / 2, step, step);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#fff";
      ctx.font = "16px system-ui";
      ctx.fillText("+z", 201, 22);
      ctx.fillText("+x", 394, 215);
    }
    const [numbers, formula, nodes] = states[id];
    summary.replaceChildren(
      prose(id === "2p_z" ? math("2", sub("p", "z")) : id, "：", math("(n, l, m) = ", numbers), "。波動関数の単位は ", math(amplitudeUnit()), " です。"),
      equation("ψ = ", formula()),
      prose(nodes, `図の表示範囲は各軸 −${extent}〜${extent} `, math(sub("a", "0")), "。"),
    );
    tbody.replaceChildren(...coords.map(xyz => el("tr", {}, [
      el("th", { scope: "row", text: `(${xyz.join(", ")})` }),
      el("td", { text: density(id, ...xyz).toPrecision(4) }),
    ])));
  }
  function rotate(dx, dy) {
    azimuth = ((azimuth + dx) % 360 + 360) % 360;
    elevation = Math.min(90, Math.max(-90, elevation + dy));
    drawView();
  }
  const canvas = view.canvas;
  canvas.addEventListener("keydown", event => {
    const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[event.key];
    if (delta) { event.preventDefault(); rotate(...delta); }
  });
  let drag;
  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = [event.clientX, event.clientY];
  });
  canvas.addEventListener("pointermove", event => {
    if (!drag || !canvas.hasPointerCapture(event.pointerId)) return;
    rotate((event.clientX - drag[0]) / 2, (drag[1] - event.clientY) / 2);
    drag = [event.clientX, event.clientY];
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  reset.addEventListener("click", () => { azimuth = 30; elevation = 15; drawView(); });
  for (const input of [orbital, grid, cutoff]) input.control.addEventListener("change", update);
  update();
}
