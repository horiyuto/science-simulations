// ローカル確認用の静的サーバー。site/ だけを 127.0.0.1 で配信する（公開用ではない）。
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_ROOT = fileURLToPath(new URL("../site/", import.meta.url));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

export async function resolveRequestPath(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes("\0")) return { status: 400 };
  const base = resolve(root);
  let filePath = resolve(join(base, decoded));
  if (filePath !== base && !filePath.startsWith(base + sep)) return { status: 403 };
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = join(filePath, "index.html");
    await stat(filePath);
  } catch {
    return { status: 404 };
  }
  if (!TYPES[extname(filePath)]) return { status: 404 };
  return { status: 200, filePath };
}

export function createSiteServer(root = SITE_ROOT) {
  return createServer(async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const { pathname } = new URL(req.url, "http://localhost");
    const result = await resolveRequestPath(root, pathname);
    if (result.status !== 200) {
      res.writeHead(result.status, { "Content-Type": "text/plain; charset=utf-8" }).end(`${result.status}`);
      return;
    }
    const body = await readFile(result.filePath);
    res.writeHead(200, {
      "Content-Type": TYPES[extname(result.filePath)],
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`PORT が不正です: ${process.env.PORT}`);
    process.exit(1);
  }
  const server = createSiteServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`http://127.0.0.1:${server.address().port}/ で site/ を配信中（Ctrl+C で停止）`);
  });
}
