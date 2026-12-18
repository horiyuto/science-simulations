import { synthesis } from "../models/protein-synthesis.js";
import { el } from "../ui.js";
import { drawScene } from "./protein-scene.js";
import { moleculeMovie, bindRotation } from "./protein-movie.js";

export const notes = { limits: [
  "立体映像の粒は分子の形を見やすくするための記号で、原子や実測座標ではありません。DNAがヒストンに巻きつく様子から、転写しやすい状態の一例へ場面を切り替えます。分子動力学の計算や遺伝子発現の予測はしていません。",
  "真核細胞の核内での転写と、細胞質の遊離リボソームでの翻訳を描いた模式図です。核膜は孔が見えるように一部を切り取っています。分子の大きさ・形・距離・速さは実物と異なり、再生時間は反応時間ではありません。",
  "架空の18塩基の区間だけを示します。鋳型DNAの3′→5′に対して、RNAは5′→3′に伸びます。対応はT→A、A→U、C→G、G→C。アニメでは3塩基ごとに区切りますが、転写は1塩基ずつ進みます。",
  "標準遺伝暗号を使い、最初のAUGから3塩基ずつ読み、最初のUAAで終了します。終止が先頭からn番目なら鎖の長さはn−1個です。開始前後の配列、RNAの加工過程、開始因子やエネルギーの出入りなどは省略しています。",
  "鎖は新しく加わる側（C末端）で伸びます。球はアミノ酸残基を表し、鎖の曲がり方に構造上の意味はありません。短いペプチドを例にしており、折りたたみや機能を予測するものではありません。",
] };

const phases = ["核内", "転写", "核外輸送", "翻訳", "終結"];
const legends = {
  核内: "水色の二重らせんがDNA、中心の紫の粒の集まりがヒストンです。",
  転写: "水色はDNA。紫のRNAポリメラーゼから緑のRNAが伸びます。",
  核外輸送: "紫の輪が核膜孔。緑のmRNAが核内から細胞質へ抜けます。",
  翻訳: "紫はリボソーム、緑はmRNA。青いtRNAが金色のアミノ酸を運びます。内部を見せるため手前を省いた断面です。",
  終結: "赤い終結因子が入ると、金色の鎖がリボソームから離れます。",
};

export function mount(container) {
  let model = synthesis("normal");
  let position = 0, elapsed = 0, frame = null, previous = null;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const button = (text, action) => {
    const node = el("button", { type: "button", text });
    node.addEventListener("click", action);
    return node;
  };
  const canvas = el("canvas", {
    width: 1440, height: 920, role: "img",
    "aria-label": "細胞内のタンパク質合成。現在の動きと配列は図に続く説明欄にも表示します。",
    "aria-describedby": "protein-view-hint",
  });
  const ctx = canvas.getContext("2d");
  const movie = ctx && moleculeMovie(ctx);
  let spatial = Boolean(ctx), yaw = 0, pitch = 0;
  const hint = el("span", { id: "protein-view-hint", text: "ドラッグ・矢印キーで回転" });
  function resetView() {
    yaw = pitch = 0;
    draw();
  }
  const center = button("視点を戻す", resetView);
  const toggle = button("模式図に切替", () => {
    spatial = !spatial;
    toggle.textContent = spatial ? "模式図に切替" : "立体映像に切替";
    hint.hidden = center.hidden = !spatial;
    canvas.tabIndex = spatial ? 0 : -1;
    update();
  });
  canvas.tabIndex = 0;
  function rotate(dx, dy) {
    yaw += dx;
    pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch + dy));
    draw();
  }
  bindRotation(canvas, rotate, resetView);
  const chapters = phases.map(name =>
    button(name, () => seek(model.steps.findIndex(step => step.phase === name))));
  const play = button("再生", () => {
    if (frame !== null) return pause();
    if (document.hidden) return;
    if (position === model.steps.length - 1) seek(0);
    frame = requestAnimationFrame(tick);
    play.textContent = "一時停止";
  });
  play.className = "button-primary";
  const back = button("前へ", () => seek(position - 1));
  const next = button("次へ", () => seek(position + 1));
  const reset = button("最初へ", () => {
    yaw = pitch = 0;
    seek(0);
  });
  const speed = el("select", { id: "protein-speed" },
    [0.5, 1, 2].map(value => el("option", { value, text: `${value}倍` })));
  speed.value = "1";
  const slider = el("input", { type: "range", min: 0, step: 1, id: "protein-position" });
  slider.addEventListener("input", () => seek(slider.valueAsNumber));
  const counter = el("label", { for: "protein-position" });
  const location = el("p", { className: "protein-location" });
  const title = el("h3");
  const caption = el("p");
  const legend = el("p", { className: "protein-legend" });
  const sequence = el("div", { className: "protein-sequence" });
  const peptide = el("p", { className: "protein-chain" });
  const example = el("select", { id: "protein-example" }, [
    el("option", { value: "normal", text: "例1　3番目が UAU" }),
    el("option", { value: "early", text: "例2　3番目が UAA" }),
  ]);
  example.addEventListener("change", () => {
    model = synthesis(example.value);
    seek(0);
  });
  const still = el("p", { text: "動きを減らす設定のため、再生時は場面ごとに切り替えます。" });
  still.hidden = !motion.matches;
  container.append(
    el("section", { className: "protein", "aria-label": "1. タンパク質合成を追う" }, [
      el("div", { className: "protein-chapters", role: "group", "aria-label": "場面を選ぶ" }, chapters),
      el("div", { className: "protein-layout" }, [
        el("div", { className: "protein-player" }, [
          ctx ? canvas : el("p", { text: "Canvasが使えないため、各場面の説明と配列を表示します。" }),
          el("div", { className: "protein-timeline" }, [counter, slider]),
          el("div", { className: "protein-controls" }, [
            play, back, next, reset, el("label", { for: "protein-speed" }, [document.createTextNode("速さ "), speed]),
          ]),
          ...(ctx ? [el("div", { className: "protein-view" }, [toggle, center, hint])] : []),
          still,
        ]),
        el("div", { className: "protein-caption" }, [
          location, el("div", { role: "status", "aria-atomic": "true" }, [title, caption]),
          legend, sequence, peptide,
          el("label", { for: "protein-example", text: "配列を選ぶ（最初に戻る）" }), example,
        ]),
      ]),
    ]),
    el("section", { className: "panel" }, [
      el("h3", { text: "2. 運ぶ、つなぐ、次へ進む" }),
      el("p", { text: "「翻訳」を選び、「次へ」でコマを送ってみましょう。tRNAが運んできた金色の球が、いつ鎖の一部になるかに注目してください。模式図に切り替えると、球の中にアミノ酸の略号が現れます。この3文字はmRNAの3塩基とは別のものです。" }),
      el("p", { text: "開始tRNAはP部位から出発します。次のtRNAはA部位に入り、鎖を受け取ってP部位へ。空のtRNAはE部位から出ます。鎖はN末端からC末端へ伸び、実際には大サブユニットのトンネルを通ります。図では結合の順を見せるため鎖を露出させています。" }),
    ]),
    el("section", { className: "panel" }, [
      el("h3", { text: "3. 1文字違うと、どこまで伸びる？" }),
      el("p", { text: "例1の3番目はUAU（チロシン）、例2はUAA（終止）です。最後の2つのアミノ酸はどうなるでしょう。鎖の長さを予想してから、例を切り替えて「終結」で比べてください。" }),
      el("a", { href: "lesson.html?id=hs-bio-metabolism#fold", text: "別の長い鎖で、タンパク質の折りたたみを見る →" }),
    ]),
  );

  let lastVisible;
  function draw() {
    const step = model.steps[position];
    const fraction = step.seconds && !motion.matches ? elapsed / step.seconds : 0;
    if (spatial) movie(model, step, fraction, position + fraction, yaw, pitch);
    else if (ctx) drawScene(ctx, model, step, fraction);
    const copying = step.phase === "転写" || step.phase === "核内";
    const copied = step.index * 3 + (step.event === "copy" ? Math.floor(fraction * 3) : 0);
    const visible = copying ? copied : 18;
    if (lastVisible === visible) return;
    lastVisible = visible;
    const rows = [
      ["鋳型DNA　3′ → 5′", model.dna, 18],
      [copying ? "RNA　5′ → 3′" : "mRNA　5′ → 3′", model.rna, visible],
    ];
    sequence.replaceChildren();
    for (const [name, bases, length] of rows) {
      const triplets = bases.map((triplet, i) => {
        const current = step.event === "shift" ? step.index + 1 : step.index;
        const active = step.phase !== "核外輸送" && step.phase !== "核内" && current === i;
        const text = triplet.slice(0, Math.max(0, length - i * 3)).padEnd(3, "·");
        return el(active ? "mark" : "span", { text });
      });
      sequence.append(el("strong", { text: name }), el("div", {}, triplets));
    }
  }

  function update() {
    const step = model.steps[position];
    chapters.forEach((node, i) => node.setAttribute("aria-current", phases[i] === step.phase ? "step" : "false"));
    counter.textContent = `コマ ${position + 1} / ${model.steps.length}`;
    slider.max = model.steps.length - 1;
    slider.value = position;
    slider.setAttribute("aria-valuetext", `${position + 1}コマ目：${step.title}`);
    back.disabled = position === 0;
    next.disabled = position === model.steps.length - 1;
    location.textContent = `${spatial ? "立体映像" : ctx ? "模式図" : "解説"}　/　${step.phase}`;
    legend.hidden = !spatial;
    legend.textContent = legends[step.phase];
    title.textContent = step.title;
    caption.textContent = step.text;
    const chain = model.chain.slice(0, step.count).map(([symbol]) => symbol);
    peptide.textContent = step.event === "init" ? "開始tRNAにメチオニンが結合しています。"
      : `鎖の長さ：${step.count}個　${chain.join(" – ")}　ペプチド結合：${Math.max(0, step.count - 1)}本`;
    lastVisible = undefined;
    draw();
  }

  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = null;
    play.textContent = "再生";
  }
  function seek(target) {
    pause();
    position = target;
    elapsed = 0;
    update();
  }
  function tick(now) {
    if (document.hidden) return pause();
    if (previous !== null && now - previous < 1000 / 30 - 1) {
      frame = requestAnimationFrame(tick);
      return;
    }
    if (previous !== null) elapsed += Math.min(now - previous, 100) * Number(speed.value) / 1000;
    previous = now;
    const duration = model.steps[position].seconds;
    if (elapsed >= duration) {
      elapsed -= duration;
      position++;
      update();
      if (next.disabled) return pause();
    } else if (!motion.matches) {
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  motion.addEventListener("change", () => {
    still.hidden = !motion.matches;
    seek(position);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  update();
}
