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

test("テーマ一覧は分野ごとに描画し、図ありのテーマ・本をきっかけにしたテーマ・空の結果を絞り込む（DOM代替）", async (t) => {
  const form = new Element("form");
  form.elements = { field: new Element("select") };
  form.values = { field: "all", status: "all", query: "" };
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
  assert.equal(count.textContent, "21件中 21件を表示（うち図あり 19件）。");
  assert.deepEqual(form.elements.field.children.map((option) => option.attributes.value), ["math", "physics", "chemistry", "biology", "earth_space", "information", "technology"]);
  assert.deepEqual(nodes(results, (node) => node.tag === "h2").map((node) => node.textContent), ["数学（2件）", "物理（5件）", "化学（1件）", "生物（9件）", "宇宙・地球（2件）", "情報（1件）", "テクノロジー・産業（1件）"]);
  assert.equal(nodes(results, (node) => node.tag === "article").length, 21);
  assert.equal(nodes(results, (n) => n.tag === "a" && n.attributes.href?.startsWith("lesson.html?id=hs-bio-") && n.attributes.href.includes("#")).length, 31);
  assert.deepEqual(nodes(results, (node) => node.className === "open-lesson").map((n) => n.attributes.href), [
    "lesson.html?id=adv-mandelbrot-julia",
    "lesson.html?id=adv-lorenz-attractor",
    "lesson.html?id=adv-double-pendulum",
    "lesson.html?id=adv-rigid-body-rotation",
    "lesson.html?id=adv-hydrogen-orbitals",
    "lesson.html?id=adv-membrane-vibration",
    "lesson.html?id=adv-ising-model",
    "lesson.html?id=adv-reaction-diffusion",
    "lesson.html?id=protein-synthesis",
    "lesson.html?id=hs-bio-life",
    "lesson.html?id=hs-bio-regulation",
    "lesson.html?id=hs-bio-diversity",
    "lesson.html?id=hs-bio-evolution",
    "lesson.html?id=hs-bio-metabolism",
    "lesson.html?id=hs-bio-expression",
    "lesson.html?id=hs-bio-response",
    "lesson.html?id=hs-bio-ecology",
    "lesson.html?id=adv-n-body-gravity",
    "lesson.html?id=adv-game-of-life",
  ]);
  assert.match(results.textContent, /ロケットの打ち上げと軌道投入（構想）/);

  form.values.status = "implemented";
  form.listeners.input();
  assert.equal(count.textContent, "21件中 19件を表示（うち図あり 19件）。");
  assert.equal(nodes(results, (node) => node.tag === "article").length, 19);
  assert.match(results.textContent, /図を開く：マンデルブロ集合とジュリア集合/);
  assert.match(results.textContent, /図を開く：ライフゲーム（セル・オートマトン）/);
  assert.match(results.textContent, /図を開く：ローレンツアトラクタ（カオス）/);
  assert.match(results.textContent, /図を開く：二重振り子（カオス）/);
  assert.match(results.textContent, /図を開く：重力多体問題（星や惑星の軌道）/);
  assert.match(results.textContent, /図を開く：剛体の回転（テニスラケットの定理）/);
  assert.match(results.textContent, /図を開く：水素原子の電子軌道/);
  assert.match(results.textContent, /図を開く：膜の振動（固有モードと節線）/);
  assert.match(results.textContent, /図を開く：反応拡散系（チューリングパターン）/);
  assert.match(results.textContent, /図を開く：イジング模型（磁石の相転移）/);
  assert.match(results.textContent, /図を開く：DNAからタンパク質へ/);
  assert.match(results.textContent, /図を開く：生物基礎 1｜生物の特徴/);
  form.values.status = "all";
  form.values.field = "earth_space";
  form.values.query = "ロケット";
  form.listeners.input();
  assert.equal(nodes(results, (node) => node.tag === "article").length, 1);
  assert.match(results.textContent, /範囲は未定/);

  form.values.field = "technology";
  form.values.query = "";
  form.listeners.input();
  assert.equal(nodes(results, (node) => node.tag === "article").length, 1);
  assert.match(results.textContent, /きっかけ本『AIデータセンター業界地図 2027』を読んだ。/);
  assert.match(results.textContent, /要点のまとめまだ書いていません。/);
  assert.match(results.textContent, /準備中：図・シミュレーションのページはまだありません。/);
  assert.equal(nodes(results, (node) => node.className === "open-lesson").length, 0);
  const book = nodes(results, (node) => node.tag === "a" && node.attributes.href === "https://www.amazon.co.jp/dp/B0H3H9MCBS");
  assert.deepEqual(book.map((node) => node.textContent), ["高梨英樹（著）「AIデータセンター業界地図 2027：生成AIを支える巨大インフラビジネス」（Kindle版）"]);

  form.values.field = "all";
  form.values.query = "存在しないキーワードxyz";
  form.listeners.input();
  assert.match(results.textContent, /条件に合うテーマはありません/);
});

test("高校生物は小項目を直に開け、手動送り・別項目への切替で状態を更新する（DOM代替）", async (t) => {
  const doc = environment(t, {}, {
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    location: { hash: "#fold" },
    window: new Element("window"),
  });
  doc.createElement = (tag) => Object.assign(new Element(tag), { getContext: () => null });
  const { mount, notes } = await import("../site/js/lessons/biology.js");
  assert.equal(notes.limitsHeading, "モデルの前提と限界");
  const main = new Element("main");
  mount(main, catalogue.units.find((unit) => unit.id === "hs-bio-metabolism"));
  const button = (text) => nodes(main, (n) => n.tag === "button" && n.textContent === text)[0];
  assert.match(main.textContent, /長い鎖が立体構造をとる/);
  assert.ok(button("再生").disabled);
  assert.deepEqual(nodes(main, (n) => n.tag === "a" && n.textContent === "生物のテーマ一覧に戻る").map((n) => n.attributes.href), ["./#field-biology"]);
  assert.deepEqual(nodes(main, (n) => n.tag === "a" && n.textContent === "タンパク質合成を詳しく見る →").map((n) => n.attributes.href), ["lesson.html?id=protein-synthesis"]);
  button("次へ").listeners.click();
  assert.match(main.textContent, /残基 11個 ／ ペプチド結合 10本/);
  location.hash = "#light";
  window.listeners.hashchange();
  assert.match(main.textContent, /葉緑体で光を受け取る/);
  assert.match(main.textContent, /進行度 0%/);
  assert.doesNotMatch(main.textContent, /残基 11個/);
});

test("タンパク質合成は図なしでも巻き戻し・比較ができ、非表示で再生を止める（DOM代替）", async (t) => {
  let pending = null;
  const doc = environment(t, {}, {
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    requestAnimationFrame: (callback) => { pending = callback; return 1; },
    cancelAnimationFrame: () => { pending = null; },
  });
  doc.createElement = (tag) => Object.assign(new Element(tag), { getContext: () => null });
  const { mount } = await import("../site/js/lessons/protein-synthesis.js");
  const main = new Element("main");
  mount(main);
  const click = (text) => nodes(main, (n) => n.tag === "button" && n.textContent === text)[0].listeners.click();
  assert.equal(pending, null);
  assert.match(main.textContent, /Canvasが使えない/);
  click("翻訳");
  assert.match(main.textContent, /リボソームが組み上がる/);
  click("次へ");
  click("次へ");
  assert.match(main.textContent, /鎖の長さ：1個/);
  click("次へ");
  assert.match(main.textContent, /鎖の長さ：2個/);
  click("前へ");
  assert.match(main.textContent, /鎖の長さ：1個/);
  click("再生");
  assert.equal(typeof pending, "function");
  doc.hidden = true;
  doc.listeners.visibilitychange();
  assert.equal(pending, null);
  doc.hidden = false;
  click("終結");
  assert.match(main.textContent, /鎖の長さ：5個/);
  const example = nodes(main, (n) => n.attributes.id === "protein-example")[0];
  example.value = "early";
  example.listeners.change();
  assert.match(main.textContent, /鎖の長さ：0個/);
  click("終結");
  click("次へ");
  assert.match(main.textContent, /ペプチド鎖が離れた/);
  assert.match(main.textContent, /鎖の長さ：2個/);
});

test("ライフゲームは操作可能な格子と文字・数値の状態表示を持つ（DOM代替）", { timeout: 5000 }, async (t) => {
  const { main, doc } = await renderLesson(t, "adv-game-of-life");
  assert.equal(doc.title, "ライフゲーム（セル・オートマトン） | 動かして振り返る 関心ノート");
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

test("削除した8教材と大学の項目の旧URLは見つからない表示と戻るリンクになる（DOM代替）", { timeout: 5000 }, async (t) => {
  for (const id of ["es-math-fractions", "es-sci-energy", "es-sci-earth", "hs-phys-electric-field", "ms-chem-atoms-reactions", "ms-bio-heredity-ecosystem", "ms-tech-information", "ms-math-functions", "u-math-calculus", "u-phys-electromagnetism"]) {
    await t.test(id, async (t) => {
      const { main, doc } = await renderLesson(t, id);
      assert.match(doc.title, /^見つかりません \| 動かして振り返る 関心ノート$/);
      assert.match(main.textContent, /テーマはありません/);
      assert.deepEqual(nodes(main, (node) => node.tag === "a").map((node) => node.attributes.href), ["./"]);
    });
  }
});

test("図が準備中のテーマへの直リンクは、ノートを開いた状態で示し仮の図を出さない（DOM代替）", { timeout: 5000 }, async (t) => {
  for (const id of ["adv-rocket-orbits", "ai-datacenter"]) {
    await t.test(id, async (t) => {
      const { main, doc } = await renderLesson(t, id);
      const unit = catalogue.units.find((u) => u.id === id);
      assert.equal(doc.title, `${unit.name} | 動かして振り返る 関心ノート`);
      assert.match(main.textContent, /このテーマの図・シミュレーションは準備中です。仮のシミュレーションは表示しません。/);
      assert.equal(nodes(main, (node) => node.className === "lesson-body").length, 0);
      const about = nodes(main, (node) => node.tag === "details");
      assert.equal(about.length, 1);
      assert.equal(about[0].attributes.open, "");
      assert.match(main.textContent, new RegExp(`記録日${unit.recorded_on}`));
      if (id === "ai-datacenter") {
        assert.match(nodes(main, (node) => node.className === "breadcrumb")[0].textContent, /テーマ一覧 ／ テクノロジー・産業/);
        assert.match(main.textContent, /きっかけ本『AIデータセンター業界地図 2027』を読んだ。/);
      }
    });
  }
});

test("図ありのテーマはノートを畳んで図を表示し、関連テーマへリンクする（DOM代替）", { timeout: 5000 }, async (t) => {
  const { main } = await renderLesson(t, "adv-lorenz-attractor");
  assert.equal(nodes(main, (node) => node.tag === "details")[0].attributes.open, undefined);
  assert.equal(nodes(main, (node) => node.className === "lesson-body").length, 1);
  const related = nodes(main, (node) => node.className === "related-list")[0];
  assert.deepEqual(nodes(related, (node) => node.tag === "a").map((node) => [node.attributes.href, node.textContent]), [
    ["lesson.html?id=adv-double-pendulum", "二重振り子（カオス）"],
  ]);
});
