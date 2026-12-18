import { filterUnits, loadCatalogueData } from "./catalogue.js";
import { lessonRoute } from "./lessons/registry.js";
import { el, unitDetails } from "./ui.js";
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

function topic(catalogue, sources, unit, number) {
  const article = el("article", { className: "topic", id: `unit-${unit.id}` });
  const title = el("h3", {}, [el("span", { className: "folio", text: String(number).padStart(2, "0") })]);
  article.append(title);
  const href = linkFor(unit);
  if (href) {
    title.append(el("a", { className: "open-lesson", href }, [
      el("span", { className: "visually-hidden", text: "図を開く：" }), document.createTextNode(unit.name),
    ]));
    if (biologyTopics[unit.id]) {
      const list = el("ul", { className: "bio-topic-links" });
      for (const item of biologyTopics[unit.id]) {
        list.append(el("li", {}, [el("a", { href: `${href}#${item.id}`, text: item.name })]));
      }
      article.append(list);
    }
  } else {
    title.append(el("span", { text: unit.name }), el("small", { className: "planned-note", text: "図は準備中" }));
  }
  const details = el("details");
  details.append(el("summary", { text: "ノート", "aria-label": `${unit.name}のノート` }));
  if (!href) details.append(el("p", { className: "planned-note", text: "準備中：図・シミュレーションのページはまだありません。" }));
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
  let number = 0;
  const visible = new Set(units);
  for (const field of catalogue.fields) {
    const inField = catalogue.units.filter(u => u.field === field.id)
      .map(unit => ({ unit, number: ++number }))
      .filter(item => visible.has(item.unit));
    if (inField.length === 0) continue;
    const section = el("section", { className: "field-section", "aria-labelledby": `field-${field.id}` });
    section.append(el("h2", { id: `field-${field.id}`, text: field.name }, [el("small", { text: `（${inField.length}件）` })]));
    if (inField.some(({ unit }) => biologyTopics[unit.id])) {
      section.append(el("p", { text: "高校生物（生物基礎・生物）は、学習指導要領解説の小見出し31件に沿って立体映像で観察できます。授業や実験の全内容を扱うものではありません。" }));
    }
    for (const item of inField) section.append(topic(catalogue, sources, item.unit, item.number));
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
