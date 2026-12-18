// テーマ一覧の読み込みと絞り込み。DOM には触れない。

import { biologyTopics } from "./lessons/biology-topics.js";

export async function loadCatalogueData(baseUrl, fetchImpl = globalThis.fetch) {
  const get = async (name) => {
    const response = await fetchImpl(new URL(`data/${name}`, baseUrl));
    if (!response.ok) throw new Error(`${name} を読み込めませんでした（HTTP ${response.status}）。`);
    return response.json();
  };
  const [catalogue, sources] = await Promise.all([get("catalogue.json"), get("sources.json")]);
  return { catalogue, sources };
}

export function normalizeText(text) {
  return String(text ?? "").normalize("NFKC").toLowerCase().trim();
}

const SEARCH_KEYS = ["id", "name", "subject", "area", "purpose", "trigger", "simulation_idea"];

function searchText(unit) {
  const topics = biologyTopics[unit.id]?.map((topic) => `${topic.name} ${topic.title}`) ?? [];
  return [...SEARCH_KEYS.map((k) => unit[k] ?? ""), ...(unit.summary ?? []), ...topics].join(" ");
}

// filters: { field, status, query }。空文字や "all" はその条件を使わない。
export function filterUnits(units, filters = {}) {
  const { field = "all", status = "all", query = "" } = filters;
  const terms = normalizeText(query).split(/\s+/).filter(Boolean);
  return units.filter((unit) => {
    if (field !== "all" && field !== "" && unit.field !== field) return false;
    if (status !== "all" && status !== "" && unit.lesson.status !== status) return false;
    if (terms.length === 0) return true;
    const haystack = normalizeText(searchText(unit));
    return terms.every((term) => haystack.includes(term));
  });
}

export function findUnit(catalogue, id) {
  if (typeof id !== "string" || id === "") return null;
  return catalogue.units.find((unit) => unit.id === id) ?? null;
}

export function nameOf(list, id) {
  return list.find((item) => item.id === id)?.name ?? id;
}

export function sourceById(sources, id) {
  return sources.sources.find((source) => source.id === id) ?? null;
}
