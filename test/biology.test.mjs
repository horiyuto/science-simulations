import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { biologyTopics } from "../site/js/lessons/biology-topics.js";
import { biologyMovie } from "../site/js/lessons/biology-scenes.js";
import { moleculeMovie } from "../site/js/lessons/protein-movie.js";
import { synthesis } from "../site/js/models/protein-synthesis.js";
import { cohort, embryo, foldingChain, growingChain, population } from "../site/js/models/biology.js";

test("生物基礎10・生物21の観察例を重複なく、照合した紙面ページと対応させる", async () => {
  const load = async name => JSON.parse(await readFile(new URL(`../curriculum/${name}.json`, import.meta.url), "utf8"));
  const catalogue = await load("catalogue");
  const sources = await load("sources");
  const ids = new Set();
  for (const [subject, total] of [["生物基礎", 10], ["生物", 21]]) {
    const units = catalogue.units.filter(u => u.field === "biology" && u.subject === subject);
    let count = 0;
    for (const unit of units) {
      const topics = biologyTopics[unit.id];
      const ref = unit.sources[0];
      const source = sources.sources.find(s => s.id === ref.source_id);
      const record = source.reviewed_items.find(item => item.locator === ref.locator);
      assert.deepEqual(topics.map(item => item.page), record.pages);
      for (const item of topics) {
        assert.ok(!ids.has(item.id), item.id);
        ids.add(item.id);
        count++;
      }
    }
    assert.equal(count, total);
  }
});

test("全観察例と核外輸送を含む合成の各段階が有限の座標で描画される（Canvas代替）", t => {
  const frames = new Set();
  const gradient = () => ({ addColorStop() {} });
  const ctx = {
    canvas: { width: 1152, height: 736 },
    createRadialGradient: gradient, createLinearGradient: gradient,
    setTransform() {}, fillRect() {}, fillText(text) { frames.add(text); }, beginPath() {}, arc() {}, fill() {},
    drawImage(sprite, x, y, width, height) {
      if (!sprite || !Number.isFinite(x + y + width + height)) assert.fail("描画対象または投影座標が不正です");
    },
  };
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  const render = biologyMovie(ctx);
  for (const topic of Object.values(biologyTopics).flat()) {
    frames.clear();
    render(topic, 0.65, 0, 0);
    const title = { translation: "翻訳", transcription: "転写" }[topic.id] ?? topic.title;
    assert.ok(frames.has(title), topic.id);
  }
  const movie = moleculeMovie(ctx);
  const model = synthesis("normal");
  for (const [i, step] of model.steps.entries()) {
    frames.clear();
    movie(model, step, 0.5, i + 0.5, 0, 0);
    assert.ok(frames.has(step.title), step.event);
  }
});

test("架空の鎖は伸長後に60残基を保ち、折りたたみ中も隣接距離が一定", () => {
  assert.equal(growingChain(0).count, 1);
  assert.equal(growingChain(0.3).count, 31);
  assert.equal(growingChain(0.6).count, 60);
  for (const t of [0, 0.35, 0.7, 1]) {
    const points = foldingChain(t);
    assert.equal(points.length, 60);
    for (let i = 1; i < points.length; i++) {
      const distance = Math.hypot(...points[i].map((v, k) => v - points[i - 1][k]));
      assert.ok(Math.abs(distance - 11) < 1e-10);
    }
  }
});

test("卵割は総体積を保ち、選択の例では一世代で2対1、個体群は収容力の半分を通る", () => {
  for (const [t, n] of [[0, 1], [0.25, 2], [0.5, 4], [1, 8]]) {
    const { cells, radius } = embryo(t);
    assert.equal(cells, n);
    assert.ok(Math.abs(n * radius ** 3 - 102 ** 3) < 1e-8);
  }
  assert.deepEqual(cohort(0.25), { generation: 1, round: 21, spiked: 11 });
  assert.equal(population(0), 4);
  assert.equal(population(Math.log(11) / 6), 24);
  for (const model of [embryo, population, cohort, foldingChain, growingChain]) {
    for (const t of [-0.1, 1.1, NaN, Infinity]) assert.throws(() => model(t), RangeError);
  }
});
