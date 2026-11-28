import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const catalogue = JSON.parse(await readFile(new URL("../curriculum/catalogue.json", import.meta.url), "utf8"));
const sources = JSON.parse(await readFile(new URL("../curriculum/sources.json", import.meta.url), "utf8"));

// 描画処理とルート分岐を検査する最小のDOM代替。実ブラウザーの検証ではない。
class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.text = "";
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; this.text = ""; }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  focus() { globalThis.document.activeElement = this; }
  set textContent(text) { this.text = text; this.children = []; }
  get textContent() { return this.text + this.children.map((child) => child.textContent).join(""); }
}

function nodes(root, predicate) {
  return [root, ...root.children.flatMap((child) => nodes(child, () => true))].filter(predicate);
}

function environment(t, elements, extra = {}) {
  const document = {
    baseURI: "http://localhost/",
    title: "",
    hidden: false,
    activeElement: null,
    listeners: {},
    getElementById: (id) => elements[id],
    createElement: (tag) => new Element(tag),
    createTextNode: (text) => Object.assign(new Element("#text"), { textContent: text }),
    addEventListener(type, listener) { this.listeners[type] = listener; },
  };
  const globals = {
    document,
    fetch: async (url) => {
      const path = new URL(url).pathname;
      assert.ok(["/data/catalogue.json", "/data/sources.json"].includes(path), path);
      return new Response(JSON.stringify(path.endsWith("/catalogue.json") ? catalogue : sources));
    },
    ...extra,
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  return document;
}

test("学習マップは大学・発展テーマを描画し、実装済み教材と空の結果を絞り込む（DOM代替）", async (t) => {
  const form = new Element("form");
  form.elements = { stage: new Element("select"), field: new Element("select") };
  form.values = { stage: "all", field: "all", status: "all", query: "" };
  const results = new Element("div");
  const count = new Element("p");
  const status = new Element("p");
  environment(t, { filters: form, results, "result-count": count, "load-status": status }, {
    FormData: class {
      constructor(form) { this.values = form.values; }
      get(key) { return this.values[key]; }
    },
  });
  await import("../site/js/map-page.js");
  assert.equal(status.textContent, "");
  assert.equal(count.textContent, "36件中 36件を表示（うち実装済み 10件）。");
  assert.deepEqual(form.elements.stage.children.map((option) => option.attributes.value), ["university", "advanced"]);
  assert.deepEqual(nodes(results, (node) => node.tag === "h2").map((node) => node.textContent), ["大学（25件）", "発展テーマ（大学以上）（11件）"]);
  assert.equal(nodes(results, (node) => node.tag === "article").length, 36);
  assert.deepEqual(nodes(results, (node) => node.className === "open-lesson").map((n) => n.attributes.href), [
    "lesson.html?id=adv-mandelbrot-julia",
    "lesson.html?id=adv-game-of-life",
    "lesson.html?id=adv-lorenz-attractor",
    "lesson.html?id=adv-double-pendulum",
    "lesson.html?id=adv-n-body-gravity",
    "lesson.html?id=adv-rigid-body-rotation",
    "lesson.html?id=adv-hydrogen-orbitals",
    "lesson.html?id=adv-membrane-vibration",
    "lesson.html?id=adv-reaction-diffusion",
    "lesson.html?id=adv-ising-model",
  ]);
  assert.match(results.textContent, /ロケットの打ち上げと軌道投入（構想）/);

  form.values.status = "implemented";
  form.listeners.input();
  assert.equal(count.textContent, "36件中 10件を表示（うち実装済み 10件）。");
  assert.equal(nodes(results, (node) => node.tag === "article").length, 10);
  assert.match(results.textContent, /教材を開く：マンデルブロ集合とジュリア集合/);
  assert.match(results.textContent, /教材を開く：ライフゲーム（セル・オートマトン）/);
  assert.match(results.textContent, /教材を開く：ローレンツアトラクタ（カオス）/);
  assert.match(results.textContent, /教材を開く：二重振り子（カオス）/);
  assert.match(results.textContent, /教材を開く：重力多体問題（星や惑星の軌道）/);
  assert.match(results.textContent, /教材を開く：剛体の回転（テニスラケットの定理）/);
  assert.match(results.textContent, /教材を開く：水素原子の電子軌道/);
  assert.match(results.textContent, /教材を開く：膜の振動（固有モードと節線）/);
  assert.match(results.textContent, /教材を開く：反応拡散系（チューリングパターン）/);
  assert.match(results.textContent, /教材を開く：イジング模型（磁石の相転移）/);
  form.values.status = "all";
  form.values.stage = "advanced";
  form.values.query = "ロケット";
  form.listeners.input();
  assert.equal(nodes(results, (node) => node.tag === "article").length, 1);
  assert.match(results.textContent, /範囲は未定/);
});

test("ライフゲームは操作可能な格子と文字・数値の状態表示を持つ（DOM代替）", { timeout: 5000 }, async (t) => {
  const { main, doc } = await renderLesson(t, "adv-game-of-life");
  assert.equal(doc.title, "ライフゲーム（セル・オートマトン） | 動かして学ぶ理系");
  assert.match(main.textContent, /B3\/S23/);
  assert.match(main.textContent, /盤外は死亡/);
  const buttons = nodes(main, (node) => node.tag === "button");
  const cells = buttons.filter((button) => (button.className ?? "").includes("gol-cell"));
  assert.equal(cells.length, 400);
  assert.equal(cells[0].attributes.tabindex, "0");
  assert.equal(cells[1].attributes.tabindex, "-1");

  cells[0].listeners.keydown({ key: "ArrowRight", preventDefault() {} });
  assert.equal(cells[0].attributes.tabindex, "-1");
  assert.equal(cells[1].attributes.tabindex, "0");
  assert.equal(doc.activeElement, cells[1]);
  cells[1].listeners.click();
  assert.equal(cells[1].attributes["aria-pressed"], "true");
  assert.match(main.textContent, /世代 0 ／ 生存セル 1/);
  assert.match(nodes(main, (node) => node.tag === "pre")[0].textContent.split("\n")[0], /^01/);

  buttons.find((button) => button.textContent === "1世代進める").listeners.click();
  assert.match(main.textContent, /世代 1 ／ 生存セル 0/);
  buttons.find((button) => button.textContent === "初期化（全セルを消す）").listeners.click();
  assert.match(main.textContent, /世代 0 ／ 生存セル 0/);
});

test("ライフゲームは自動開始せず、停止・手動送り・非表示でタイマーを止める（DOM代替）", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const main = new Element("main");
  const doc = environment(t, {}, { matchMedia: () => ({ matches: true }) });
  const { mount } = await import("../site/js/lessons/game-of-life/view.js");
  mount(main);
  const buttons = nodes(main, (node) => node.tag === "button");
  const button = (text) => buttons.find((node) => node.textContent === text);
  const readout = nodes(main, (node) => node.className === "gol-readout")[0];
  assert.match(main.textContent, /動きを減らす設定が有効/);
  button("ブリンカーを配置").listeners.click();
  t.mock.timers.tick(2100);
  assert.equal(readout.textContent, "世代 0 ／ 生存セル 3");

  button("再生").listeners.click();
  assert.equal(button("再生").disabled, true);
  assert.equal(button("停止").disabled, false);
  t.mock.timers.tick(700);
  assert.equal(readout.textContent, "世代 1 ／ 生存セル 3");
  button("停止").listeners.click();
  t.mock.timers.tick(2100);
  assert.equal(readout.textContent, "世代 1 ／ 生存セル 3");

  button("再生").listeners.click();
  button("1世代進める").listeners.click();
  t.mock.timers.tick(2100);
  assert.equal(readout.textContent, "世代 2 ／ 生存セル 3");

  button("再生").listeners.click();
  doc.hidden = true;
  doc.listeners.visibilitychange();
  assert.equal(button("再生").disabled, false);
  assert.equal(button("停止").disabled, true);
  assert.match(main.textContent, /ページが非表示になったため停止/);
  doc.hidden = false;
  doc.listeners.visibilitychange();
  t.mock.timers.tick(2100);
  assert.equal(readout.textContent, "世代 2 ／ 生存セル 3");

  button("再生").listeners.click();
  button("初期化（全セルを消す）").listeners.click();
  t.mock.timers.tick(2100);
  assert.equal(readout.textContent, "世代 0 ／ 生存セル 0");
});

async function renderLesson(t, id) {
  const main = new Element("main");
  const rendered = Promise.withResolvers();
  main.replaceChildren = (...children) => { main.children = children; rendered.resolve(); };
  const doc = environment(t, { "lesson-main": main }, { location: { search: `?id=${encodeURIComponent(id)}` } });
  await import(`../site/js/lesson-page.js?test=${encodeURIComponent(id)}`);
  await rendered.promise;
  await new Promise((resolve) => setImmediate(resolve));
  return { main, doc };
}

test("削除した8教材の旧URLは見つからない表示と戻るリンクになる（DOM代替）", { timeout: 5000 }, async (t) => {
  for (const id of ["es-math-fractions", "es-sci-energy", "es-sci-earth", "hs-phys-electric-field", "ms-chem-atoms-reactions", "ms-bio-heredity-ecosystem", "ms-tech-information", "ms-math-functions"]) {
    await t.test(id, async (t) => {
      const { main, doc } = await renderLesson(t, id);
      assert.match(doc.title, /^見つかりません/);
      assert.match(main.textContent, /学習内容はありません/);
      assert.deepEqual(nodes(main, (node) => node.tag === "a").map((node) => node.attributes.href), ["./"]);
    });
  }
});

test("大学・発展テーマへの直リンクは準備中の説明だけを表示する（DOM代替）", { timeout: 5000 }, async (t) => {
  for (const id of ["u-phys-electromagnetism", "u-math-calculus", "adv-rocket-orbits"]) {
    await t.test(id, async (t) => {
      const { main, doc } = await renderLesson(t, id);
      assert.equal(doc.title, `${catalogue.units.find((u) => u.id === id).name} | 動かして学ぶ理系`);
      assert.match(main.textContent, /この教材は準備中です。仮のシミュレーションは表示しません。/);
      assert.equal(nodes(main, (node) => node.className === "lesson-body").length, 0);
    });
  }
});
