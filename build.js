/**
 * build.js — Vercel Build Output API v3
 * Runs as `npm run build` on Vercel.
 * Outputs to .vercel/output/ so Vercel knows exactly what to deploy.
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

// 1. Routing config
//    - "filesystem" first: Vercel CDN serves index.html, styles.css, app.js etc
//    - /api/* goes to our function
//    - everything else falls back to index.html (SPA)
fs.writeFileSync(path.join(OUT, "config.json"), JSON.stringify({
  version: 3,
  routes: [
    { handle: "filesystem" },
    { src: "/api/(.*)", dest: "/api/index" },
    { src: "/(.*)", dest: "/index.html" }
  ]
}));

// 2. Static files — served directly by Vercel CDN, no function needed
const STATIC = path.join(OUT, "static");
fs.mkdirSync(STATIC, { recursive: true });
for (const f of fs.readdirSync("public")) {
  const full = path.join("public", f);
  if (fs.statSync(full).isFile()) {
    fs.copyFileSync(full, path.join(STATIC, f));
    console.log("  static :", f);
  }
}

// 3. Serverless function — only handles /api/* routes
//    No express.static needed; CDN handles the HTML/CSS/JS above
const FUNC = path.join(OUT, "functions/api/index.func");
fs.mkdirSync(FUNC, { recursive: true });

fs.writeFileSync(path.join(FUNC, ".vc-config.json"), JSON.stringify({
  runtime: "nodejs22.x",
  handler: "index.js",
  launcherType: "Nodejs"
}));

copyDir("api", FUNC);
fs.copyFileSync("package.json", path.join(FUNC, "package.json"));
console.log("  function: api/ →", FUNC);

console.log("\n✓ .vercel/output ready");
