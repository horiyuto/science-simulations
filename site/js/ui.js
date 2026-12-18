// テーマ一覧と個別ページで共有する小さな表示部品。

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
    [nameOf(catalogue.fields, unit.field), "field"],
    [unit.lesson.status === "implemented" ? "図：あり" : "図：準備中", `lesson-${unit.lesson.status}`],
    [`出典：${shortSourceStatus(unit.source_status)}`, `source-${unit.source_status}`],
  ];
  for (const [text, kind] of items) list.append(el("li", { className: `badge badge-${kind}`, text }));
  return list;
}

export function shortSourceStatus(status) {
  return {
    headings_read: "解説の見出しを照合",
    reference_read: "参考資料を部分照合",
    bibliographic_only: "書誌のみ記録",
    no_source: "未調査",
  }[status] ?? status;
}

function sourceLabel(source) {
  const by = source.author ? `${source.author}（著）` : source.publisher;
  const edition = source.source_type === "book" && source.edition ? `（${source.edition}）` : "";
  return `${by}「${source.title}」${edition}`;
}

// テーマの詳細（きっかけ・まとめ・関連・案・出典）。relatedLink(unit) が null なら関連テーマはリンクにしない。
export function unitDetails(catalogue, sources, unit, relatedLink) {
  const dl = el("dl", { className: "unit-details" });
  const add = (term, value) => dl.append(el("dt", { text: term }), el("dd", {}, [value]));
  const text = (value) => document.createTextNode(value);
  add("分野の詳細", text(`${unit.subject} ／ ${unit.area}`));
  add("記録日", text(unit.recorded_on));
  add("きっかけ", text(unit.trigger ?? "未記入"));
  if (unit.summary.length === 0) {
    add("要点のまとめ", text("まだ書いていません。"));
  } else {
    const points = el("ul", { className: "summary-list" });
    for (const point of unit.summary) points.append(el("li", { text: point }));
    add("要点のまとめ", points);
  }
  add("知りたいこと", text(unit.purpose));
  const related = el("ul", { className: "related-list" });
  if (unit.related.length === 0) related.append(el("li", { text: "なし" }));
  for (const id of unit.related) {
    const target = catalogue.units.find((u) => u.id === id);
    const label = target ? target.name : id;
    const href = target ? relatedLink(target) : null;
    const li = el("li");
    if (href) li.append(el("a", { href, text: label }));
    else li.append(text(`${label}（図は準備中）`));
    related.append(li);
  }
  add("関連テーマ", related);
  add("図・シミュレーションの案", text(unit.simulation_idea));
  add("出典の状態", text(catalogue.source_statuses[unit.source_status] ?? unit.source_status));
  const srcList = el("ul", { className: "source-list" });
  if (unit.sources.length === 0) srcList.append(el("li", { text: "出典なし（未調査）" }));
  for (const ref of unit.sources) {
    const source = sourceById(sources, ref.source_id);
    const li = el("li");
    if (source) {
      li.append(el("a", { href: source.url, rel: "noopener noreferrer", text: sourceLabel(source) }));
    } else {
      li.append(text(`不明な出典ID: ${ref.source_id}`));
    }
    li.append(text(` — 該当箇所：${ref.locator ?? "未特定"}。${ref.note}`));
    srcList.append(li);
  }
  add("出典", srcList);
  return dl;
}
