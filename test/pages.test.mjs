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
  assert.equal(count.textContent, "37件中 37件を表示（うち実装済み 11件）。");
  assert.deepEqual(form.elements.stage.children.map((option) => option.attributes.value), ["university", "advanced"]);
  assert.deepEqual(nodes(results, (node) => node.tag === "h2").map((node) => node.textContent), ["大学（25件）", "発展テーマ（大学以上）（12件）"]);
  assert.equal(nodes(results, (node) => node.tag === "article").length, 37);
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
    "lesson.html?id=adv-analytic-continuation",
  ]);
  assert.match(results.textContent, /ロケットの打ち上げと軌道投入（構想）/);

  form.values.status = "implemented";
  form.listeners.input();
  assert.equal(count.textContent, "37件中 11件を表示（うち実装済み 11件）。");
  assert.equal(nodes(results, (node) => node.tag === "article").length, 11);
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
  assert.match(results.textContent, /教材を開く：解析接続（べき級数をつないで関数を延ばす）/);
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

test("解析接続は円をつなぐ操作と、一周で変わる値を文字・数値で示す（DOM代替）", { timeout: 5000 }, async (t) => {
  const { main, doc } = await renderLesson(t, "adv-analytic-continuation");
  assert.equal(doc.title, "解析接続（べき級数をつないで関数を延ばす） | 動かして学ぶ理系");
  const headings = nodes(main, (node) => node.tag === "h2" || node.tag === "h3").map((node) => node.textContent);
  for (const heading of ["1. べき級数は「円の中」でしか使えない", "2. 円をつないで関数を延ばす", "3. 一周すると値が変わる？（多価関数とリーマン面）", "4. モデルの前提と限界"]) {
    assert.ok(headings.includes(heading), heading);
  }
  assert.match(main.textContent, /Canvas 2D を利用できないため、図は表示できません/);
  const byId = (id) => nodes(main, (node) => node.attributes?.id === id)[0];
  const buttons = nodes(main, (node) => node.tag === "button");
  const button = (text) => buttons.find((node) => node.textContent === text);
  const [plane] = nodes(main, (node) => node.tag === "canvas");
  const chainInfo = byId("ac-chain");
  assert.match(chainInfo.textContent, /円の数 1（最大 24）/);
  assert.equal(button("1つ戻る").disabled, true);
  assert.match(main.textContent, /一価なので/);

  plane.listeners.keydown({ key: "Enter", preventDefault() {} });
  assert.match(chainInfo.textContent, /円の数 2/);
  plane.listeners.keydown({ key: "Backspace", preventDefault() {} });
  assert.match(chainInfo.textContent, /円の数 1/);

  const example = byId("ac-example");
  example.value = "log";
  example.listeners.change();
  for (let i = 0; i < 8; i += 1) button("反時計回りに 45°").listeners.click();
  assert.match(chainInfo.textContent, /円の数 9/);
  assert.match(main.textContent, /最新の円の級数では 0\.0000 \+ 6\.2832i。差 0\.0000 \+ 6\.2832i（= 2πi）/);
  assert.match(main.textContent, /z = 0（分岐点） のまわり \+360°（1 周）/);
  assert.match(main.textContent, /円1と円9（差 0\.0000 \+ 6\.2832i（= 2πi））/);
  assert.match(byId("ac-probe").textContent, /円1・2・3の級数では f\(z\) = 0\.0000 \+ 0\.7854i、円9の級数では f\(z\) = 0\.0000 \+ 7\.0686i/);
  assert.match(byId("ac-surface-info").textContent, /高さ＝Im log z.*最新の円（円9）の中心 1\.000 \+ 0\.000i の高さ 6\.283/);
  button("1つ戻る").listeners.click();
  assert.match(chainInfo.textContent, /円の数 8/);

  const re = byId("ac-cursor-re");
  const im = byId("ac-cursor-im");
  re.value = "5";
  im.value = "5";
  button("十字の点を新しい中心にする").listeners.click();
  assert.match(main.textContent, /最新の円の外の点です/);
  re.value = "";
  re.listeners.change();
  assert.match(main.textContent, /有限の数値を入力してください/);
  assert.equal(re.value, "5");
  re.value = "5000";
  re.listeners.change();
  assert.match(main.textContent, /−1000〜1000 の範囲で入力してください/);
  assert.equal(re.value, "5");
  re.value = "1000";
  re.listeners.change();
  plane.listeners.keydown({ key: "ArrowRight", preventDefault() {} });
  assert.match(main.textContent, /−1000〜1000 の範囲で動かしてください/);
  assert.equal(re.value, "1000");
  re.value = "5";
  re.listeners.change();

  const mode = byId("ac-mode");
  const terms = byId("ac-terms");
  assert.equal(terms.disabled, true);
  mode.value = "partial";
  mode.listeners.change();
  assert.equal(terms.disabled, false);
  terms.value = "80";
  terms.listeners.input();
  assert.match(byId("ac-probe").textContent, /最新の円（円8）の最初の 80 項の和 S = .*1 以上なので、項を増やしても収束しません/);

  button("√z で原点のまわりを 2 周する").listeners.click();
  assert.match(chainInfo.textContent, /円の数 17/);
  assert.match(main.textContent, /最初の円の級数では 1\.0000 \+ 0\.0000i、最新の円の級数では 1\.0000 \+ 0\.0000i。差は 0（一致）/);
  assert.match(main.textContent, /\+720°（2 周）/);
  assert.match(byId("ac-surface-info").textContent, /高さ＝Re √z/);

  // log z で中心を (999, 999) まで延ばし、45° を 2 回進めると、次の行き先 (−1412.8, 0) は十字の範囲の外になる。
  example.value = "log";
  example.listeners.change();
  for (const [x, y] of [[1.9, 0], [3.61, 0], [6.859, 0], [13.03, 0], [24.76, 0], [47.05, 0], [89.39, 0], [169.8, 0], [322.7, 0], [613.1, 0], [1000, 400], [999, 999]]) {
    re.value = String(x);
    im.value = String(y);
    button("十字の点を新しい中心にする").listeners.click();
  }
  assert.match(chainInfo.textContent, /円の数 13/);
  button("反時計回りに 45°").listeners.click();
  assert.deepEqual([re.value, im.value], ["-999", "999"]);
  button("反時計回りに 45°").listeners.click();
  assert.match(chainInfo.textContent, /円の数 15/);
  assert.match(main.textContent, /次の一歩の行き先は十字の範囲（実部・虚部とも −1000〜1000）の外なので、十字は動かしていません/);
  assert.deepEqual([re.value, im.value], ["-999", "999"]);
});
