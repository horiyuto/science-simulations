import { el } from "../ui.js";
import { cohort, embryo, growingChain, population } from "../models/biology.js";
import { biologyMovie } from "./biology-scenes.js";
import { biologyTopics } from "./biology-topics.js";
import { bindRotation } from "./protein-movie.js";
import { lessonRoute } from "./registry.js";

export const notes = {
  limitsHeading: "モデルの前提と限界",
  limits: [
  "高校理科の解説で確認したのは各項目の見出しです。各映像はその中の一つの現象に注目した独自の観察例で、実験や探究を含む全内容の代わりではありません。",
  "粒の大きさや色、位置、移動の速さは見やすさのために決めています。実測データや原子構造、特定の生物の再現ではありません。進行度は映像の中の位置で、実時間ではありません。",
  ],
};

function readout(id, t) {
  if (id === "population") return `個体数：${population(t)} ／ 環境収容力：48`;
  if (id === "selection") {
    const { generation, round, spiked } = cohort(t);
    return `第${generation}世代　丸型 ${round}・突起型 ${spiked}（相対適応度 2：1、割合から32個体に丸めて表示）`;
  }
  if (id === "development") return `細胞数：${embryo(t).cells}　球の体積の合計は一定`;
  if (id === "fold") {
    const { count, folding } = growingChain(t);
    const stage = folding === 1 ? "折りたたみ後" : folding > 0 ? "折りたたみ" : "合成中";
    return `${stage}　残基 ${count}個 ／ ペプチド結合 ${count - 1}本`;
  }
  return "";
}

export function mount(container, unit) {
  const topics = biologyTopics[unit.id];
  const linkedTopic = () => topics.find(item => `#${item.id}` === location.hash) ?? topics[0];
  let topic = linkedTopic();
  let t = 0, yaw = 0, pitch = 0, frame = null, previous = null;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = el("canvas", { width: 1152, height: 736, tabindex: 0, role: "img",
    "aria-label": "生物の立体観察。矢印キーで回転、Homeで視点を戻します。説明は図の後にあります。" });
  const ctx = canvas.getContext("2d");
  const movie = ctx && biologyMovie(ctx);
  const button = (text, action) => {
    const node = el("button", { text, type: "button" });
    node.addEventListener("click", action);
    return node;
  };
  const label = el("label", { for: "bio-time" });
  const slider = el("input", { type: "range", id: "bio-time", min: 0, max: 100, step: 1 });
  const title = el("h3"), before = el("p"), after = el("p"), question = el("p");
  const stats = el("p", { className: "protein-chain" });
  const source = el("p", { className: "protein-location" });
  const more = el("a", { href: lessonRoute("protein-synthesis"), text: "タンパク質合成を詳しく見る →" });
  const play = button("再生", () => {
    if (frame !== null) return pause();
    if (document.hidden || motion.matches) return;
    if (t === 1) t = 0;
    play.textContent = "一時停止";
    frame = requestAnimationFrame(tick);
  });
  play.className = "button-primary";
  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = null;
    play.textContent = "再生";
  }
  function draw() {
    movie?.(topic, t, yaw, pitch);
    slider.value = Math.round(100 * t);
    label.textContent = `進行度 ${slider.value}%`;
    stats.textContent = readout(topic.id, t);
    stats.hidden = !stats.textContent;
  }
  function tick(now) {
    if (document.hidden || motion.matches) return pause();
    if (previous === null) previous = now;
    if (now - previous >= 32) {
      const duration = topic.id === "translation" ? 24000 : 10000;
      t = Math.min(1, t + Math.min(100, now - previous) / duration);
      previous = now;
      draw();
    }
    if (t === 1) return pause();
    frame = requestAnimationFrame(tick);
  }
  function seek(position) {
    pause();
    t = Math.min(1, Math.max(0, position));
    draw();
  }
  function reset() {
    yaw = pitch = 0;
    seek(0);
  }
  function center() {
    yaw = pitch = 0;
    draw();
  }
  bindRotation(canvas, (dx, dy) => {
    yaw += dx;
    pitch = Math.min(1.5, Math.max(-1.5, pitch + dy));
    draw();
  }, center);
  const choices = topics.map((item, i) => button(`${i + 1}　${item.name}`, () => choose(item)));
  function choose(item) {
    topic = item;
    choices.forEach((node, i) => node.setAttribute("aria-pressed", topics[i] === item));
    source.textContent = `${unit.subject}　／　解説 p.${item.page} の見出し`;
    title.textContent = item.title;
    before.textContent = item.before;
    after.textContent = item.after;
    question.textContent = item.question;
    more.hidden = !["translation", "transcription", "fold"].includes(item.id);
    reset();
  }
  const still = el("p", { text: "動きを減らす設定です。前へ・次へ、または進行度で観察できます。" });
  const refreshMotion = () => {
    pause();
    still.hidden = !motion.matches;
    play.disabled = motion.matches;
  };
  refreshMotion();
  motion.addEventListener("change", refreshMotion);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  window.addEventListener("hashchange", () => choose(linkedTopic()));
  slider.addEventListener("input", () => seek(slider.valueAsNumber / 100));
  container.append(
    el("section", { className: "protein", "aria-label": "1. 観察する現象を選ぶ" }, [
      el("div", { className: "bio-choices", role: "group", "aria-label": "観察項目" }, choices),
      el("div", { className: "protein-layout" }, [
        el("div", { className: "protein-player" }, [
          ctx ? canvas : el("p", { text: "Canvasが利用できません。文章で現象を確認してください。" }),
          el("div", { className: "protein-timeline" }, [label, slider]),
          el("div", { className: "protein-controls" }, [
            play, button("前へ", () => seek((Math.round(t * 100) - 10) / 100)),
            button("次へ", () => seek((Math.round(t * 100) + 10) / 100)), button("最初へ", reset),
          ]),
          el("div", { className: "protein-view" }, ctx ? [
            button("視点を戻す", center), el("span", { text: "ドラッグ・矢印キーで回転" }),
          ] : []),
          still,
        ]),
        el("div", { className: "protein-caption" }, [
          source, el("div", { role: "status" }, [title, before, after]), stats,
          el("h4", { text: "見比べよう" }), question, more,
        ]),
      ]),
    ]),
    el("p", {}, [el("a", { href: "./#field-biology", text: "生物のテーマ一覧に戻る" })]),
  );
  choose(topic);
}
