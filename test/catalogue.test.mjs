import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { isValidDate, validateCatalogue } from "../scripts/catalogue-check.mjs";
import { lessonRegistry, lessonRoute } from "../site/js/lessons/registry.js";
import { filterUnits, findUnit } from "../site/js/catalogue.js";

const root = new URL("../", import.meta.url);
const catalogue = JSON.parse(await readFile(new URL("curriculum/catalogue.json", root), "utf8"));
const sources = JSON.parse(await readFile(new URL("curriculum/sources.json", root), "utf8"));
const registryIds = Object.keys(lessonRegistry);
const clone = (x) => structuredClone(x);
const check = (cat, ids = registryIds) => validateCatalogue({ catalogue: cat, sources, registryIds: ids });

const IMPLEMENTED = ["adv-mandelbrot-julia", "adv-game-of-life", "adv-lorenz-attractor", "adv-double-pendulum", "adv-n-body-gravity", "adv-rigid-body-rotation", "adv-hydrogen-orbitals", "adv-membrane-vibration", "adv-reaction-diffusion", "adv-ising-model"];
const REMOVED_SCHOOL_LESSONS = ["es-math-fractions", "es-sci-energy", "es-sci-earth", "hs-phys-electric-field", "ms-chem-atoms-reactions", "ms-bio-heredity-ecosystem", "ms-tech-information", "ms-math-functions"];
const REMOVED_UNIVERSITY = ["u-math-calculus", "u-math-differential-equations", "u-phys-electromagnetism", "u-phys-quantum", "u-chem-organic", "u-eng-chemical-process"];

test("テーマ一覧は検査をすべて通る", () => {
  assert.deepEqual(check(catalogue), []);
});

test("学校・大学の段階と項目を出さず、分野だけで分類する", () => {
  for (const key of ["stages", "name_kinds", "institution_levels"]) assert.equal(catalogue[key], undefined, key);
  assert.equal(catalogue.units.length, 12);
  for (const unit of catalogue.units) {
    assert.doesNotMatch(unit.id, /^(es|ms|hs|u)-/);
    for (const key of ["stage", "institution", "prerequisites", "name_kind", "official_unit_name", "grade_note"]) {
      assert.equal(Object.hasOwn(unit, key), false, `${unit.id}.${key}`);
    }
  }
  for (const id of REMOVED_UNIVERSITY) assert.equal(findUnit(catalogue, id), null, id);
  assert.ok(catalogue.fields.every((f) => catalogue.units.some((u) => u.field === f.id)));

  const bad = clone(catalogue);
  bad.stages = [{ id: "university", name: "大学" }];
  bad.units[0].stage = "university";
  bad.units[1].prerequisites = [];
  const errors = check(bad);
  assert.ok(errors.some((e) => e.includes("廃止した一覧 stages")));
  assert.ok(errors.some((e) => e.includes(bad.units[0].id) && e.includes("廃止した項目 stage")));
  assert.ok(errors.some((e) => e.includes(bad.units[1].id) && e.includes("廃止した項目 prerequisites")));
});

test("理系以外の話題として、本をきっかけにしたAIデータセンターのテーマを書誌だけで記録する", () => {
  const unit = findUnit(catalogue, "ai-datacenter");
  assert.equal(unit.field, "technology");
  assert.deepEqual(unit.lesson, { status: "planned" });
  assert.equal(unit.recorded_on, "2026-12-18");
  assert.match(unit.trigger, /AIデータセンター業界地図 2027/);
  assert.deepEqual(unit.summary, []);
  assert.equal(unit.source_status, "bibliographic_only");
  assert.deepEqual(unit.sources.map((s) => [s.source_id, s.locator]), [["takanashi-ai-datacenter-map-2027", null]]);
  const book = sources.sources.find((s) => s.id === "takanashi-ai-datacenter-map-2027");
  assert.equal(book.source_type, "book");
  assert.equal(book.review_status, "bibliographic_only");
  assert.equal(book.author, "高梨英樹");
  for (const other of catalogue.units.filter((u) => u.id !== "ai-datacenter")) {
    assert.equal(other.source_status, "no_source", other.id);
  }
});

test("検査は書誌だけの資料への該当箇所の記入と、別種の資料の流用を見つける", () => {
  const withPage = clone(catalogue);
  findUnit(withPage, "ai-datacenter").sources[0].locator = "p.10";
  assert.ok(check(withPage).some((e) => e.includes("p.10") && e.includes("本文と照合していない")));
  const wrongKind = clone(catalogue);
  findUnit(wrongKind, "ai-datacenter").sources[0].source_id = "mit-physics";
  assert.ok(check(wrongKind).some((e) => e.includes("mit-physics") && e.includes("書誌だけを記録した資料ではありません")));
});

test("検査は振り返り用の記録（記録日・きっかけ・まとめ）の誤りを見つける", () => {
  assert.equal(isValidDate("2026-12-18"), true);
  assert.equal(isValidDate("2028-02-29"), true);
  assert.equal(isValidDate("2026-02-29"), false);
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("2026/12/18"), false);
  assert.equal(isValidDate(null), false);

  const bad = clone(catalogue);
  bad.units[0].recorded_on = "2026-02-30";
  bad.units[1].trigger = "  ";
  bad.units[2].summary = ["要点", ""];
  bad.units[3].summary = "要点";
  delete bad.units[4].recorded_on;
  const errors = check(bad);
  assert.ok(errors.some((e) => e.includes(bad.units[0].id) && e.includes("2026-02-30")));
  assert.ok(errors.some((e) => e.includes(bad.units[1].id) && e.includes("きっかけ")));
  assert.ok(errors.some((e) => e.includes(bad.units[2].id) && e.includes("要点のまとめ")));
  assert.ok(errors.some((e) => e.includes(bad.units[3].id) && e.includes("要点のまとめ")));
  assert.ok(errors.some((e) => e.includes(bad.units[4].id) && e.includes("記録日")));

  const filled = clone(catalogue);
  filled.units[0].trigger = "検査用のきっかけ";
  filled.units[0].summary = ["検査用の要点1", "検査用の要点2"];
  assert.deepEqual(check(filled), []);
});

test("関連テーマは実在するIDだけを指し、自己参照・重複を検査で見つける", () => {
  assert.deepEqual(findUnit(catalogue, "adv-lorenz-attractor").related, ["adv-double-pendulum"]);
  assert.deepEqual(findUnit(catalogue, "adv-n-body-gravity").related, ["adv-rocket-orbits"]);
  const bad = clone(catalogue);
  bad.units[0].related = ["no-such-unit"];
  bad.units[1].related = [bad.units[1].id];
  bad.units[2].related = ["adv-ising-model", "adv-ising-model"];
  const errors = check(bad);
  assert.ok(errors.some((e) => e.includes(bad.units[0].id) && e.includes("no-such-unit")));
  assert.ok(errors.some((e) => e.includes(bad.units[1].id) && e.includes("自分自身")));
  assert.ok(errors.some((e) => e.includes(bad.units[2].id) && e.includes("関連テーマが重複")));
});

test("図ありのテーマは登録・ルート・ファイルが一致する", async () => {
  const implemented = catalogue.units.filter((u) => u.lesson.status === "implemented").map((u) => u.id).sort();
  assert.deepEqual(implemented, [...registryIds].sort());
  await access(new URL("site/lesson.html", root));
  for (const id of registryIds) {
    assert.equal(findUnit(catalogue, id).lesson.route, lessonRoute(id));
    await access(new URL(`site/js/lessons/${lessonRegistry[id].modulePath.slice(2)}`, root));
    const module = await lessonRegistry[id].load();
    assert.equal(typeof module.mount, "function");
    assert.ok(Array.isArray(module.notes.limits) && module.notes.limits.length > 0);
  }
});

test("図ありの10件だけが登録され、削除した8教材・大学の項目は検索でも登録でも見つからない", () => {
  assert.deepEqual([...registryIds].sort(), [...IMPLEMENTED].sort());
  for (const id of IMPLEMENTED) assert.deepEqual(findUnit(catalogue, id).lesson, { status: "implemented", route: lessonRoute(id) });
  assert.ok(catalogue.units.filter((u) => !registryIds.includes(u.id)).every((u) => u.lesson.status === "planned" && u.lesson.route === undefined));
  for (const id of [...REMOVED_SCHOOL_LESSONS, ...REMOVED_UNIVERSITY]) {
    assert.equal(findUnit(catalogue, id), null, id);
    assert.equal(lessonRegistry[id], undefined, id);
  }
});

test("検査は ID の重複を見つける", () => {
  const bad = clone(catalogue);
  bad.units.push(clone(bad.units[0]));
  assert.ok(check(bad).some((e) => e.includes("重複")));
});

test("検査は存在しない出典と、未読資料への該当箇所の記入を見つける", () => {
  const bad = clone(catalogue);
  bad.units[0].sources = [{ source_id: "no-such-source", locator: null, note: "x" }];
  bad.units[2].sources = [{ source_id: "mext-upper-secondary-2018", locator: "p.123", note: "検査用の不正な参照" }];
  const errors = check(bad);
  assert.ok(errors.some((e) => e.includes("no-such-source")));
  assert.ok(errors.some((e) => e.includes("p.123") && e.includes("本文未読")));
});

test("検査は空のページ登録でも、図の有無・ルート・準備中の食い違いを見つける", () => {
  const id = "adv-rocket-orbits";
  assert.ok(check(catalogue, []).some((e) => e.includes("図・シミュレーションありなのにページが登録されていません")));
  assert.ok(check(catalogue, [...registryIds, id]).some((e) => e.includes(id) && e.includes("準備中なのにページが登録")));
  const fixture = clone(catalogue);
  findUnit(fixture, id).lesson = { status: "implemented", route: lessonRoute(id) };
  assert.deepEqual(check(fixture, [...registryIds, id]), []);
  assert.ok(check(fixture, []).some((e) => e.includes(id) && e.includes("登録されていません")));
  findUnit(fixture, id).lesson.route = "wrong.html";
  assert.ok(check(fixture, [id]).some((e) => e.includes("ルートが不正")));
  const routeOnPlanned = clone(catalogue);
  const plannedId = "ai-datacenter";
  findUnit(routeOnPlanned, plannedId).lesson.route = lessonRoute(plannedId);
  assert.ok(check(routeOnPlanned).some((e) => e.includes(plannedId) && e.includes("準備中のテーマにルート")));
  assert.ok(check(catalogue, ["unknown-lesson"]).some((e) => e.includes("unknown-lesson")));
});

test("絞り込み：分野・図の有無・キーワード（きっかけ・まとめを含む）と空の結果", () => {
  const units = catalogue.units;
  assert.equal(filterUnits(units).length, units.length);
  assert.deepEqual(filterUnits(units, { field: "math" }).map((u) => u.id), ["adv-mandelbrot-julia", "adv-lorenz-attractor"]);
  assert.deepEqual(filterUnits(units, { field: "information" }).map((u) => u.id), ["adv-game-of-life"]);
  assert.deepEqual(filterUnits(units, { field: "technology" }).map((u) => u.id), ["ai-datacenter"]);
  assert.deepEqual(filterUnits(units, { status: "implemented" }).map((u) => u.id), IMPLEMENTED);
  assert.deepEqual(filterUnits(units, { status: "planned" }).map((u) => u.id), ["adv-rocket-orbits", "ai-datacenter"]);
  assert.deepEqual(filterUnits(units, { query: "マンデルブロ" }).map((u) => u.id), ["adv-mandelbrot-julia"]);
  assert.deepEqual(filterUnits(units, { field: "earth_space", query: "ロケット" }).map((u) => u.id), ["adv-rocket-orbits"]);
  assert.deepEqual(filterUnits(units, { query: "業界地図" }).map((u) => u.id), ["ai-datacenter"]);
  assert.deepEqual(filterUnits(units, { query: "ＧＰＵ 液冷" }).map((u) => u.id), ["ai-datacenter"]);
  const withSummary = clone(units);
  withSummary[1].summary = ["検査用のまとめキーワード"];
  assert.deepEqual(filterUnits(withSummary, { query: "まとめキーワード" }).map((u) => u.id), [withSummary[1].id]);
  assert.deepEqual(filterUnits(units, { query: "マクスウェル" }), []);
  assert.deepEqual(filterUnits(units, { query: "存在しないキーワードxyz" }), []);
  assert.deepEqual(filterUnits(units, { field: "biology" }), []);
  assert.equal(findUnit(catalogue, "no-such-id"), null);
  assert.equal(findUnit(catalogue, null), null);
  assert.equal(findUnit(catalogue, ""), null);
});
