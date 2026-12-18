// curriculum/ のテーマ一覧と出典台帳を検査し、静的サイト用に site/data/ へ書き出す。
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { validateCatalogue } from "./catalogue-check.mjs";
import { lessonRegistry } from "../site/js/lessons/registry.js";

const root = new URL("../", import.meta.url);
const read = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));

const catalogue = await read("curriculum/catalogue.json");
const sources = await read("curriculum/sources.json");
const errors = validateCatalogue({ catalogue, sources, registryIds: Object.keys(lessonRegistry) });
if (errors.length > 0) {
  console.error("テーマ一覧に問題があります:\n" + errors.map((e) => `- ${e}`).join("\n"));
  process.exit(1);
}
const outDir = new URL("site/data/", root);
await mkdir(outDir, { recursive: true });
await writeFile(new URL("catalogue.json", outDir), JSON.stringify(catalogue));
await writeFile(new URL("sources.json", outDir), JSON.stringify(sources));
console.log(`site/data/ に書き出しました（テーマ ${catalogue.units.length} 件）: ${fileURLToPath(outDir)}`);
