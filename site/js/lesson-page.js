import { findUnit, loadCatalogueData, nameOf } from "./catalogue.js";
import { lessonRegistry, lessonRoute } from "./lessons/registry.js";
import { badges, el, unitDetails } from "./ui.js";

const main = document.getElementById("lesson-main");
const SITE_NAME = "yuto lab";

function linkFor(unit) {
  return unit.lesson.status === "implemented" && lessonRegistry[unit.id] ? lessonRoute(unit.id) : null;
}

function showMessage(title, text) {
  document.title = `${title} | ${SITE_NAME}`;
  main.replaceChildren(
    el("h1", { text: title }),
    el("p", { text }),
    el("p", {}, [el("a", { href: "./", text: "テーマ一覧へ戻る" })]),
  );
}

async function start() {
  const id = new URLSearchParams(location.search).get("id");
  let data;
  try {
    data = await loadCatalogueData(document.baseURI);
  } catch (error) {
    showMessage("読み込みエラー", `テーマ一覧を読み込めませんでした：${error.message}`);
    return;
  }
  const { catalogue, sources } = data;
  const unit = findUnit(catalogue, id);
  if (!unit) {
    showMessage("見つかりません", id ? `「${id}」というIDのテーマはありません。` : "テーマのIDが指定されていません。");
    return;
  }
  document.title = `${unit.name} | ${SITE_NAME}`;
  const header = el("header", { className: "lesson-header" }, [
    el("p", { className: "breadcrumb" }, [el("a", { href: "./", text: "テーマ一覧" }), document.createTextNode(` ／ ${nameOf(catalogue.fields, unit.field)}`)]),
    el("h1", { text: unit.name }),
    badges(catalogue, unit),
    el("p", { className: "lead", text: unit.purpose }),
  ]);
  const entry = lessonRegistry[unit.id];
  const ready = unit.lesson.status === "implemented" && entry;
  const about = el("details", { className: "panel about", open: ready ? null : "" }, [
    el("summary", { text: "このテーマのノート（きっかけ・まとめ・出典）" }),
    unitDetails(catalogue, sources, unit, linkFor),
  ]);
  if (!ready) {
    const reason = unit.lesson.status === "implemented"
      ? "一覧では図ありですが、ページが登録されていません（一覧の不整合）。"
      : "このテーマの図・シミュレーションは準備中です。仮のシミュレーションは表示しません。";
    main.replaceChildren(header, el("p", { className: "planned-note", role: "status", text: reason }), about);
    return;
  }
  const body = el("div", { className: "lesson-body" });
  main.replaceChildren(header, about, body);
  try {
    const module = await entry.load();
    module.mount(body, unit);
    const heading = module.notes?.limitsHeading ?? "モデルの前提と限界";
    const limits = el("section", { className: "panel limits", "aria-labelledby": "limits-h" }, [el("h2", { id: "limits-h", text: heading })]);
    const ul = el("ul");
    for (const text of module.notes?.limits ?? []) ul.append(el("li", { text }));
    limits.append(ul);
    body.append(limits);
  } catch (error) {
    body.replaceChildren(el("p", { className: "field-error", text: `図・シミュレーションを読み込めませんでした：${error.message}` }));
  }
}

await start();
