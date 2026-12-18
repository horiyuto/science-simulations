// 関心ノートのテーマ一覧の整合性検査。ID・振り返り用の記録・出典・関連テーマ・図の実装状態と登録の対応を確かめ、問題の一覧を返す。

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const REQUIRED_TEXT = ["name", "subject", "area", "purpose", "simulation_idea"];
// 学校・大学の学習内容に沿っていた頃（2026年12月18日まで）の項目。残っていれば移行漏れとして扱う。
const RETIRED_UNIT_KEYS = ["stage", "name_kind", "official_unit_name", "grade_note", "institution", "prerequisites"];
const RETIRED_CATALOGUE_KEYS = ["stages", "name_kinds", "institution_levels"];

export function isValidDate(text) {
  if (typeof text !== "string" || !DATE_PATTERN.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

export function validateCatalogue({ catalogue, sources, registryIds }) {
  const errors = [];
  const err = (message) => errors.push(message);
  const units = catalogue?.units;
  if (!Array.isArray(units) || units.length === 0) return ["テーマ（units）が空です。"];

  const sourceMap = new Map();
  for (const source of sources?.sources ?? []) {
    if (sourceMap.has(source.id)) err(`出典IDが重複しています: ${source.id}`);
    sourceMap.set(source.id, source);
  }
  const fieldIds = (catalogue.fields ?? []).map((x) => x.id);
  if (new Set(fieldIds).size !== fieldIds.length) err("fields のIDが重複しています。");
  for (const key of RETIRED_CATALOGUE_KEYS) {
    if (catalogue[key] !== undefined) err(`廃止した一覧 ${key} が残っています。`);
  }
  const fields = new Set(fieldIds);
  const sourceStatuses = new Set(Object.keys(catalogue.source_statuses ?? {}));
  const lessonStatuses = new Set(Object.keys(catalogue.lesson_statuses ?? {}));
  const registry = new Set(registryIds ?? []);
  const unitIds = new Set(units.map((u) => u.id));

  const seen = new Set();
  for (const unit of units) {
    const where = `テーマ ${unit.id ?? "(IDなし)"}`;
    if (typeof unit.id !== "string" || !ID_PATTERN.test(unit.id)) err(`${where}: IDの形式が不正です。`);
    if (seen.has(unit.id)) err(`テーマIDが重複しています: ${unit.id}`);
    seen.add(unit.id);
    for (const key of REQUIRED_TEXT) {
      if (typeof unit[key] !== "string" || unit[key].trim() === "") err(`${where}: ${key} がありません。`);
    }
    if (!fields.has(unit.field)) err(`${where}: 未定義の分野 ${unit.field}`);
    for (const key of RETIRED_UNIT_KEYS) {
      if (Object.hasOwn(unit, key)) err(`${where}: 廃止した項目 ${key} が残っています。`);
    }

    // 振り返り用の記録
    if (!isValidDate(unit.recorded_on)) {
      err(`${where}: 記録日 recorded_on は実在する YYYY-MM-DD の日付にしてください（${unit.recorded_on}）。`);
    }
    if (unit.trigger !== null && (typeof unit.trigger !== "string" || unit.trigger.trim() === "")) {
      err(`${where}: きっかけ trigger は文章か null（未記入）にしてください。`);
    }
    if (!Array.isArray(unit.summary) || unit.summary.some((point) => typeof point !== "string" || point.trim() === "")) {
      err(`${where}: 要点のまとめ summary は空でない文章の配列にしてください（未記入なら []）。`);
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
        if (unit.source_status === "bibliographic_only") {
          if (source.review_status !== "bibliographic_only") err(`${where}: ${ref.source_id} は書誌だけを記録した資料ではありません。`);
          if (ref.locator !== null) err(`${where}: 本文と照合していない ${ref.source_id} に該当箇所 ${ref.locator} が書かれています。`);
        }
        if (["headings_read", "reference_read"].includes(unit.source_status)) {
          const headings = unit.source_status === "headings_read";
          if (source.source_type !== (headings ? "official_curriculum" : "scientific_reference")
            || source.review_status !== (headings ? "headings_reviewed" : "sections_reviewed")
            || !source.reviewed_items?.some((item) => item.locator === ref.locator)) {
            err(`${where}: ${ref.source_id} の部分照合記録に ${ref.locator} がありません。`);
          }
        }
      }
    }

    // 関連テーマ
    if (!Array.isArray(unit.related)) {
      err(`${where}: related が配列ではありません。`);
    } else {
      if (new Set(unit.related).size !== unit.related.length) err(`${where}: 関連テーマが重複しています。`);
      for (const id of unit.related) {
        if (id === unit.id) err(`${where}: 自分自身を関連テーマにしています。`);
        else if (!unitIds.has(id)) err(`${where}: 存在しない関連テーマID ${id}`);
      }
    }

    // 図・シミュレーションの状態
    const lesson = unit.lesson ?? {};
    if (!lessonStatuses.has(lesson.status)) err(`${where}: 未定義の図の状態 ${lesson.status}`);
    if (lesson.status === "implemented") {
      if (lesson.route !== `lesson.html?id=${unit.id}`) err(`${where}: 図・シミュレーションのルートが不正です（${lesson.route}）。`);
      if (!registry.has(unit.id)) err(`${where}: 図・シミュレーションありなのにページが登録されていません。`);
    } else {
      if (lesson.route !== undefined) err(`${where}: 準備中のテーマにルートがあります。`);
      if (registry.has(unit.id)) err(`${where}: 準備中なのにページが登録されています。`);
    }
  }
  for (const id of registry) {
    if (!seen.has(id)) err(`ページ登録 ${id} に対応するテーマがありません。`);
  }
  return errors;
}
