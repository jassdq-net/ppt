// src/worker.js
import { DurableObject } from "cloudflare:workers";
var reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
var sha = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
var hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
var failed = /* @__PURE__ */ new Map();
function tooMany(ip) {
  const f = failed.get(ip);
  if (f && f[1] < Date.now()) failed.delete(ip);
  return failed.has(ip) && failed.get(ip)[0] >= 10;
}
function countFailure(ip) {
  if (failed.size > 5e3) failed.clear();
  failed.set(ip, [(failed.get(ip)?.[0] || 0) + 1, Date.now() + 6e5]);
}
var isText = (v, max) => typeof v === "string" && v.length <= max;
var valid = (list) => Array.isArray(list) && list.length <= 200 && list.every((c) => c && isText(c.name, 80) && c.name && Number.isFinite(c.at) && (c.gone === true || Array.isArray(c.students) && c.students.length <= 1e3 && c.students.every((s) => s && isText(s.roll, 20) && isText(s.name, 200))));
var clean = (list) => list.map((c) => c.gone === true ? { name: c.name, at: c.at, gone: true } : { name: c.name, at: c.at, students: c.students.map(({ roll, name }) => ({ roll, name })) });
var ClassLists = class extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS class_lists (id INTEGER PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)");
  }
  read() {
    const [row] = this.sql.exec("SELECT version, data FROM class_lists WHERE id = 1").toArray();
    return row || { version: 0, data: "[]" };
  }
  /** Saves only if nobody else saved in between. Returns the new version, or 0. */
  write(version, data) {
    if (this.read().version !== version) return 0;
    this.sql.exec("INSERT OR REPLACE INTO class_lists (id, version, data) VALUES (1, ?, ?)", version + 1, data);
    return version + 1;
  }
};
async function lists(request, env) {
  const password = (env.CLASS_PASSWORD || "").trim();
  if (!password) return reply(503, { error: "no-password" });
  if (password.length < 10) return reply(503, { error: "short-password" });
  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (tooMany(ip)) return reply(429, { error: "too-many-tries" });
  const given = hex(await sha(request.headers.get("X-Class-Key") || "")), wanted = hex(await sha(hex(await sha("ppt-class:" + password))));
  if (given !== wanted) {
    countFailure(ip);
    return reply(401, { error: "wrong-password" });
  }
  failed.delete(ip);
  const store = env.LISTS.getByName("main");
  if (request.method === "GET") {
    const { version: version2, data } = await store.read();
    return reply(200, { version: version2, classes: JSON.parse(data) });
  }
  if (request.method !== "PUT") return reply(405, { error: "method" });
  const text = await request.text();
  if (text.length > 6e5) return reply(413, { error: "too-big" });
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "bad-list" });
  }
  if (!valid(body?.classes)) return reply(400, { error: "bad-list" });
  const version = await store.write(body.version, JSON.stringify(clean(body.classes)));
  return version ? reply(200, { version }) : reply(409, { error: "changed" });
}
var worker_default = {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/api/lists") return pathname.startsWith("/api/") ? reply(404, { error: "not-found" }) : env.ASSETS.fetch(request);
    try {
      return await lists(request, env);
    } catch (e) {
      console.error(e);
      return reply(500, { error: "server" });
    }
  }
};
export {
  ClassLists,
  worker_default as default
};
