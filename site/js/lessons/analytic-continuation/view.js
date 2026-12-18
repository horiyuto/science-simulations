import { el } from "../../ui.js";
import {
  EXAMPLES,
  EXAMPLE_IDS,
  MAX_DISKS,
  MAX_STEP_RATIO,
  MAX_TERMS,
  MIN_RADIUS,
  PLANE_MODES,
  analyseChain,
  checkNextCenter,
  coefficients,
  computePlaneRows,
  createChain,
  extendChain,
  nearestSingularity,
  partialSum,
  planeMapping,
  principalValue,
  retractChain,
  seriesSum,
  stepAroundSingularity,
  stepTarget,
  surfaceMesh,
  valuesAt,
} from "../../models/analytic-continuation.js";
import { colourPlane } from "./colour.js";
import { describeChange, formatComplex, formatMagnitude, formatNumber, readFiniteNumber } from "./format.js";
import { drawOverlay } from "./plane.js";
import { drawSurface, meshOptionsFor, SURFACE_QUAD_BUDGET, surfaceBounds } from "./surface.js";

const WIDTH = 540;
const HEIGHT = 360;
const ROWS_PER_TURN = 30;
const SURFACE_WIDTH = 640;
const SURFACE_HEIGHT = 440;
const SPANS = Object.freeze([5, 10, 20]);
const DEFAULT_TERMS = 10;
const COEFFICIENT_ROWS = 6;
const CURSOR_LIMIT = 1000;
const CURSOR_RANGE = `実部・虚部とも −${CURSOR_LIMIT}〜${CURSOR_LIMIT}`;
const withinCursorLimit = (point) => Math.abs(point.re) <= CURSOR_LIMIT && Math.abs(point.im) <= CURSOR_LIMIT;
const DEFAULT_ANGLES = Object.freeze({ yaw: -0.55, pitch: 0.35 });
const VERTICAL_SCALE = Object.freeze({ im: 0.5, re: 1 });

const EXAMPLE_TEXT = Object.freeze({
  geometric: {
    option: "1/(1 − z)：等比級数 1 + z + z² + …",
    series: "出発点 z = 0 を中心とする級数：1 + z + z² + z³ + …（和は 1/(1 − z)）",
    note: "z = 1 で分母が 0 になる（極）ため、原点中心の級数の収束円は半径 1 です。「部分和」の表示で N を変えると、円の内側では図が落ち着き、外側では縞が細かくなって発散する様子が見えます。左へ円をつなぐと、z = 1 以外のどこへでも延ばせます。z = 1 のまわりを一周しても、値は元に戻ります。",
    coefficient: "最新の円の中心を b とすると cₖ = 1/(1 − b)ᵏ⁺¹",
    singularities: ["z = 1（極）"],
    firstStep: { re: -0.5, im: 0 },
  },
  rational: {
    option: "1/(1 + z²)：実軸ではなめらかな関数",
    series: "出発点 z = 0 を中心とする級数：1 − z² + z⁴ − z⁶ + …（和は 1/(1 + z²)）",
    note: "実数 x に対してはどこでもなめらかなのに、原点中心の級数は −1 < x < 1 でしか収束しません。原因は実軸の外、z = ±i にある極です。実軸に沿って右へ円をつなぎ、実軸上の中心 x の円の半径が √(1 + x²) に広がることを確かめましょう。",
    coefficient: "最新の円の中心を b とすると cₖ = [1/(−i − b)ᵏ⁺¹ − 1/(i − b)ᵏ⁺¹] / (2i)",
    singularities: ["z = i（極）", "z = −i（極）"],
    firstStep: { re: 0.8, im: 0 },
  },
  log: {
    option: "log z：対数（多価関数）",
    series: "出発点 z = 1 を中心とする級数：(z − 1) − (z − 1)²/2 + (z − 1)³/3 − …（出発点の値 log 1 = 0）",
    note: "特異点（分岐点）は原点で、収束円の半径は中心から原点までの距離です。「反時計回りに 45°」を 8 回押して原点のまわりを一周し、出発点 z = 1 での値を最初と比べましょう。",
    coefficient: "最新の円の中心を b とすると c₀ = f(b)（前の円の級数の和）、k ≥ 1 では cₖ = (−1)ᵏ⁺¹/(k bᵏ)。c₀ だけが通った道で変わります",
    singularities: ["z = 0（分岐点）"],
    firstStep: { re: Math.SQRT1_2, im: Math.SQRT1_2 },
  },
  sqrt: {
    option: "√z：平方根（多価関数）",
    series: "出発点 z = 1 を中心とする級数：1 + (z − 1)/2 − (z − 1)²/8 + (z − 1)³/16 − …（出発点の値 √1 = 1）",
    note: "特異点（分岐点）は原点です。原点のまわりを一周すると、出発点での値はどうなるでしょうか。2 周ではどうでしょうか。",
    coefficient: "最新の円の中心を b とすると cₖ = f(b)·C(1/2, k)/bᵏ（C(1/2, k) は二項係数、f(b) は前の円の級数の和）",
    singularities: ["z = 0（分岐点）"],
    firstStep: { re: Math.SQRT1_2, im: Math.SQRT1_2 },
  },
});

export const notes = {
  limits: [
    "扱う関数は、特異点の位置と係数の式が分かっている 4 つの例（1/(1 − z)、1/(1 + z²)、log z、√z）だけです。任意の関数を数値的に解析接続する仕組みではありません。",
    "新しい中心 b での値 f(b) は、前の円の級数の和を和の公式（等比級数、log(1 + w) = w − w²/2 + …、(1 + w)^(1/2) = 1 + w/2 − …、いずれも |w| < 1）で計算し、b での係数は項ごとに微分した結果の式で求めています。円の中の色も、この和の公式で塗っています。項を順に足した部分和がこれらの値に近づくことは、有限項の計算でテストしています。",
    "収束円の半径は「中心から最も近い特異点までの距離」として計算し、係数の大きさから推定してはいません。この関係は上の 4 つの関数で成り立つもので、一般の級数で特異点の位置が前もって分かるとは限りません。",
    `部分和は最大 ${MAX_TERMS} 項です。収束円の縁の近くでは収束が遅いため、${MAX_TERMS} 項でも誤差が見えます。円の外では、項を増やすほど値が大きくなります（発散）。`,
    `新しい中心は、最新の円の中心から半径の ${Math.round(MAX_STEP_RATIO * 100)}% 以内で、特異点から ${MIN_RADIUS} 以上離れた点に限り、円は最大 ${MAX_DISKS} 個です。図の十字（新しい中心の候補）は${CURSOR_RANGE} の範囲で動かせます。これらは計算と表示のための制限で、数学的には収束円の内側ならどの点も新しい中心にできます。`,
    `平面の図は ${WIDTH} × ${HEIGHT} 画素で、色は各画素の中心 1 点の値で決めています。倍精度浮動小数点の丸め誤差があり、特異点の近くでは色の変化が画素より細かくなって正しく描けません。重なった円の値の一致・不一致は、重なりの中の 1 点で比べています（2 つの円の重なりはつながった 1 つの領域なので、一致の定理により 1 点の比較で重なり全体が決まります）。`,
    `立体図の高さは、log z では虚部（偏角を連続につないだ値）を 0.5 倍、√z では実部をそのまま使っています。各円は半径の 97% までを四辺形で近似し（1 つの円につき最大 7 × 28 個。円が多いときは全体で ${SURFACE_QUAD_BUDGET.toLocaleString("ja-JP")} 個以内になるよう粗くします）、奥の面から順に塗っています。√z の 2 枚の面が交わって見えるのは 3 次元に描いたための見かけで、リーマン面そのものが交わっているわけではありません。`,
    "「参考：公式による主値」は、負の実軸に切れ目を置いた式の値です。円をつないで得た値とは、通った道によって一致しないことがあります。",
  ],
};

function context2d(canvas) {
  try {
    return typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  } catch {
    return null;
  }
}

function formatAngle(radians) {
  const degrees = (radians * 180) / Math.PI;
  const rounded = Math.round(degrees);
  if (rounded === 0) return "0°";
  const turns = degrees / 360;
  const whole = Math.round(turns);
  const note = whole !== 0 && Math.abs(turns - whole) < 1e-6 ? `（${Math.abs(whole)} 周）` : "";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}°${note}`;
}

export function mount(container) {
  const state = {
    exampleId: "geometric",
    chain: createChain("geometric"),
    mode: "sum",
    terms: DEFAULT_TERMS,
    span: SPANS[0],
    monochrome: false,
    cursor: { ...EXAMPLE_TEXT.geometric.firstStep },
    yaw: DEFAULT_ANGLES.yaw,
    pitch: DEFAULT_ANGLES.pitch,
    mesh: null,
  };
  const example = () => EXAMPLES[state.exampleId];
  const words = () => EXAMPLE_TEXT[state.exampleId];
  const paragraph = (text, attributes = {}) => el("p", { ...attributes, text });
  const button = (text) => el("button", { type: "button", text });
  const labelled = (text, control) => el("label", {}, [document.createTextNode(text), control]);
  const singularityName = (point) => {
    const index = example().singularities.indexOf(point);
    return words().singularities[index] ?? `${formatComplex(point, 3)}`;
  };

  // 1. 説明
  const introduction = [
    el("h2", { text: "1. べき級数は「円の中」でしか使えない" }),
    paragraph("複素数 z の関数 f(z) を、点 b のまわりで f(z) = c₀ + c₁(z − b) + c₂(z − b)² + … という無限の和で表したものを、b を中心とするべき級数（テイラー級数）といいます。べき級数が収束するのは、b を中心とするある円（収束円）の内側だけです。この教材の 4 つの関数では、収束円の半径は b から最も近い特異点（分母が 0 になる点や、値が枝分かれする点）までの距離に等しくなります。"),
    paragraph("たとえば 1 + z + z² + … は |z| < 1 では 1/(1 − z) に収束しますが、|z| > 1 では発散します。一方、式 1/(1 − z) は z = 1 以外のどこでも値を持ちます。円の外の値を、級数の情報だけからたどって求められるでしょうか。"),
    paragraph("解析接続では、収束円の中の別の点を新しい中心に選び、そこでの係数を元の級数から計算し直します（新しい中心での値と微分係数は、元の級数と、それを項ごとに微分した級数の和で求まります）。新しい級数の収束円は新しい中心から最も近い特異点まで広がるので、元の円の外へはみ出すことがあります。これをくり返して円をつなぐと、関数を元の円の外へ延ばせます。つないだ 2 つの円の重なりでは、2 つの級数は同じ値になります（一致の定理）。"),
    paragraph("図の色は f(z) の値を表します。色相が偏角 arg f（赤＝正の実数、黄緑＝+i の向き、水色＝負の実数、青紫＝−i の向き）、明暗の縞が大きさ |f| です（縞の境目ごとに |f| が 2 倍）。縞や色が一点に集まるところは、値が 0 か無限大に近い点です。色を使わない「白黒の線」の表示も選べます。"),
  ];

  // 2. 操作と図
  const exampleSelect = el("select", { id: "ac-example" }, EXAMPLE_IDS.map((id) => el("option", { value: id, text: EXAMPLE_TEXT[id].option })));
  const modeSelect = el("select", { id: "ac-mode" }, [
    el("option", { value: "sum", text: "つないだ円の中を、級数の和で塗る" }),
    el("option", { value: "partial", text: "最新の円の部分和を、平面全体に塗る" }),
    el("option", { value: "principal", text: "参考：公式による主値を、平面全体に塗る" }),
  ]);
  const termsInput = el("input", { id: "ac-terms", type: "range", min: "1", max: String(MAX_TERMS), step: "1" });
  const termsOutput = el("output", { for: "ac-terms" });
  const spanSelect = el("select", { id: "ac-span" }, SPANS.map((span) => el("option", { value: String(span), text: `縦 ${span} × 横 ${span * 1.5}` })));
  const monochromeInput = el("input", { id: "ac-monochrome", type: "checkbox" });
  const cursorRe = el("input", { id: "ac-cursor-re", type: "number", step: "any", min: String(-CURSOR_LIMIT), max: String(CURSOR_LIMIT), inputmode: "decimal" });
  const cursorIm = el("input", { id: "ac-cursor-im", type: "number", step: "any", min: String(-CURSOR_LIMIT), max: String(CURSOR_LIMIT), inputmode: "decimal" });
  const addButton = button("十字の点を新しい中心にする");
  const counterClockwise = button("反時計回りに 45°");
  const clockwise = button("時計回りに 45°");
  const undoButton = button("1つ戻る");
  const resetButton = button("初期化（最初の円だけに戻す）");
  const errorText = el("p", { className: "field-error", role: "alert" });
  const status = el("p", { className: "ac-status", role: "status", "aria-live": "polite" });
  const seriesText = paragraph("", { className: "ac-series" });
  const exampleNote = paragraph("", { className: "ac-note" });

  const canvas = el("canvas", {
    className: "ac-plane",
    width: String(WIDTH),
    height: String(HEIGHT),
    tabindex: "0",
    role: "img",
    "aria-label": "複素平面の図。クリックするか Enter キーで十字の点を新しい中心にします。矢印キーで十字を動かし、Backspace キーで 1 つ戻ります。",
    "aria-describedby": "ac-chain ac-probe",
  });
  const renderStatus = paragraph("", { className: "ac-render" });
  const legend = paragraph("", { className: "ac-legend" });
  const chainInfo = paragraph("", { id: "ac-chain" });
  const startInfo = paragraph("");
  const windingInfo = paragraph("");
  const mismatchInfo = paragraph("");
  const probeInfo = paragraph("", { id: "ac-probe" });
  const coefficientFormula = paragraph("", { className: "ac-formula" });
  const coefficientBody = el("tbody");
  const coefficientTable = el("table", { className: "ac-coefficients" }, [
    el("caption", { text: `最新の円の級数の係数（最初の ${COEFFICIENT_ROWS} 個）` }),
    el("thead", {}, [el("tr", {}, [el("th", { scope: "col", text: "k" }), el("th", { scope: "col", text: "cₖ" })])]),
    coefficientBody,
  ]);

  const controls = el("section", { className: "panel ac-controls", "aria-label": "関数と表示の設定、円のつなぎ方" }, [
    labelled("例の関数", exampleSelect),
    seriesText,
    exampleNote,
    labelled("図の表示", modeSelect),
    el("div", { className: "ac-terms" }, [labelled("部分和の項数 N（「部分和」の表示で使います）", termsInput), termsOutput]),
    labelled("表示範囲", spanSelect),
    el("label", { className: "ac-check" }, [monochromeInput, document.createTextNode("白黒の線で表示する（色を使わない）")]),
    el("fieldset", {}, [
      el("legend", { text: "次の中心（図の十字）" }),
      labelled("実部", cursorRe),
      labelled("虚部", cursorIm),
      addButton,
    ]),
    el("fieldset", {}, [
      el("legend", { text: "最も近い特異点のまわりを回る" }),
      el("div", { className: "ac-actions" }, [counterClockwise, clockwise]),
    ]),
    el("div", { className: "ac-actions" }, [undoButton, resetButton]),
    errorText,
    status,
  ]);
  const display = el("section", { className: "panel ac-display", "aria-label": "複素平面の図と数値" }, [
    canvas, renderStatus, legend, chainInfo, startInfo, windingInfo, mismatchInfo, probeInfo, coefficientFormula, coefficientTable,
  ]);
  const operation = [
    el("h2", { text: "2. 円をつないで関数を延ばす" }),
    paragraph("図をクリック（タップ）すると、その点を新しい中心にして円を追加します。新しい中心にできるのは、最新の円（実線の円）の内側の点だけです。図にフォーカスして矢印キーで十字を動かし（Shift キーを押しながらだと大きく動きます）、Enter キーで追加、Backspace キーで 1 つ戻ることもできます。灰色の部分は、まだどの円にも含まれていない（級数では値が分からない）ところです。"),
    el("div", { className: "ac-layout" }, [controls, display]),
  ];

  // 3. 立体図
  const logDemo = button("log z で原点のまわりを 1 周する");
  const sqrtDemo = button("√z で原点のまわりを 2 周する");
  const surfaceCanvas = el("canvas", {
    className: "ac-surface",
    width: String(SURFACE_WIDTH),
    height: String(SURFACE_HEIGHT),
    tabindex: "0",
    role: "img",
    "aria-label": "つないだ円を値の高さで持ち上げた立体図。ドラッグするか矢印キーで回転し、Home キーで視点を戻します。",
    "aria-describedby": "ac-surface-info",
  });
  const surfaceReset = button("視点を戻す");
  const surfaceAngle = el("span", { className: "ac-angle" });
  const surfaceMessage = paragraph("", { className: "ac-surface-message" });
  const surfaceInfo = paragraph("", { id: "ac-surface-info" });
  const riemann = [
    el("h2", { text: "3. 一周すると値が変わる？（多価関数とリーマン面）" }),
    paragraph("log z の円を原点のまわりに一周つなぐと、出発点に戻ったときの値が 2πi だけ増えます。√z では符号が反対になり、2 周すると元に戻ります。このように、つなぐ道によって値が変わる関数を多価関数といいます。値の違う円を別々の「階」として積み重ねると、つなぎ目のない 1 枚の曲面になります（リーマン面）。"),
    paragraph("下の立体図は、つないだ円を、log z では虚部（偏角）、√z では実部を高さにして持ち上げたものです。log z ではらせん階段のように上の階へ進み続け、√z では 2 周で元の階に戻ります。"),
    el("div", { className: "ac-actions" }, [logDemo, sqrtDemo]),
    surfaceMessage,
    surfaceCanvas,
    el("div", { className: "ac-actions ac-surface-actions" }, [surfaceReset, surfaceAngle]),
    surfaceInfo,
    el("h3", { text: "確かめる問い" }),
    el("ul", { className: "ac-questions" }, [
      el("li", { text: "log z で反時計回りに 1 周したあと、時計回りに 1 周すると、出発点の値はどうなるでしょうか。" }),
      el("li", { text: "√z では何周すると出発点の値に戻るでしょうか。立体図の「階」は何枚ありますか。" }),
      el("li", { text: "1/(1 − z) で z = 1 のまわりを一周しても値が変わらないのはなぜでしょうか。" }),
      el("li", { text: "1/(1 + z²) の原点中心の級数が、実数 x = 1.5 で発散するのはなぜでしょうか（「部分和」の表示で確かめられます）。" }),
    ]),
  ];
  container.append(...introduction, ...operation, ...riemann);

  const planeContext = context2d(canvas);
  const surfaceContext = context2d(surfaceCanvas);
  if (!planeContext) {
    canvas.hidden = true;
    renderStatus.textContent = "このブラウザーでは Canvas 2D を利用できないため、図は表示できません。下の数値と文章で確かめてください。";
  }

  const viewOf = () => ({
    width: WIDTH,
    height: HEIGHT,
    centerRe: example().view.centerRe,
    centerIm: example().view.centerIm,
    span: state.span,
  });

  // 平面の図。行を少しずつ計算し、計算中に設定が変わったら古い計算を捨てる。
  let renderToken = 0;
  let baseImage = null;
  function drawPlane() {
    if (!planeContext || !baseImage) return;
    planeContext.putImageData(baseImage, 0, 0);
    drawOverlay(planeContext, {
      mapping: planeMapping(viewOf()),
      span: state.span,
      germs: state.chain.germs,
      singularities: example().singularities.map((point) => ({ re: point.re, im: point.im, label: singularityName(point) })),
      cursor: state.cursor,
      cursorOk: checkNextCenter(state.chain, state.cursor).ok,
      monochrome: state.monochrome,
      mismatchCount: state.mode === "sum" ? analyseChain(state.chain).mismatches.length : 0,
    });
  }
  let overlayFrame = null;
  function scheduleOverlay() {
    if (!planeContext) return;
    if (typeof requestAnimationFrame !== "function") {
      drawPlane();
      return;
    }
    if (overlayFrame !== null) return;
    overlayFrame = requestAnimationFrame(() => {
      overlayFrame = null;
      drawPlane();
    });
  }
  function renderPlane() {
    if (!planeContext) return;
    const token = ++renderToken;
    const job = { chain: state.chain, mode: state.mode, terms: state.terms, ...viewOf() };
    const monochrome = state.monochrome;
    const values = new Float64Array(2 * WIDTH * HEIGHT);
    const owner = new Int16Array(WIDTH * HEIGHT);
    const conflict = new Uint8Array(WIDTH * HEIGHT);
    let row = 0;
    renderStatus.textContent = "図を計算しています…";
    const next = () => {
      if (token !== renderToken) return;
      try {
        const endRow = Math.min(HEIGHT, row + ROWS_PER_TURN);
        const part = computePlaneRows({ ...job, startRow: row, endRow });
        values.set(part.values, 2 * row * WIDTH);
        owner.set(part.owner, row * WIDTH);
        conflict.set(part.conflict, row * WIDTH);
        row = endRow;
        if (row < HEIGHT) {
          setTimeout(next, 0);
          return;
        }
        const pixels = colourPlane({
          values, owner, conflict, width: WIDTH, height: HEIGHT, monochrome, segmentByOwner: job.mode === "sum",
        });
        const image = planeContext.createImageData(WIDTH, HEIGHT);
        image.data.set(pixels);
        baseImage = image;
        drawPlane();
        let covered = 0;
        for (const index of owner) if (index >= 0) covered += 1;
        const share = ((100 * covered) / owner.length).toFixed(1);
        renderStatus.textContent = `表示範囲のうち ${share}% が、つないだ円のどれかに含まれています。`;
      } catch (error) {
        if (token === renderToken) renderStatus.textContent = `図を計算できませんでした：${error.message}`;
      }
    };
    next();
  }

  function describeChain() {
    const germs = state.chain.germs;
    const last = germs.at(-1);
    const pivot = nearestSingularity(state.exampleId, last.center).singularity;
    return `円の数 ${germs.length}（最大 ${MAX_DISKS}）。最新の円（円${germs.length}）：中心 b = ${formatComplex(last.center, 3)}、半径 R = ${formatNumber(last.radius, 3)}（b から最も近い特異点 ${singularityName(pivot)} までの距離）、中心での値 f(b) = ${formatComplex(last.value)}。`;
  }

  function describeStart(analysis) {
    const germs = state.chain.germs;
    const start = `出発点 z = ${formatComplex(germs[0].center, 3)}`;
    if (germs.length === 1) {
      return `${start} での値は f = ${formatComplex(germs[0].value)} です。円をつないで一周し、最新の円が出発点を含んだら、ここで値を比べます。`;
    }
    if (!analysis.start) return `${start} は最新の円の外にあるため、最新の円の級数では出発点の値を計算できません。`;
    const { startValue, continuedValue } = analysis.start;
    return `${start} での値：最初の円の級数では ${formatComplex(startValue)}、最新の円の級数では ${formatComplex(continuedValue)}。${describeChange(startValue, continuedValue)}。`;
  }

  function describeWinding(analysis) {
    if (state.chain.germs.length === 1) return "";
    const parts = analysis.winding.map(({ singularity, angle }) => `${singularityName(singularity)} のまわり ${formatAngle(angle)}`);
    return `中心をたどった道が特異点のまわりを回った角度（反時計回りを正とする）：${parts.join("、")}。`;
  }

  function describeMismatches(analysis) {
    if (state.chain.germs.length < 3) return "";
    const list = analysis.mismatches;
    if (list.length === 0) return "重なっている円どうしの値は、すべて一致しています。";
    const germs = state.chain.germs;
    const overlap = (m) => germs[m.first].radius + germs[m.second].radius
      - Math.hypot(germs[m.second].center.re - germs[m.first].center.re, germs[m.second].center.im - germs[m.first].center.im);
    const examples = [...list].sort((a, b) => overlap(b) - overlap(a)).slice(0, 3)
      .map((m) => `円${m.first + 1}と円${m.second + 1}（${describeChange(m.firstValue, m.secondValue)}）`);
    const where = state.mode === "sum" ? "図の斜線の部分" : "「級数の和」の表示で斜線になります";
    return `重なっているのに値が食い違う円の組が ${list.length} 組あります（${where}）。重なりの大きい例：${examples.join("、")}${list.length > 3 ? " など" : ""}。`;
  }

  function describeProbe() {
    const point = state.cursor;
    const parts = [`十字の点 z = ${formatComplex(point, 3)}：`];
    if (state.mode === "partial") {
      const index = state.chain.germs.length - 1;
      const germ = state.chain.germs[index];
      const ratio = Math.hypot(point.re - germ.center.re, point.im - germ.center.im) / germ.radius;
      const sum = partialSum(state.chain, index, point, state.terms);
      parts.push(`最新の円（円${index + 1}）の最初の ${state.terms} 項の和 S = ${formatComplex(sum)}。|z − b|/R = ${formatNumber(ratio, 3)}`);
      if (ratio < 1) {
        const limit = seriesSum(state.chain, index, point);
        parts.push(`（1 未満なので、項を増やすと収束します）。級数の和 f(z) = ${formatComplex(limit)}、差 |S − f| = ${formatMagnitude(Math.hypot(sum.re - limit.re, sum.im - limit.im))}。`);
      } else {
        parts.push("（1 以上なので、項を増やしても収束しません）。");
      }
    } else {
      if (state.mode === "principal") parts.push(`公式による主値 ${formatComplex(principalValue(state.exampleId, point))}。`);
      const groups = valuesAt(state.chain, point);
      if (groups.length === 0) {
        parts.push("この点はまだどの円にも含まれていません（級数では値が分かりません）。");
      } else {
        parts.push(groups.map((group) => `円${group.indices.map((i) => i + 1).join("・")}の級数では f(z) = ${formatComplex(group.value)}`).join("、"));
        parts.push(groups.length > 1 ? "。円によって値が食い違います。" : "。");
      }
    }
    const check = checkNextCenter(state.chain, point);
    parts.push(check.ok ? "この点は新しい中心にできます。" : `新しい中心にはできません：${check.reason}`);
    return parts.join("");
  }

  function updateCoefficients() {
    const index = state.chain.germs.length - 1;
    coefficientBody.replaceChildren(...coefficients(state.chain, index, COEFFICIENT_ROWS).map((term, k) => el("tr", {}, [
      el("th", { scope: "row", text: String(k) }),
      el("td", { text: formatComplex(term) }),
    ])));
    coefficientFormula.textContent = `係数の式：${words().coefficient}。`;
  }

  function describeSurface() {
    const part = example().heightPart;
    const height = (value) => (part === "im" ? value.im : value.re);
    const germs = state.chain.germs;
    const first = germs[0];
    const last = germs.at(-1);
    const bounds = surfaceBounds(state.mesh);
    const what = part === "im" ? "Im log z（偏角を連続につないだ値）" : "Re √z";
    return `高さ＝${what}。最初の円の中心 ${formatComplex(first.center, 3)} の高さ ${formatNumber(height(first.value), 3)}、最新の円（円${germs.length}）の中心 ${formatComplex(last.center, 3)} の高さ ${formatNumber(height(last.value), 3)}。曲面の高さの範囲 ${formatNumber(bounds.minH, 3)} 〜 ${formatNumber(bounds.maxH, 3)}。`;
  }

  function drawSurfaceNow() {
    const degrees = (radians) => Math.round((radians * 180) / Math.PI);
    surfaceAngle.textContent = `視点：方位 ${((degrees(state.yaw) % 360) + 360) % 360}°、仰角 ${degrees(state.pitch)}°`;
    if (!surfaceContext || !state.mesh) return;
    drawSurface(surfaceContext, {
      width: SURFACE_WIDTH,
      height: SURFACE_HEIGHT,
      mesh: state.mesh,
      yaw: state.yaw,
      pitch: state.pitch,
      verticalScale: VERTICAL_SCALE[state.mesh.heightPart],
      monochrome: state.monochrome,
      branchPoint: example().singularities[0],
    });
  }
  let surfaceFrame = null;
  function scheduleSurface() {
    if (!surfaceContext) {
      drawSurfaceNow();
      return;
    }
    if (typeof requestAnimationFrame !== "function") {
      drawSurfaceNow();
      return;
    }
    if (surfaceFrame !== null) return;
    surfaceFrame = requestAnimationFrame(() => {
      surfaceFrame = null;
      drawSurfaceNow();
    });
  }
  function updateSurface() {
    const multivalued = example().multivalued;
    state.mesh = multivalued ? surfaceMesh(state.chain, meshOptionsFor(state.chain.germs.length)) : null;
    const visible = multivalued && Boolean(surfaceContext);
    surfaceCanvas.hidden = !visible;
    surfaceReset.hidden = !visible;
    surfaceAngle.hidden = !visible;
    if (!multivalued) {
      surfaceMessage.textContent = "いま選んでいる関数は一価なので、どの道で円をつないでも同じ点では同じ値になり、「階」は 1 つだけです。立体図は多価関数（log z・√z）を選ぶと表示します。";
      surfaceInfo.textContent = "";
      return;
    }
    surfaceMessage.textContent = surfaceContext
      ? "図をドラッグするか、図にフォーカスして矢印キーで回転します（Home キーで視点を戻す）。白い線と番号は円の中心の道で、見やすいよう常に手前に描いています。"
      : "このブラウザーでは Canvas 2D を利用できないため、立体図の代わりに下の数値で確かめてください。";
    surfaceInfo.textContent = describeSurface();
    scheduleSurface();
  }

  function updateText() {
    const analysis = analyseChain(state.chain);
    chainInfo.textContent = describeChain();
    startInfo.textContent = describeStart(analysis);
    windingInfo.textContent = describeWinding(analysis);
    mismatchInfo.textContent = describeMismatches(analysis);
    probeInfo.textContent = describeProbe();
    updateCoefficients();
  }

  function updateControls() {
    const full = state.chain.germs.length >= MAX_DISKS;
    undoButton.disabled = state.chain.germs.length === 1;
    counterClockwise.disabled = full;
    clockwise.disabled = full;
    addButton.disabled = full;
    termsInput.disabled = state.mode !== "partial";
    termsOutput.textContent = `${state.terms} 項`;
    const uncovered = state.mode === "sum";
    legend.textContent = state.monochrome
      ? `白黒の線：太い黒線は f が正の実数になる線、濃い灰色の線は偏角が 30° ごとの線、薄い灰色の線は |f| が 2 の累乗になる線です。${uncovered ? "灰色の地はどの円にも含まれない部分です。" : "この表示では平面全体を描いています。"}`
      : `色：色相が偏角 arg f、明暗の縞が |f|（境目ごとに 2 倍）。右下の色相環は偏角と色の対応で、1・i・−1・−i の向きを示します。${uncovered ? "暗い灰色はどの円にも含まれない部分です。" : "この表示では平面全体を塗っています。"}`;
  }

  function syncCursorInputs() {
    cursorRe.value = String(Number(state.cursor.re.toFixed(4)));
    cursorIm.value = String(Number(state.cursor.im.toFixed(4)));
  }

  function chainChanged() {
    errorText.textContent = "";
    updateControls();
    updateText();
    updateSurface();
    renderPlane();
  }

  function setExample(id) {
    state.exampleId = id;
    state.chain = createChain(id);
    state.cursor = { ...EXAMPLE_TEXT[id].firstStep };
    state.span = SPANS[0];
    exampleSelect.value = id;
    spanSelect.value = String(state.span);
    seriesText.textContent = words().series;
    exampleNote.textContent = words().note;
    syncCursorInputs();
    chainChanged();
  }

  function setCursor(point, announce) {
    state.cursor = { re: point.re, im: point.im };
    errorText.textContent = "";
    syncCursorInputs();
    probeInfo.textContent = describeProbe();
    if (announce) status.textContent = probeInfo.textContent;
    scheduleOverlay();
  }

  function apply(change, message) {
    try {
      state.chain = change(state.chain);
    } catch (error) {
      errorText.textContent = error.message;
      scheduleOverlay();
      return false;
    }
    chainChanged();
    status.textContent = message();
    return true;
  }

  const added = () => {
    const last = state.chain.germs.at(-1);
    return `円${state.chain.germs.length}を追加しました（中心 ${formatComplex(last.center, 3)}、半径 ${formatNumber(last.radius, 3)}）。`;
  };
  function addCenter(point) {
    apply((chain) => extendChain(chain, point), added);
  }
  // 十字を次の一歩の行き先（最新の中心を、最も近い特異点のまわりにもう 45° 回した点）に置く。
  // 行き先が十字の範囲の外なら、十字は動かさない。
  function previewNextStep(direction) {
    const next = stepTarget(state.chain, direction);
    if (withinCursorLimit(next)) setCursor(next, false);
    else status.textContent += ` 次の一歩の行き先は十字の範囲（${CURSOR_RANGE}）の外なので、十字は動かしていません。`;
  }
  function step(direction) {
    if (apply((chain) => stepAroundSingularity(chain, direction), added)) previewNextStep(direction);
  }
  function undo() {
    if (state.chain.germs.length === 1) {
      errorText.textContent = "最初の円は取り除けません。";
      return;
    }
    apply(retractChain, () => `円${state.chain.germs.length + 1}を取り除きました。`);
  }
  function demo(id, steps) {
    setExample(id);
    let chain = state.chain;
    for (let i = 0; i < steps; i += 1) chain = stepAroundSingularity(chain, 1);
    const name = EXAMPLE_TEXT[id].option.split("：")[0];
    if (apply(() => chain, () => `${name} で原点のまわりを反時計回りに ${steps / 8} 周しました（45° ずつ円を ${steps} 個つなぎ、円は全部で ${steps + 1} 個）。`)) {
      previewNextStep(1);
    }
  }

  exampleSelect.addEventListener("change", () => {
    if (!Object.hasOwn(EXAMPLES, exampleSelect.value)) return;
    setExample(exampleSelect.value);
    status.textContent = `${words().option} に切り替えました。`;
  });
  modeSelect.addEventListener("change", () => {
    if (!PLANE_MODES.includes(modeSelect.value)) return;
    state.mode = modeSelect.value;
    updateControls();
    updateText();
    renderPlane();
  });
  termsInput.addEventListener("input", () => {
    const value = Number(termsInput.value);
    if (!Number.isInteger(value) || value < 1 || value > MAX_TERMS) {
      errorText.textContent = `項数は 1〜${MAX_TERMS} の整数で指定してください。`;
      return;
    }
    state.terms = value;
    updateControls();
    probeInfo.textContent = describeProbe();
    if (state.mode === "partial") renderPlane();
  });
  spanSelect.addEventListener("change", () => {
    const value = Number(spanSelect.value);
    if (!SPANS.includes(value)) return;
    state.span = value;
    renderPlane();
  });
  monochromeInput.addEventListener("change", () => {
    state.monochrome = Boolean(monochromeInput.checked);
    updateControls();
    renderPlane();
    scheduleSurface();
  });
  const readCursor = () => {
    const re = readFiniteNumber(cursorRe);
    const im = readFiniteNumber(cursorIm);
    if (re === null || im === null) {
      errorText.textContent = "十字の位置には有限の数値を入力してください。空欄や扱えない値は使えないため、直前の値に戻しました。";
      syncCursorInputs();
      return null;
    }
    if (!withinCursorLimit({ re, im })) {
      errorText.textContent = `十字の位置は、${CURSOR_RANGE} の範囲で入力してください。直前の値に戻しました。`;
      syncCursorInputs();
      return null;
    }
    errorText.textContent = "";
    return { re, im };
  };
  cursorRe.addEventListener("change", () => {
    const point = readCursor();
    if (point) setCursor(point, false);
  });
  cursorIm.addEventListener("change", () => {
    const point = readCursor();
    if (point) setCursor(point, false);
  });
  addButton.addEventListener("click", () => {
    const point = readCursor();
    if (!point) return;
    setCursor(point, false);
    addCenter(point);
  });
  counterClockwise.addEventListener("click", () => step(1));
  clockwise.addEventListener("click", () => step(-1));
  undoButton.addEventListener("click", undo);
  resetButton.addEventListener("click", () => {
    setExample(state.exampleId);
    status.textContent = "最初の円だけに戻しました。";
  });
  logDemo.addEventListener("click", () => demo("log", 8));
  sqrtDemo.addEventListener("click", () => demo("sqrt", 16));

  function pointFromEvent(event) {
    const rect = canvas.getBoundingClientRect?.();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!rect || !width || !height) return null;
    // 枠線の内側（clientLeft・clientTop だけずれた位置）が描画領域。
    const x = ((event.clientX - rect.left - canvas.clientLeft) / width) * WIDTH - 0.5;
    const y = ((event.clientY - rect.top - canvas.clientTop) / height) * HEIGHT - 0.5;
    return planeMapping(viewOf()).toComplex(Math.min(WIDTH - 1, Math.max(0, x)), Math.min(HEIGHT - 1, Math.max(0, y)));
  }
  canvas.addEventListener("click", (event) => {
    const point = pointFromEvent(event);
    if (!point) return;
    setCursor(point, false);
    addCenter(point);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const point = pointFromEvent(event);
    if (point) setCursor(point, false);
  });
  canvas.addEventListener("keydown", (event) => {
    const unit = (state.span / 50) * (event.shiftKey ? 5 : 1);
    const move = { ArrowLeft: [-unit, 0], ArrowRight: [unit, 0], ArrowUp: [0, unit], ArrowDown: [0, -unit] }[event.key];
    if (move) {
      event.preventDefault();
      const next = { re: state.cursor.re + move[0], im: state.cursor.im + move[1] };
      if (withinCursorLimit(next)) setCursor(next, true);
      else errorText.textContent = `十字は ${CURSOR_RANGE} の範囲で動かしてください。`;
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      addCenter(state.cursor);
    } else if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      undo();
    }
  });

  function rotate(dx, dy) {
    state.yaw = (state.yaw + dx) % (2 * Math.PI);
    state.pitch = Math.min(1.5, Math.max(-1.5, state.pitch + dy));
    scheduleSurface();
  }
  function resetAngles() {
    state.yaw = DEFAULT_ANGLES.yaw;
    state.pitch = DEFAULT_ANGLES.pitch;
    scheduleSurface();
  }
  let drag = null;
  surfaceCanvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    surfaceCanvas.setPointerCapture?.(event.pointerId);
  });
  surfaceCanvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    rotate((event.clientX - drag.x) / 120, (drag.y - event.clientY) / 120);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  surfaceCanvas.addEventListener("lostpointercapture", () => { drag = null; });
  surfaceCanvas.addEventListener("pointerup", () => { drag = null; });
  surfaceCanvas.addEventListener("keydown", (event) => {
    const delta = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[event.key];
    if (delta) {
      event.preventDefault();
      rotate(...delta);
    } else if (event.key === "Home") {
      event.preventDefault();
      resetAngles();
    }
  });
  surfaceReset.addEventListener("click", resetAngles);

  modeSelect.value = state.mode;
  termsInput.value = String(state.terms);
  monochromeInput.checked = state.monochrome;
  setExample(state.exampleId);
}
