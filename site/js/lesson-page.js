import { findUnit, loadCatalogueData, nameOf } from "./catalogue.js";
import { lessonRegistry, lessonRoute } from "./lessons/registry.js";
import { badges, el, unitDetails } from "./ui.js";

const main = document.getElementById("lesson-main");

function linkFor(unit) {
  return unit.lesson.status === "implemented" && lessonRegistry[unit.id] ? lessonRoute(unit.id) : null;
}

function showMessage(title, text) {
  document.title = `${title} | 動かして学ぶ理系`;
  main.replaceChildren(
    el("h1", { text: title }),
    el("p", { text }),
    el("p", {}, [el("a", { href: "./", text: "学習マップへ戻る" })]),
  );
}

async function start() {
  const id = new URLSearchParams(location.search).get("id");
  let data;
  try {
    data = await loadCatalogueData(document.baseURI);
  } catch (error) {
    showMessage("読み込みエラー", `学習マップを読み込めませんでした：${error.message}`);
    return;
  }
  const { catalogue, sources } = data;
  const unit = findUnit(catalogue, id);
  if (!unit) {
    showMessage("見つかりません", id ? `「${id}」というIDの学習内容はありません。` : "学習内容のIDが指定されていません。");
    return;
  }
  document.title = `${unit.name} | 動かして学ぶ理系`;
  const header = el("header", { className: "lesson-header" }, [
    el("p", { className: "breadcrumb" }, [el("a", { href: "./", text: "学習マップ" }), document.createTextNode(` ／ ${nameOf(catalogue.stages, unit.stage)} ／ ${nameOf(catalogue.fields, unit.field)}`)]),
    el("h1", { text: unit.name }),
    badges(catalogue, unit),
    el("p", { className: "lead", text: unit.purpose }),
  ]);
  const about = el("details", { className: "panel about" }, [
    el("summary", { text: "この学習内容について（前提・出典の確認状況）" }),
    unitDetails(catalogue, sources, unit, linkFor),
  ]);
  const entry = lessonRegistry[unit.id];
  if (unit.lesson.status !== "implemented" || !entry) {
    const reason = unit.lesson.status === "implemented"
      ? "カタログでは実装済みですが、教材が登録されていません（カタログの不整合）。"
      : "この教材は準備中です。仮のシミュレーションは表示しません。";
    main.replaceChildren(header, el("p", { className: "planned-note", role: "status", text: reason }), about);
    return;
  }
  const stage = el("div", { className: "lesson-body" });
  main.replaceChildren(header, about, stage);
  try {
    const module = await entry.load();
    module.mount(stage);
    const limits = el("section", { className: "panel", "aria-labelledby": "limits-h" }, [el("h3", { id: "limits-h", text: "4. モデルの前提と限界" })]);
    const ul = el("ul");
    for (const text of module.notes?.limits ?? []) ul.append(el("li", { text }));
    limits.append(ul);
    stage.append(limits);
  } catch (error) {
    stage.replaceChildren(el("p", { className: "field-error", text: `教材を読み込めませんでした：${error.message}` }));
  }
}

start();
