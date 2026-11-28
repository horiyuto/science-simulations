// 学習マップと教材ページで共有する小さな表示部品。

import { nameOf, sourceById } from "./catalogue.js";

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}

export function badges(catalogue, unit) {
  const list = el("ul", { className: "badges", "aria-label": "区分" });
  const items = [
    [nameOf(catalogue.stages, unit.stage), "stage"],
    [nameOf(catalogue.fields, unit.field), "field"],
    [unit.lesson.status === "implemented" ? "教材：実装済み" : "教材：準備中", `lesson-${unit.lesson.status}`],
    [`出典：${shortSourceStatus(unit.source_status)}`, `source-${unit.source_status}`],
  ];
  for (const [text, kind] of items) list.append(el("li", { className: `badge badge-${kind}`, text }));
  return list;
}

export function shortSourceStatus(status) {
  return {
    official_linked_not_read: "公式資料は本文未読",
    supplied_description: "特定大学の科目説明（要約）",
    index_only: "学科一覧のみ確認",
    no_source: "未調査",
  }[status] ?? status;
}

// 単元の詳細（目的・前提・案・出典）。prerequisiteLink(unit) が null なら前提はリンクにしない。
export function unitDetails(catalogue, sources, unit, prerequisiteLink) {
  const dl = el("dl", { className: "unit-details" });
  const add = (term, value) => dl.append(el("dt", { text: term }), el("dd", {}, [value]));
  add("科目・区分", document.createTextNode(`${unit.subject} ／ ${unit.area}`));
  if (unit.grade_note) add("学年", document.createTextNode(unit.grade_note));
  if (unit.institution) {
    const levelName = catalogue.institution_levels[unit.institution.level] ?? unit.institution.level;
    add("大学の例", document.createTextNode(`${unit.institution.name}／${levelName}。${unit.institution.level_note}`));
  }
  add("名称", document.createTextNode(catalogue.name_kinds[unit.name_kind] ?? unit.name_kind));
  add("学習の目的", document.createTextNode(unit.purpose));
  const pre = el("ul", { className: "prereq-list" });
  if (unit.prerequisites.length === 0) pre.append(el("li", { text: "なし（このマップ内）" }));
  for (const id of unit.prerequisites) {
    const target = catalogue.units.find((u) => u.id === id);
    const label = target ? target.name : id;
    const href = target ? prerequisiteLink(target) : null;
    const li = el("li");
    if (href) li.append(el("a", { href, text: label }));
    else li.append(document.createTextNode(`${label}（教材は準備中）`));
    pre.append(li);
  }
  add("前提（提案）", pre);
  add("動かして確かめる案", document.createTextNode(unit.simulation_idea));
  add("出典の状態", document.createTextNode(catalogue.source_statuses[unit.source_status] ?? unit.source_status));
  const srcList = el("ul", { className: "source-list" });
  if (unit.sources.length === 0) srcList.append(el("li", { text: "出典なし（未調査）" }));
  for (const ref of unit.sources) {
    const source = sourceById(sources, ref.source_id);
    const li = el("li");
    if (source) {
      li.append(el("a", { href: source.url, rel: "noopener noreferrer", text: `${source.publisher}「${source.title}」` }));
    } else {
      li.append(document.createTextNode(`不明な出典ID: ${ref.source_id}`));
    }
    li.append(document.createTextNode(` — 該当箇所：${ref.locator ?? "未特定"}。${ref.note}`));
    srcList.append(li);
  }
  add("出典", srcList);
  return dl;
}
