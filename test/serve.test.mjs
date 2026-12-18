import test from "node:test";
import assert from "node:assert/strict";
import { SITE_ROOT, createSiteServer, resolveRequestPath } from "../scripts/serve.mjs";

test("site/ の外へのパスは配信しない", async () => {
  assert.equal((await resolveRequestPath(SITE_ROOT, "/index.html")).status, 200);
  assert.equal((await resolveRequestPath(SITE_ROOT, "/")).status, 200);
  assert.equal((await resolveRequestPath(SITE_ROOT, "/../package.json")).status, 403);
  assert.equal((await resolveRequestPath(SITE_ROOT, "/..%2fpackage.json")).status, 403);
  assert.equal((await resolveRequestPath(SITE_ROOT, "/%E0%A4%A")).status, 400);
  assert.equal((await resolveRequestPath(SITE_ROOT, "/no-such-file.html")).status, 404);
});

test("削除した体験版の表示・状態・配置・モデルのファイルは配信しない", async () => {
  const lessons = [
    ["fractions", "fraction"],
    ["electric-field", "electric-field"],
    ["atom-conservation", "atom-conservation"],
    ["lever", "lever"],
    ["moon-phase", "moon-phase"],
    ["heredity", "heredity"],
    ["auto-light", "auto-light"],
    ["linear-function", "linear-function"],
  ];
  for (const [lesson, model] of lessons) {
    for (const file of ["view", "state", "layout"]) {
      const path = `/js/lessons/${lesson}/${file}.js`;
      assert.equal((await resolveRequestPath(SITE_ROOT, path)).status, 404, path);
    }
    const path = `/js/models/${model}.js`;
    assert.equal((await resolveRequestPath(SITE_ROOT, path)).status, 404, path);
  }
});

test("ローカルサーバーは HTML を返し、リポジトリ直下のファイルは返さない", async (t) => {
  const server = createSiteServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const index = await fetch(`${base}/`);
  assert.equal(index.status, 200);
  assert.match(await index.text(), /<p class="site-name">yuto lab<\/p>/);
  const outside = await fetch(`${base}/%2e%2e/README.md`);
  assert.notEqual(outside.status, 200);
  const post = await fetch(`${base}/`, { method: "POST" });
  assert.equal(post.status, 405);
});
