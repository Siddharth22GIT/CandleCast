/**
 * Vercel Build Output API v3
 * Runs as `npm run build`.
 * Produces .vercel/output/ — Vercel reads this directly.
 *
 * Result:
 *   static/   → served by Vercel CDN (no Express path issues)
 *   functions/ → serverless function handles /api/* only
 */
const fs   = require("fs");
const path = require("path");

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

const OUT = ".vercel/output";
fs.mkdirSync(OUT, { recursive: true });

// ── 1. Routing ────────────────────────────────────────────────────────────────
fs.writeFileSync(path.join(OUT, "config.json"), JSON.stringify({
  version: 3,
  routes: [
    // Vercel CDN serves static files first (index.html, styles.css, app.js …)
    { handle: "filesystem" },
    // /api/* → serverless function
    { src: "/api/(.*)", dest: "/api/index" },
    // SPA fallback — any unmatched path → index.html
    { src: "/(.*)", dest: "/index.html" }
  ]
}));

// ── 2. Static files → CDN ────────────────────────────────────────────────────
const STATIC = path.join(OUT, "static");
fs.mkdirSync(STATIC, { recursive: true });
for (const f of fs.readdirSync("public")) {
  const full = path.join("public", f);
  if (fs.statSync(full).isFile()) {
    fs.copyFileSync(full, path.join(STATIC, f));
    console.log("  static :", f);
  }
}

// ── 3. Serverless function → /api/* ──────────────────────────────────────────
const FUNC = path.join(OUT, "functions/api/index.func");
fs.mkdirSync(FUNC, { recursive: true });

fs.writeFileSync(path.join(FUNC, ".vc-config.json"), JSON.stringify({
  runtime:      "nodejs22.x",
  handler:      "index.js",
  launcherType: "Nodejs",
  shouldAddHelpers: true
}));

copyDir("api", FUNC);
fs.copyFileSync("package.json", path.join(FUNC, "package.json"));
console.log("  function: api/ →", FUNC);

console.log("\n✓ .vercel/output ready");
