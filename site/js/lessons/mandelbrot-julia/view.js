import { computeEscapeRows, MAX_ITERATIONS } from "../../models/mandelbrot-julia.js";
import { equation, indexedPower, math, prose, sub } from "../../math.js";

const WIDTH = 480;
const HEIGHT = 320;
const ROWS_PER_TURN = 2;
const MIN_SPAN = 1e-12;
const MAX_SPAN = 16;
const INITIAL = Object.freeze({
  kind: "mandelbrot",
  centerReal: -0.5,
  centerImag: 0,
  span: 3.2,
  cReal: -0.8,
  cImag: 0.156,
  maxIterations: 140,
});

function element(tag, attributes = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function format(value) {
  return Number(value).toPrecision(7);
}

// 空欄、ブラウザーが数値として解釈できない入力（validity.badInput）、非有限値は null を返す。
// Number("") は 0 になるため、0 などの妥当そうな値に置き換えずに拒否する。
export function readFiniteNumber(input) {
  if (input.validity?.badInput) return null;
  const text = String(input.value).trim();
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function colour(iteration, maxIterations) {
  if (iteration > maxIterations) return [15, 27, 46];
  const t = iteration / maxIterations;
  return [
    Math.round(30 + 190 * t),
    Math.round(45 + 150 * t),
    Math.round(75 + 160 * t),
  ];
}

export function mount(container) {
  const state = { ...INITIAL };
  let renderId = 0;
  let pointer = null;
  let selectingParameter = false;

  const heading = element("h2", { text: "フラクタルを操作してみる" });
  const intro = prose("マンデルブロ集合では ", math(sub("z", "0"), " = 0"), " として、画素の座標を ", math("c"),
    " にします。ジュリア集合では ", math("c"), " を固定し、画素の座標を初期値 ", math(sub("z", "0")), " として、次の計算を繰り返します。");
  const controls = element("section", { className: "fractal-controls panel", "aria-label": "表示と計算の設定" });
  const display = element("section", { className: "fractal-display panel", "aria-label": "フラクタル図" });
  const layout = element("div", { className: "fractal-layout" }, [controls, display]);
  const mode = element("select", { id: "fractal-mode" }, [
    element("option", { value: "mandelbrot", text: "マンデルブロ集合" }),
    element("option", { value: "julia", text: "ジュリア集合" }),
  ]);
  const real = element("input", { id: "fractal-c-real", type: "number", step: "any", value: String(state.cReal) });
  const imag = element("input", { id: "fractal-c-imag", type: "number", step: "any", value: String(state.cImag) });
  const iterations = element("input", { id: "fractal-iterations", type: "range", min: "40", max: String(MAX_ITERATIONS), step: "10", value: String(state.maxIterations) });
  const iterationsValue = element("output", { for: "fractal-iterations", text: String(state.maxIterations) });
  const error = element("p", { className: "field-error", role: "status", "aria-live": "polite" });
  const summary = element("p", { id: "fractal-summary", className: "fractal-summary", role: "status", "aria-live": "polite" });
  const cSummary = element("p", { className: "fractal-c-summary" });
  const canvas = element("canvas", {
    className: "fractal-canvas",
    width: String(WIDTH),
    height: String(HEIGHT),
    tabindex: "0",
    role: "img",
    "aria-label": "複素平面上のフラクタル。矢印キーで移動、プラスとマイナスで拡大縮小できます。",
    "aria-describedby": "fractal-summary fractal-legend",
  });
  const legend = element("p", { id: "fractal-legend", className: "fractal-legend" }, [
    "色の意味：暗い領域は設定した最大反復数まで ", math("|z| > 2"), " にならなかった点、色付きの領域は脱出した点です。色の明暗は脱出までの反復回数（濃い色ほど少ない回数）を表します。",
  ]);

  function labeled(label, control) {
    return element("label", {}, [document.createTextNode(label), control]);
  }

  const setParameter = element("button", {
    type: "button",
    text: "表示の中心を c にしてジュリア集合へ",
  });
  const pickParameter = element("button", {
    type: "button",
    text: "図をクリックして c を選ぶ",
    "aria-pressed": "false",
  });
  const zoomIn = element("button", { type: "button", text: "拡大" });
  const zoomOut = element("button", { type: "button", text: "縮小" });
  const reset = element("button", { type: "button", text: "初期化" });
  const pan = element("div", { className: "fractal-pan", "aria-label": "表示位置を移動" });
  const moveUp = element("button", { type: "button", text: "上へ移動", "aria-label": "表示を上へ移動" });
  const moveLeft = element("button", { type: "button", text: "左へ移動", "aria-label": "表示を左へ移動" });
  const moveRight = element("button", { type: "button", text: "右へ移動", "aria-label": "表示を右へ移動" });
  const moveDown = element("button", { type: "button", text: "下へ移動", "aria-label": "表示を下へ移動" });
  pan.append(moveUp, moveLeft, moveRight, moveDown);
  const fieldset = element("fieldset", {}, [
    element("legend", {}, ["ジュリア集合の定数 ", math("c = a + bi")]),
    labeled("実部 a（有限値）", real),
    labeled("虚部 b（有限値）", imag),
  ]);
  controls.append(
    labeled("表示する集合", mode),
    fieldset,
    setParameter,
    pickParameter,
    labeled("最大反復数（上限500）", iterations),
    iterationsValue,
    element("div", { className: "fractal-actions" }, [zoomIn, zoomOut, reset]),
    pan,
    error,
  );
  display.append(canvas, legend, summary, cSummary);
  container.append(heading, intro, equation(sub("z", "n + 1"), " = ", indexedPower("z", "n", "2"), " + c"), layout);

  let context;
  try {
    context = canvas.getContext("2d");
  } catch {
    context = null;
  }
  if (!context) {
    error.textContent = "このブラウザーではCanvas 2Dを利用できないため、図を表示できません。";
    canvas.hidden = true;
    return;
  }

  function coordinates(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return {
      real: state.centerReal + (x - 0.5) * state.span * WIDTH / HEIGHT,
      imag: state.centerImag + (0.5 - y) * state.span,
    };
  }

  function syncControls() {
    mode.value = state.kind;
    real.value = String(state.cReal);
    imag.value = String(state.cImag);
    iterations.value = String(state.maxIterations);
    iterationsValue.textContent = String(state.maxIterations);
    cSummary.textContent = `現在のジュリア定数：c = ${format(state.cReal)} ${state.cImag < 0 ? "−" : "+"} ${format(Math.abs(state.cImag))}i`;
  }

  function queueRender() {
    const id = ++renderId;
    error.textContent = "";
    summary.textContent = "図を計算しています。";
    let row = 0;
    let escapedPixels = 0;
    const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);

    function renderNextRows() {
      if (id !== renderId) return;
      try {
        const endRow = Math.min(row + ROWS_PER_TURN, HEIGHT);
        const values = computeEscapeRows({
          ...state,
          width: WIDTH,
          height: HEIGHT,
          startRow: row,
          endRow,
        });
        for (let offset = 0; offset < values.length; offset += 1) {
          const value = values[offset];
          const pixel = (row * WIDTH + offset);
          const [red, green, blue] = colour(value, state.maxIterations);
          pixels[pixel * 4] = red;
          pixels[pixel * 4 + 1] = green;
          pixels[pixel * 4 + 2] = blue;
          pixels[pixel * 4 + 3] = 255;
          if (value <= state.maxIterations) escapedPixels += 1;
        }
        row = endRow;
        if (row < HEIGHT) {
          setTimeout(renderNextRows, 0);
          return;
        }
        const image = context.createImageData(WIDTH, HEIGHT);
        image.data.set(pixels);
        context.putImageData(image, 0, 0);
        const horizontalSpan = state.span * WIDTH / HEIGHT;
        const bounds = `実部 ${format(state.centerReal - horizontalSpan / 2)}〜${format(state.centerReal + horizontalSpan / 2)}、虚部 ${format(state.centerImag - state.span / 2)}〜${format(state.centerImag + state.span / 2)}`;
        summary.textContent = `${state.kind === "mandelbrot" ? "マンデルブロ集合" : "ジュリア集合"}。表示範囲：${bounds}。${escapedPixels.toLocaleString("ja-JP")} / ${(WIDTH * HEIGHT).toLocaleString("ja-JP")} ピクセルが最大反復数${state.maxIterations}回以内に脱出しました。`;
      } catch (renderError) {
        if (id === renderId) error.textContent = `図を計算できませんでした：${renderError.message}`;
      }
    }

    renderNextRows();
  }

  function updateParameterInputs() {
    const nextReal = readFiniteNumber(real);
    const nextImag = readFiniteNumber(imag);
    if (nextReal === null || nextImag === null) {
      error.textContent = "c の実部・虚部には有限の数値を入力してください。空欄や扱えない値は使えないため、直前の値に戻しました。";
      syncControls();
      return;
    }
    state.cReal = nextReal;
    state.cImag = nextImag;
    syncControls();
    queueRender();
  }

  function zoom(factor, point = null) {
    const nextSpan = state.span * factor;
    if (nextSpan < MIN_SPAN || nextSpan > MAX_SPAN) {
      error.textContent = `表示範囲は${MIN_SPAN}〜${MAX_SPAN}の間です。有限精度のため、これ以上の拡大には対応していません。`;
      return;
    }
    if (point) {
      state.centerReal = point.real;
      state.centerImag = point.imag;
    }
    state.span = nextSpan;
    queueRender();
  }

  function move(realFraction, imagFraction) {
    const nextReal = state.centerReal + realFraction * state.span * WIDTH / HEIGHT;
    const nextImag = state.centerImag + imagFraction * state.span;
    if (!Number.isFinite(nextReal) || !Number.isFinite(nextImag)) {
      error.textContent = "有限の表示座標の範囲を超えるため、移動できません。";
      return;
    }
    state.centerReal = nextReal;
    state.centerImag = nextImag;
    queueRender();
  }

  function useCenterAsParameter() {
    state.cReal = state.centerReal;
    state.cImag = state.centerImag;
    state.kind = "julia";
    selectingParameter = false;
    pickParameter.setAttribute("aria-pressed", "false");
    syncControls();
    queueRender();
  }

  mode.addEventListener("change", () => {
    state.kind = mode.value;
    queueRender();
  });
  real.addEventListener("change", updateParameterInputs);
  imag.addEventListener("change", updateParameterInputs);
  iterations.addEventListener("input", () => {
    const value = Number(iterations.value);
    if (!Number.isInteger(value) || value < 40 || value > MAX_ITERATIONS) {
      error.textContent = "最大反復数は40〜500の整数で指定してください。";
      return;
    }
    state.maxIterations = value;
    iterationsValue.textContent = String(value);
    queueRender();
  });
  zoomIn.addEventListener("click", () => zoom(0.7));
  zoomOut.addEventListener("click", () => zoom(1.4));
  reset.addEventListener("click", () => {
    Object.assign(state, INITIAL);
    selectingParameter = false;
    pickParameter.setAttribute("aria-pressed", "false");
    syncControls();
    queueRender();
  });
  moveUp.addEventListener("click", () => move(0, 0.2));
  moveDown.addEventListener("click", () => move(0, -0.2));
  moveLeft.addEventListener("click", () => move(-0.2, 0));
  moveRight.addEventListener("click", () => move(0.2, 0));
  setParameter.addEventListener("click", useCenterAsParameter);
  pickParameter.addEventListener("click", () => {
    if (state.kind !== "mandelbrot") {
      error.textContent = "マンデルブロ集合を表示しているときに、図から c を選べます。";
      return;
    }
    selectingParameter = !selectingParameter;
    pickParameter.setAttribute("aria-pressed", String(selectingParameter));
    error.textContent = selectingParameter ? "図の点を選ぶと、その座標を c としてジュリア集合を表示します。" : "";
    canvas.focus();
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (selectingParameter) {
      const point = coordinates(event.clientX, event.clientY);
      if (!point) return;
      state.cReal = point.real;
      state.cImag = point.imag;
      state.kind = "julia";
      selectingParameter = false;
      pickParameter.setAttribute("aria-pressed", "false");
      syncControls();
      queueRender();
      return;
    }
    pointer = { x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!pointer) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) pointer.moved = true;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nextReal = state.centerReal - dx / rect.width * state.span * WIDTH / HEIGHT;
    const nextImag = state.centerImag + dy / rect.height * state.span;
    if (Number.isFinite(nextReal) && Number.isFinite(nextImag)) {
      state.centerReal = nextReal;
      state.centerImag = nextImag;
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!pointer) return;
    const moved = pointer.moved;
    pointer = null;
    if (moved) queueRender();
    else zoom(0.7, coordinates(event.clientX, event.clientY));
  });
  canvas.addEventListener("pointercancel", () => { pointer = null; });
  canvas.addEventListener("keydown", (event) => {
    const step = 0.15;
    const movement = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }[event.key];
    if (movement) {
      event.preventDefault();
      move(...movement);
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      zoom(0.7);
    } else if (event.key === "-") {
      event.preventDefault();
      zoom(1.4);
    }
  });

  syncControls();
  queueRender();
}

export const notes = {
  limits: [
    "これは複素数の反復写像を描く数学モデルで、現実の物理量や物理現象を示すものではありません。",
    "各更新後に複素数 z の絶対値が 2 を超えたら、脱出と判定します。",
    "暗い色は最大反復数まで脱出しなかった点、色付きの明暗は脱出までの反復回数を表します。最大反復数内で脱出しない点が、数学的に必ず集合に属することを有限計算だけで証明するわけではありません。",
    "図は480×320画素（153,600点）で、1回の描画を2行ずつ分けて計算し、最大反復数は500回です。表示範囲は縦幅16から10⁻¹²までに制限しています。",
    "JavaScriptの倍精度有限精度では、丸め誤差により非常に深い拡大の細部を正確に表せません。隣接する座標が同じ浮動小数点数に丸められることもあり、10⁻¹²は保証された精度ではなく、この教材の表示上限です。",
    "図の横軸は複素数の実部、縦軸は虚部です。マンデルブロ集合で図上の点を選ぶと、その座標をジュリア定数 c に設定できます。",
  ],
};
