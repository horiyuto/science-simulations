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

const IMPLEMENTED = ["adv-mandelbrot-julia", "adv-game-of-life", "adv-lorenz-attractor", "adv-double-pendulum", "adv-n-body-gravity", "adv-rigid-body-rotation", "adv-hydrogen-orbitals", "adv-membrane-vibration", "adv-reaction-diffusion", "adv-ising-model", "analytic-continuation"];
// 2026年12月18日の所有者の依頼で、関心テーマとして追加した生物のテーマ。
const HIGH_SCHOOL_BIOLOGY = ["hs-bio-life", "hs-bio-regulation", "hs-bio-diversity", "hs-bio-evolution", "hs-bio-metabolism", "hs-bio-expression", "hs-bio-response", "hs-bio-ecology"];
const BIOLOGY = ["protein-synthesis", ...HIGH_SCHOOL_BIOLOGY];
const REMOVED_SCHOOL_LESSONS = ["es-math-fractions", "es-sci-energy", "es-sci-earth", "hs-phys-electric-field", "ms-chem-atoms-reactions", "ms-bio-heredity-ecosystem", "ms-tech-information", "ms-math-functions"];
const REMOVED_UNIVERSITY = ["u-math-calculus", "u-math-differential-equations", "u-phys-electromagnetism", "u-phys-quantum", "u-chem-organic", "u-eng-chemical-process"];

test("テーマ一覧は検査をすべて通る", () => {
  assert.deepEqual(check(catalogue), []);
});

test("学校・大学の段階と項目を出さず、分野だけで分類する", () => {
  for (const key of ["stages", "name_kinds", "institution_levels"]) assert.equal(catalogue[key], undefined, key);
  assert.equal(catalogue.units.length, 22);
  for (const unit of catalogue.units) {
    if (!HIGH_SCHOOL_BIOLOGY.includes(unit.id)) assert.doesNotMatch(unit.id, /^(es|ms|hs|u)-/);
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
  for (const other of catalogue.units.filter((u) => u.id !== "ai-datacenter" && !BIOLOGY.includes(u.id))) {
    assert.equal(other.source_status, "no_source", other.id);
  }
});

test("生物のテーマは関心テーマとして記録し、高校生物は解説の見出し、タンパク質合成は参考資料の部分照合だけを出典にする", () => {
  assert.deepEqual(catalogue.units.filter((u) => u.field === "biology").map((u) => u.id), BIOLOGY);
  for (const id of BIOLOGY) {
    const unit = findUnit(catalogue, id);
    assert.equal(unit.recorded_on, "2026-12-18", id);
    assert.equal(typeof unit.trigger, "string", id);
    assert.deepEqual(unit.summary, [], id);
    assert.ok(unit.related.length > 0, id);
    assert.deepEqual(unit.lesson, { status: "implemented", route: lessonRoute(id) });
  }
  for (const id of HIGH_SCHOOL_BIOLOGY) {
    const unit = findUnit(catalogue, id);
    assert.equal(unit.source_status, "headings_read", id);
    assert.deepEqual(unit.sources.map((s) => s.source_id), ["mext-hs-science-biology"], id);
  }
  const protein = findUnit(catalogue, "protein-synthesis");
  assert.equal(protein.source_status, "reference_read");
  assert.deepEqual(protein.sources.map((s) => s.source_id), ["ncbi-standard-code", "openstax-translation", "pdb101-nucleosome"]);
  for (const id of ["hs-bio-life", "hs-bio-metabolism", "hs-bio-expression"]) {
    assert.ok(protein.related.includes(id), id);
    assert.ok(findUnit(catalogue, id).related.includes("protein-synthesis"), id);
  }
});

test("見出しの照合と科学資料の部分照合を混同しない", () => {
  const bad = clone(catalogue);
  const school = findUnit(bad, "hs-bio-life");
  const protein = findUnit(bad, "protein-synthesis");
  school.source_status = "reference_read";
  protein.sources[0].locator = "未照合の箇所";
  const errors = check(bad);
  for (const unit of [school, protein]) {
    assert.ok(errors.some((message) => message.includes(unit.id) && message.includes("部分照合記録")), unit.id);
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

test("図ありの20件だけが登録され、削除した8教材・大学の項目は検索でも登録でも見つからない", () => {
  assert.deepEqual([...registryIds].sort(), [...IMPLEMENTED, ...BIOLOGY].sort());
  for (const id of [...IMPLEMENTED, ...BIOLOGY]) assert.deepEqual(findUnit(catalogue, id).lesson, { status: "implemented", route: lessonRoute(id) });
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
  assert.deepEqual(filterUnits(units, { field: "math" }).map((u) => u.id), ["adv-mandelbrot-julia", "adv-lorenz-attractor", "analytic-continuation"]);
  assert.deepEqual(filterUnits(units, { field: "information" }).map((u) => u.id), ["adv-game-of-life"]);
  assert.deepEqual(filterUnits(units, { field: "technology" }).map((u) => u.id), ["ai-datacenter"]);
  assert.deepEqual(filterUnits(units, { status: "implemented" }).map((u) => u.id), [...IMPLEMENTED, ...BIOLOGY]);
  assert.deepEqual(filterUnits(units, { status: "planned" }).map((u) => u.id), ["adv-rocket-orbits", "ai-datacenter"]);
  assert.deepEqual(filterUnits(units, { query: "マンデルブロ" }).map((u) => u.id), ["adv-mandelbrot-julia"]);
  assert.deepEqual(filterUnits(units, { field: "earth_space", query: "ロケット" }).map((u) => u.id), ["adv-rocket-orbits"]);
  assert.deepEqual(filterUnits(units, { query: "業界地図" }).map((u) => u.id), ["ai-datacenter"]);
  assert.deepEqual(filterUnits(units, { query: "ＧＰＵ 液冷" }).map((u) => u.id), ["ai-datacenter"]);
  assert.deepEqual(filterUnits(units, { field: "biology", query: "DNA タンパク質合成" }).map((u) => u.id), ["protein-synthesis", "hs-bio-life", "hs-bio-expression"]);
  assert.deepEqual(filterUnits(units, { query: "動物の行動" }).map((u) => u.id), ["hs-bio-response"]);
  const withSummary = clone(units);
  withSummary[1].summary = ["検査用のまとめキーワード"];
  assert.deepEqual(filterUnits(withSummary, { query: "まとめキーワード" }).map((u) => u.id), [withSummary[1].id]);
  assert.deepEqual(filterUnits(units, { query: "マクスウェル" }), []);
  assert.deepEqual(filterUnits(units, { query: "存在しないキーワードxyz" }), []);
  assert.deepEqual(filterUnits(units, { field: "biology" }).map((u) => u.id), BIOLOGY);
  assert.equal(findUnit(catalogue, "no-such-id"), null);
  assert.equal(findUnit(catalogue, null), null);
  assert.equal(findUnit(catalogue, ""), null);
});
