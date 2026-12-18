import { filterUnits, loadCatalogueData } from "./catalogue.js";
import { lessonRoute } from "./lessons/registry.js";
import { badges, el, unitDetails } from "./ui.js";
import { biologyTopics } from "./lessons/biology-topics.js";

const form = document.getElementById("filters");
const results = document.getElementById("results");
const count = document.getElementById("result-count");
const status = document.getElementById("load-status");

function linkFor(unit) {
  return unit.lesson.status === "implemented" ? lessonRoute(unit.id) : null;
}

function fillSelect(select, items) {
  for (const item of items) select.append(el("option", { value: item.id, text: item.name }));
}

function card(catalogue, sources, unit) {
  const article = el("article", { className: `unit-card status-${unit.lesson.status}`, id: `unit-${unit.id}` });
  article.append(el("h3", { text: unit.name }));
  article.append(badges(catalogue, unit));
  article.append(el("p", { text: unit.purpose }));
  if (unit.lesson.status === "implemented") {
    article.append(el("p", {}, [el("a", { className: "open-lesson", href: lessonRoute(unit.id), text: `図を開く：${unit.name}` })]));
    if (biologyTopics[unit.id]) {
      const list = el("ul", { className: "bio-topic-links" });
      for (const topic of biologyTopics[unit.id]) {
        list.append(el("li", {}, [el("a", { href: `${lessonRoute(unit.id)}#${topic.id}`, text: topic.name })]));
      }
      article.append(list);
    }
  } else {
    article.append(el("p", { className: "planned-note", text: "準備中：図・シミュレーションのページはまだありません。" }));
  }
  const details = el("details");
  details.append(el("summary", { text: "詳しく（きっかけ・まとめ・出典）" }));
  details.append(unitDetails(catalogue, sources, unit, linkFor));
  article.append(details);
  return article;
}

function render(data) {
  const { catalogue, sources } = data;
  const formData = new FormData(form);
  const filters = {
    field: formData.get("field"),
    status: formData.get("status"),
    query: formData.get("query"),
  };
  const units = filterUnits(catalogue.units, filters);
  results.replaceChildren();
  const implemented = units.filter((u) => u.lesson.status === "implemented").length;
  count.textContent = `${catalogue.units.length}件中 ${units.length}件を表示（うち図あり ${implemented}件）。`;
  if (units.length === 0) {
    results.append(el("p", { className: "empty", text: "条件に合うテーマはありません。絞り込みを変えるか、「条件をクリア」を押してください。" }));
    return;
  }
  for (const field of catalogue.fields) {
    const inField = units.filter((u) => u.field === field.id);
    if (inField.length === 0) continue;
    const section = el("section", { className: "field-section", "aria-labelledby": `field-${field.id}` });
    section.append(el("h2", { id: `field-${field.id}`, text: `${field.name}（${inField.length}件）` }));
    const list = el("div", { className: "unit-grid" });
    for (const unit of inField) list.append(card(catalogue, sources, unit));
    section.append(list);
    results.append(section);
  }
}

try {
  const data = await loadCatalogueData(document.baseURI);
  fillSelect(form.elements.field, data.catalogue.fields);
  status.textContent = "";
  form.addEventListener("input", () => render(data));
  form.addEventListener("submit", (event) => { event.preventDefault(); render(data); });
  form.addEventListener("reset", () => setTimeout(() => render(data), 0));
  render(data);
} catch (error) {
  status.textContent = `テーマ一覧を読み込めませんでした：${error.message}（npm start で起動しているか確認してください）`;
}
