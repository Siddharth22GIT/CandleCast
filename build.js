/**
 * build.js — Vercel Build Output API v3
 * Creates .vercel/output/ with static files + a single serverless function.
 * Vercel reads this directory directly — no auto-detection, no ambiguity.
 */
const fs   = require("fs");
const path = require("path");

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    entry.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

const OUT = ".vercel/output";
fs.mkdirSync(OUT, { recursive: true });

// ── 1. config.json ───────────────────────────────────────────────────────────
// "filesystem" first: serve files from static/ directly.
// Everything else → Express function at /api/index.
fs.writeFileSync(
  path.join(OUT, "config.json"),
  JSON.stringify({
    version: 3,
    routes: [
      { handle: "filesystem" },
      { src: "/(.*)", dest: "/api/index" }
    ]
  })
);

// ── 2. static/ ───────────────────────────────────────────────────────────────
const STATIC = path.join(OUT, "static");
fs.mkdirSync(STATIC, { recursive: true });
for (const f of fs.readdirSync("public")) {
  const full = path.join("public", f);
  if (fs.statSync(full).isFile()) {
    fs.copyFileSync(full, path.join(STATIC, f));
    console.log("  static:", f);
  }
}

// ── 3. functions/api/index.func/ ─────────────────────────────────────────────
const FUNC = path.join(OUT, "functions/api/index.func");
fs.mkdirSync(FUNC, { recursive: true });

// Runtime config — tells Vercel this is a Node.js function
fs.writeFileSync(
  path.join(FUNC, ".vc-config.json"),
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.js", launcherType: "Nodejs" })
);

// Copy all api/ files (handlers + _lib + _model) into the function bundle
copyDir("api", FUNC);
console.log("  function: api/ →", FUNC);

// Copy package.json so Vercel installs deps inside the function sandbox
fs.copyFileSync("package.json", path.join(FUNC, "package.json"));

console.log("\n✓ .vercel/output ready for deployment");
