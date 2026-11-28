// 学習カタログの整合性検査。ID・出典・前提・実装状態と教材登録の対応を確かめ、問題の一覧を返す。

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REQUIRED_TEXT = ["name", "subject", "area", "purpose", "simulation_idea"];

function idsOf(list) {
  return new Set((list ?? []).map((item) => item.id));
}

export function findCycles(units) {
  const byId = new Map(units.map((u) => [u.id, u]));
  const state = new Map();
  const cycles = [];
  const visit = (id, path) => {
    if (state.get(id) === "done") return;
    if (state.get(id) === "active") {
      cycles.push([...path.slice(path.indexOf(id)), id]);
      return;
    }
    state.set(id, "active");
    for (const next of byId.get(id)?.prerequisites ?? []) {
      if (byId.has(next)) visit(next, [...path, id]);
    }
    state.set(id, "done");
  };
  for (const unit of units) visit(unit.id, []);
  return cycles;
}

export function validateCatalogue({ catalogue, sources, registryIds }) {
  const errors = [];
  const err = (message) => errors.push(message);
  const units = catalogue?.units;
  if (!Array.isArray(units) || units.length === 0) return ["units が空です。"];

  const sourceMap = new Map();
  for (const source of sources?.sources ?? []) {
    if (sourceMap.has(source.id)) err(`出典IDが重複しています: ${source.id}`);
    sourceMap.set(source.id, source);
  }
  for (const key of ["stages", "fields"]) {
    const ids = (catalogue[key] ?? []).map((x) => x.id);
    if (new Set(ids).size !== ids.length) err(`${key} のIDが重複しています。`);
  }
  const stages = idsOf(catalogue.stages);
  const fields = idsOf(catalogue.fields);
  const nameKinds = new Set(Object.keys(catalogue.name_kinds ?? {}));
  const sourceStatuses = new Set(Object.keys(catalogue.source_statuses ?? {}));
  const lessonStatuses = new Set(Object.keys(catalogue.lesson_statuses ?? {}));
  const levels = new Set(Object.keys(catalogue.institution_levels ?? {}));
  const registry = new Set(registryIds ?? []);

  const seen = new Set();
  for (const unit of units) {
    const where = `単元 ${unit.id ?? "(IDなし)"}`;
    if (typeof unit.id !== "string" || !ID_PATTERN.test(unit.id)) err(`${where}: IDの形式が不正です。`);
    if (seen.has(unit.id)) err(`単元IDが重複しています: ${unit.id}`);
    seen.add(unit.id);
    for (const key of REQUIRED_TEXT) {
      if (typeof unit[key] !== "string" || unit[key].trim() === "") err(`${where}: ${key} がありません。`);
    }
    if (!stages.has(unit.stage)) err(`${where}: 未定義の段階 ${unit.stage}`);
    if (!fields.has(unit.field)) err(`${where}: 未定義の分野 ${unit.field}`);
    if (!nameKinds.has(unit.name_kind)) err(`${where}: 未定義の名称区分 ${unit.name_kind}`);
    if (unit.name_kind === "editorial_theme" && unit.official_unit_name !== null) {
      err(`${where}: 独自テーマに公式単元名が入っています。`);
    }
    if (unit.name_kind === "official_unit" && !(unit.official_unit_name && ["official_read"].includes(unit.source_status))) {
      err(`${where}: 公式単元名は出典本文を読んだ場合（official_read）だけ使えます。`);
    }
    if (unit.stage === "university") {
      if (!unit.institution?.name || !levels.has(unit.institution.level) || !unit.institution.level_note) {
        err(`${where}: 大学の単元には所属（institution.name / level / level_note）が必要です。`);
      }
    } else if (unit.institution !== undefined) {
      err(`${where}: 大学以外に institution は使いません。`);
    }

    // 出典
    if (!sourceStatuses.has(unit.source_status)) err(`${where}: 未定義の出典状態 ${unit.source_status}`);
    if (!Array.isArray(unit.sources)) {
      err(`${where}: sources が配列ではありません。`);
    } else {
      if (unit.source_status === "no_source" && unit.sources.length > 0) err(`${where}: no_source なのに出典があります。`);
      if (unit.source_status !== "no_source" && unit.sources.length === 0) err(`${where}: 出典がありません。`);
      for (const ref of unit.sources) {
        const source = sourceMap.get(ref.source_id);
        if (!source) {
          err(`${where}: 存在しない出典ID ${ref.source_id}`);
          continue;
        }
        if (typeof ref.note !== "string" || ref.note === "") err(`${where}: 出典 ${ref.source_id} に note がありません。`);
        if (source.review_status === "linked_not_read" && ref.locator !== null) {
          err(`${where}: 本文未読の ${ref.source_id} に該当箇所 ${ref.locator} が書かれています。`);
        }
        if (unit.source_status === "official_linked_not_read") {
          if (source.review_status !== "linked_not_read") err(`${where}: ${ref.source_id} は本文未読の公式資料ではありません。`);
        }
        if (unit.source_status === "official_read") {
          const locators = (source.reviewed_items ?? []).map((item) => item.locator);
          if (source.source_type !== "official_curriculum" || !locators.includes(ref.locator)) {
            err(`${where}: ${ref.source_id} の読了記録（reviewed_items）に ${ref.locator} がありません。`);
          }
        }
        if (unit.source_status === "supplied_description") {
          const locators = (source.reviewed_items ?? []).map((item) => item.locator);
          if (!locators.includes(ref.locator)) err(`${where}: ${ref.source_id} の確認済み科目に ${ref.locator} がありません。`);
        }
        if (unit.source_status === "index_only") {
          const titles = (source.related_links ?? []).map((item) => item.title);
          if (!titles.includes(ref.locator)) err(`${where}: ${ref.source_id} のリンク一覧に ${ref.locator} がありません。`);
        }
      }
    }

    // 前提
    if (!Array.isArray(unit.prerequisites)) {
      err(`${where}: prerequisites が配列ではありません。`);
    } else {
      if (new Set(unit.prerequisites).size !== unit.prerequisites.length) err(`${where}: 前提が重複しています。`);
      for (const pre of unit.prerequisites) {
        if (pre === unit.id) err(`${where}: 自分自身を前提にしています。`);
        else if (!units.some((u) => u.id === pre)) err(`${where}: 存在しない前提ID ${pre}`);
      }
    }

    // 教材の状態
    const lesson = unit.lesson ?? {};
    if (!lessonStatuses.has(lesson.status)) err(`${where}: 未定義の教材状態 ${lesson.status}`);
    if (lesson.status === "implemented") {
      if (lesson.route !== `lesson.html?id=${unit.id}`) err(`${where}: 実装済みの教材ルートが不正です（${lesson.route}）。`);
      if (!registry.has(unit.id)) err(`${where}: 実装済みなのに教材が登録されていません。`);
    } else {
      if (lesson.route !== undefined) err(`${where}: 準備中の単元に教材ルートがあります。`);
      if (registry.has(unit.id)) err(`${where}: 準備中なのに教材が登録されています。`);
    }
  }
  for (const id of registry) {
    if (!seen.has(id)) err(`教材登録 ${id} に対応する単元がありません。`);
  }
  for (const cycle of findCycles(units)) err(`前提が循環しています: ${cycle.join(" → ")}`);
  return errors;
}
