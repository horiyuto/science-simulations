import { el } from "../ui.js";
import { equation, frac, math, prose, sub, sum } from "../math.js";
import { createIsing, MAX_SEED, MAX_SIZE, MAX_TEMPERATURE } from "./ising-model.js";

const MAX_STEPS = 1000;
const HISTORY = 12;

export const notes = { limits: [
  "外部磁場のない2次元の古典模型です。すべての結合は同じ強さで、量子効果、遠方との相互作用、実際の材料の構造は含みません。",
  "有限の格子と有限回の観察では、熱力学的極限での鋭い相転移を厳密には再現しません。特に低温では初期配置の影響が長く残るため、1回の測定で平衡状態や臨界温度を判定することはできません。",
  "1ステップは格子点の数だけ反転を試す操作で、物理的な時間ではありません。同じ点が複数回選ばれることもあります。",
] };

export function mount(container) {
  container.innerHTML = `
    <section class="panel">
      <h2>1. 温度を変える前に予想しよう</h2>
      <p>すべてのスピンを ＋1 にそろえ、T = 1 と T = 4 を同じseedで比べてみましょう。
      どちらで模様が崩れやすく、磁化の絶対値 |M| が小さくなるでしょうか？ 次は初期状態をランダムにして確かめましょう。</p>
      <div class="ising-equations"></div>
    </section>
    <section class="panel">
      <h2>2. 実験条件を決める</h2>
      <p>数値を変えたら「設定を適用して初期化」を押してください。同じseedと条件で初期化すれば、同じ経過をたどります。</p>
      <div class="filters">
        <label class="filter">格子の一辺（点）<input name="size" type="number" min="2" max="${MAX_SIZE}" value="12" required></label>
        <label class="filter">初期状態<select name="initial"><option value="up">全点 ＋1</option><option value="random">ランダム</option></select></label>
        <label class="filter"><span>温度 T（J/k<sub>B</sub>）</span><input name="temperature" type="number" min="0" max="${MAX_TEMPERATURE}" step="any" value="4" required></label>
        <label class="filter">乱数 seed<input name="seed" type="number" min="0" max="${MAX_SEED}" value="32" required></label>
        <button type="button" class="reset">設定を適用して初期化</button>
      </div>
      <p class="field-error" role="alert"></p>
    </section>
    <section class="panel">
      <h2>3. スピン配置と測定値を読む</h2>
      <p class="conditions"></p>
      <div class="ising-actions">
        <button type="button" class="play">再生</button><button type="button" class="pause">停止</button>
        <button type="button" class="step">1ステップ</button>
      </div>
      <p class="run-state" role="status"></p>
      <div class="ising-results">
        <table class="ising-grid"><caption>スピン配置（＋：+1、−：−1）</caption><tbody></tbody></table>
        <table class="ising-history"><caption>観察記録（初期値は0回、直近${HISTORY}件）</caption>
          <thead><tr><th scope="col">観察回</th><th scope="col">E（J）</th><th scope="col">M</th></tr></thead><tbody></tbody>
        </table>
      </div>
    </section>`;

  const get = (selector) => container.querySelector(selector);
  get(".ising-equations").append(
    prose("正方格子の各点にスピン ", math(sub("s", "i"), " ∈ {−1, +1}"), " を置きます。上下左右の最近接点だけが相互作用し、左右の端と上下の端はそれぞれつながっています（周期境界条件）。"),
    equation("H = −J", sum("⟨ij⟩"), sub("s", "i"), sub("s", "j"), ", M = ", sum("i"), sub("s", "i")),
    prose("エネルギー ", math("H"), " は各点から右・下への結合だけを足し、各結合を一度だけ数えます。", math("J"), " は正の結合定数なので同じ向きが有利です。磁化 ", math("M"), " は向きの偏りで、全点がそろうと ", math("|M|"), " は格子点の数と一致します。"),
    prose("無作為に選んだ1点を反転したときのエネルギー差を ", math("ΔE"), " とすると、温度 ", math("T > 0"), " での受理確率は次の通りです（Metropolis 法）。"),
    equation("P = min(1, exp(", frac("−ΔE", [sub("k", "B"), "T"]), "))"),
    prose(math(sub("k", "B")), " はボルツマン定数。ここでは ", math("J = ", sub("k", "B"), " = 1"), " とする単位系を使います。", math("T = 0"), " では ", math("ΔE ≤ 0"), " の反転だけを受理します。"),
  );
  const play = get(".play"), pause = get(".pause"), step = get(".step");
  const history = get(".ising-history tbody");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let model, size, temperature, count;
  let timer = null;

  function controls() {
    const running = timer !== null;
    play.disabled = running || motion.matches || count === MAX_STEPS;
    step.disabled = running || count === MAX_STEPS;
    pause.disabled = !running;
    get(".run-state").textContent = count === MAX_STEPS ? `${MAX_STEPS}回に到達。初期化して再開できます。`
      : motion.matches ? "動きを減らす設定：1ステップずつ操作できます。"
      : running ? "再生中" : "停止中";
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    controls();
  }
  function record() {
    const { spins, energy, magnetization } = model.observe();
    const rows = [];
    for (let y = 0; y < size; y++) {
      const row = el("tr");
      for (let x = 0; x < size; x++) {
        const up = spins[y * size + x] === 1;
        row.append(el("td", { className: up ? "spin-up" : "spin-down" }, [el("span", { text: up ? "＋" : "−" })]));
      }
      rows.push(row);
    }
    get(".ising-grid tbody").replaceChildren(...rows);
    history.prepend(el("tr", {}, [count, energy, magnetization].map(value => el("td", { text: value }))));
    if (history.rows.length > HISTORY) history.lastElementChild.remove();
  }
  function reset() {
    stop();
    try {
      const nextT = get("[name=temperature]").valueAsNumber;
      if (!Number.isFinite(nextT) || nextT < 0 || nextT > MAX_TEMPERATURE) {
        throw new RangeError(`温度は 0～${MAX_TEMPERATURE} の有限値で指定してください。`);
      }
      const config = {
        size: get("[name=size]").valueAsNumber, seed: get("[name=seed]").valueAsNumber,
        initial: get("[name=initial]").value,
      };
      model = createIsing(config);
      size = config.size;
      temperature = nextT;
      count = 0;
      get(".field-error").textContent = "";
      get(".conditions").textContent = `適用中：${size}×${size} ／ ${config.initial === "up" ? "全点 ＋1" : "ランダム"} ／ seed = ${config.seed} ／ T = ${temperature} ／ J = 1。1ステップは${size * size}試行、上限は${MAX_STEPS}ステップです。`;
      history.replaceChildren();
      record();
      controls();
    } catch (error) {
      get(".field-error").textContent = `設定は変更されていません。${error.message}`;
    }
  }
  function advance() {
    if (document.hidden) return stop();
    model.step(temperature);
    count++;
    record();
    if (count === MAX_STEPS) stop();
  }
  play.addEventListener("click", () => {
    if (document.hidden || play.disabled) return;
    timer = setInterval(advance, 200);
    controls();
  });
  pause.addEventListener("click", stop);
  step.addEventListener("click", advance);
  get(".reset").addEventListener("click", reset);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  motion.addEventListener("change", stop);
  reset();
}
