import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { findCycles, validateCatalogue } from "../scripts/catalogue-check.mjs";
import { lessonRegistry, lessonRoute } from "../site/js/lessons/registry.js";
import { filterUnits, findUnit } from "../site/js/catalogue.js";

const root = new URL("../", import.meta.url);
const catalogue = JSON.parse(await readFile(new URL("curriculum/catalogue.json", root), "utf8"));
const sources = JSON.parse(await readFile(new URL("curriculum/sources.json", root), "utf8"));
const registryIds = Object.keys(lessonRegistry);
const clone = (x) => structuredClone(x);
const check = (cat, ids = registryIds) => validateCatalogue({ catalogue: cat, sources, registryIds: ids });

test("学習カタログは検査をすべて通る", () => {
  assert.deepEqual(check(catalogue), []);
});

test("大学・発展テーマのみを残し、小中高の段階・項目・前提リンクを出さない", () => {
  assert.deepEqual(catalogue.stages.map((s) => s.id), ["university", "advanced"]);
  assert.ok(catalogue.units.every((u) => ["university", "advanced"].includes(u.stage)));
  for (const stage of ["university", "advanced"]) {
    assert.ok(catalogue.units.some((u) => u.stage === stage), stage);
  }
  for (const field of ["math", "physics", "chemistry", "biology", "earth_space", "information", "engineering"]) {
    assert.ok(catalogue.units.some((u) => u.stage === "university" && u.field === field), field);
  }
  assert.ok(catalogue.fields.every((f) => catalogue.units.some((u) => u.field === f.id)));
  for (const unit of catalogue.units) {
    assert.doesNotMatch(unit.id, /^(es|ms|hs)-/);
    for (const id of unit.prerequisites) {
      assert.doesNotMatch(id, /^(es|ms|hs)-/);
      assert.ok(findUnit(catalogue, id), id);
    }
  }
  assert.deepEqual(findUnit(catalogue, "u-math-multivariable-vector").prerequisites, ["u-math-calculus"]);
  assert.deepEqual(findUnit(catalogue, "u-phys-electromagnetism").prerequisites, ["u-math-multivariable-vector"]);
  assert.deepEqual(findUnit(catalogue, "adv-mandelbrot-julia").prerequisites, ["u-math-complex"]);
});

test("独自テーマは公式名として表示しない", () => {
  for (const unit of catalogue.units) {
    assert.equal(unit.name_kind, "editorial_theme", unit.id);
    assert.equal(unit.official_unit_name, null, unit.id);
  }
});

test("発展テーマは特定大学の科目に対応づけず、出典を確認済みと見せない", () => {
  const advanced = catalogue.units.filter((u) => u.stage === "advanced");
  assert.ok(advanced.length > 0);
  for (const unit of advanced) {
    assert.equal(unit.institution, undefined, unit.id);
    assert.equal(unit.source_status, "no_source", unit.id);
  }
  const bad = clone(catalogue);
  bad.units.find((u) => u.stage === "advanced").institution = { name: "x", level: "unverified", level_note: "x" };
  assert.ok(check(bad).some((e) => e.includes("大学以外に institution")));
});

test("実装済みの教材は登録・ルート・ファイルが一致する", async () => {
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

test("実装済みの教材だけが登録され、削除した8教材は検索でも登録でも見つからない", () => {
  const expected = ["adv-mandelbrot-julia", "adv-game-of-life", "adv-lorenz-attractor", "adv-double-pendulum", "adv-n-body-gravity", "adv-rigid-body-rotation", "adv-hydrogen-orbitals", "adv-membrane-vibration", "adv-reaction-diffusion", "adv-ising-model", "adv-analytic-continuation"];
  assert.deepEqual([...registryIds].sort(), [...expected].sort());
  for (const id of expected) assert.deepEqual(findUnit(catalogue, id).lesson, { status: "implemented", route: lessonRoute(id) });
  assert.ok(catalogue.units.filter((u) => !registryIds.includes(u.id)).every((u) => u.lesson.status === "planned" && u.lesson.route === undefined));
  for (const id of ["es-math-fractions", "es-sci-energy", "es-sci-earth", "hs-phys-electric-field", "ms-chem-atoms-reactions", "ms-bio-heredity-ecosystem", "ms-tech-information", "ms-math-functions"]) {
    assert.equal(findUnit(catalogue, id), null, id);
    assert.equal(lessonRegistry[id], undefined, id);
  }
});

test("検査は ID の重複を見つける", () => {
  const bad = clone(catalogue);
  bad.units.push(clone(bad.units[0]));
  assert.ok(check(bad).some((e) => e.includes("重複")));
});

test("検査は存在しない出典・前提、未読資料への該当箇所の記入を見つける", () => {
  const bad = clone(catalogue);
  bad.units[0].sources = [{ source_id: "no-such-source", locator: null, note: "x" }];
  bad.units[1].prerequisites = ["no-such-unit"];
  bad.units[2].sources = [{ source_id: "mext-upper-secondary-2018", locator: "p.123", note: "検査用の不正な参照" }];
  const errors = check(bad);
  assert.ok(errors.some((e) => e.includes("no-such-source")));
  assert.ok(errors.some((e) => e.includes("no-such-unit")));
  assert.ok(errors.some((e) => e.includes("p.123") && e.includes("本文未読")));
});

test("検査は未読の公式資料を根拠にした「公式単元名・読了」の偽装を見つける", () => {
  const bad = clone(catalogue);
  const unit = bad.units[0];
  unit.name_kind = "official_unit";
  unit.official_unit_name = "架空の公式単元名";
  unit.source_status = "official_read";
  unit.sources = [{ source_id: "mext-upper-secondary-2018", locator: "p.85", note: "検査用の不正な参照" }];
  const errors = check(bad);
  assert.ok(errors.some((e) => e.includes("p.85") && e.includes("本文未読")));
  assert.ok(errors.some((e) => e.includes("読了記録")));
});

test("検査は確認されていない大学の科目番号を見つける", () => {
  const bad = clone(catalogue);
  const unit = bad.units.find((u) => u.source_status === "supplied_description");
  unit.sources[0].locator = "18.999 Imaginary Subject";
  assert.ok(check(bad).some((e) => e.includes("18.999")));
});

test("検査は前提の循環を見つける", () => {
  const bad = clone(catalogue);
  findUnit(bad, "u-math-calculus").prerequisites = ["u-math-differential-equations"];
  assert.ok(check(bad).some((e) => e.includes("循環")));
  assert.deepEqual(findCycles([{ id: "a", prerequisites: ["b"] }, { id: "b", prerequisites: ["a"] }]), [["a", "b", "a"]]);
  assert.deepEqual(findCycles([{ id: "a", prerequisites: ["b"] }, { id: "b", prerequisites: [] }]), []);
});

test("検査は空の教材登録でも、実装・ルート・準備中の食い違いを見つける", () => {
  const id = "adv-rocket-orbits";
  assert.ok(check(catalogue, []).some((e) => e.includes("実装済みなのに教材が登録されていません")));
  assert.ok(check(catalogue, [...registryIds, id]).some((e) => e.includes(id) && e.includes("準備中なのに教材が登録")));
  const fixture = clone(catalogue);
  findUnit(fixture, id).lesson = { status: "implemented", route: lessonRoute(id) };
  assert.deepEqual(check(fixture, [...registryIds, id]), []);
  assert.ok(check(fixture, []).some((e) => e.includes(id) && e.includes("登録されていません")));
  findUnit(fixture, id).lesson.route = "wrong.html";
  assert.ok(check(fixture, [id]).some((e) => e.includes("教材ルートが不正")));
  const routeOnPlanned = clone(catalogue);
  const plannedId = "u-math-calculus";
  findUnit(routeOnPlanned, plannedId).lesson.route = lessonRoute(plannedId);
  assert.ok(check(routeOnPlanned).some((e) => e.includes("準備中の単元に教材ルート")));
  assert.ok(check(catalogue, ["unknown-lesson"]).some((e) => e.includes("unknown-lesson")));
});

test("大学の単元は所属と学部/大学院の区分（未確認を含む）を持つ", () => {
  for (const unit of catalogue.units.filter((u) => u.stage === "university")) {
    assert.ok(unit.institution.name, unit.id);
    assert.ok(["undergraduate", "graduate", "unverified"].includes(unit.institution.level), unit.id);
  }
  const bad = clone(catalogue);
  delete bad.units.find((u) => u.stage === "university").institution;
  assert.ok(check(bad).some((e) => e.includes("所属")));
});

test("絞り込み：大学・発展テーマ・準備中・キーワードと空の結果", () => {
  const units = catalogue.units;
  assert.equal(filterUnits(units).length, units.length);
  const universityMath = filterUnits(units, { stage: "university", field: "math" });
  assert.ok(universityMath.length > 0);
  assert.ok(universityMath.every((u) => u.stage === "university" && u.field === "math"));
  const implemented = ["adv-mandelbrot-julia", "adv-game-of-life", "adv-lorenz-attractor", "adv-double-pendulum", "adv-n-body-gravity", "adv-rigid-body-rotation", "adv-hydrogen-orbitals", "adv-membrane-vibration", "adv-reaction-diffusion", "adv-ising-model", "adv-analytic-continuation"];
  assert.deepEqual(filterUnits(units, { status: "implemented" }).map((u) => u.id), implemented);
  assert.deepEqual(filterUnits(units, { status: "planned" }), units.filter((u) => !implemented.includes(u.id)));
  assert.deepEqual(filterUnits(units, { stage: "advanced", field: "information" }).map((u) => u.id), ["adv-game-of-life"]);
  assert.deepEqual(filterUnits(units, { query: "マンデルブロ" }).map((u) => u.id), ["adv-mandelbrot-julia"]);
  assert.deepEqual(filterUnits(units, { stage: "advanced", query: "ロケット" }).map((u) => u.id), ["adv-rocket-orbits"]);
  assert.ok(filterUnits(units, { query: "ＭＡＸＷＥＬＬ マクスウェル" }).length === 0);
  assert.ok(filterUnits(units, { query: "マクスウェル" }).some((u) => u.id === "u-phys-electromagnetism"));
  assert.deepEqual(filterUnits(units, { query: "同値分数" }), []);
  assert.deepEqual(filterUnits(units, { query: "存在しないキーワードxyz" }), []);
  for (const stage of ["elementary", "lower_secondary", "upper_secondary"]) {
    assert.deepEqual(filterUnits(units, { stage }), []);
  }
  assert.equal(findUnit(catalogue, "no-such-id"), null);
  assert.equal(findUnit(catalogue, null), null);
  assert.equal(findUnit(catalogue, ""), null);
});
