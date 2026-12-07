/**
 * Offline lastmod gate for Anime Pixel Legends Guide.
 *
 * English-only v1: manifest == declared SITEMAP_LAST_MODIFIED == ROUTES table
 * == sitemap, exactly the contract's expected_public_urls (11), every URL on the
 * single build-day stamp (this site's launch day). No revision history is consulted.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, cpSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const ROOT = resolve(process.cwd());
const MANIFEST = join(ROOT, "src/generated/sitemap-lastmod.json");
const SITEMAP = join(ROOT, "out/sitemap.xml");
const BUILD_DAY = "2026-12-07";
const TODAY = process.env.SITEMAP_TODAY || BUILD_DAY;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

let failures = 0;
function fail(message) {
  console.error(`FAIL ${message}`);
  failures += 1;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Declared per-URL significant-change dates, parsed from src/lib/site.ts. */
function declaredRoutes(root = ROOT) {
  const src = readFileSync(join(root, "src/lib/site.ts"), "utf8");
  const block = src.match(/SITEMAP_LAST_MODIFIED[^=]*=\s*\{([\s\S]*?)\n\};/);
  if (!block) throw new Error("SITEMAP_LAST_MODIFIED block not found in src/lib/site.ts");
  const map = {};
  for (const m of block[1].matchAll(/"(\/[^"]*)":\s*"(\d{4}-\d{2}-\d{2})"/g)) map[m[1]] = m[2];
  return map;
}

function sitemapDates(file) {
  const xml = readFileSync(file, "utf8");
  const out = {};
  for (const entry of xml.split("<url>").slice(1)) {
    const loc = entry.match(/<loc>([^<]+)<\/loc>/);
    const lastmod = entry.match(/<lastmod>([^<]+)<\/lastmod>/);
    if (!loc) continue;
    out[new URL(loc[1].trim()).pathname] = lastmod ? lastmod[1].trim().slice(0, 10) : null;
  }
  return out;
}

function expectedUrls(root = ROOT) {
  return { ...declaredRoutes(root) };
}

/** ROUTES table lastmod values, parsed from src/lib/routes.ts. */
function routeTable(root = ROOT) {
  const src = readFileSync(join(root, "src/lib/routes.ts"), "utf8");
  const map = {};
  for (const m of src.matchAll(/path:\s*"(\/[^"]*)"[^}]*?lastmod:\s*"(\d{4}-\d{2}-\d{2})"/g)) map[m[1]] = m[2];
  return map;
}

function contractCount(root = ROOT) {
  return readJson(join(root, "docs/locales.contract.json")).expected_public_urls;
}

function checkTree(manifestPath, sitemapPath, root = ROOT) {
  const errors = [];
  const declared = declaredRoutes(root);
  const expected = expectedUrls(root);
  const manifest = readJson(manifestPath);
  const routes = manifest.routes || {};
  const built = sitemapDates(sitemapPath);

  const table = routeTable(root);
  const want = Object.keys(declared).sort();
  if (JSON.stringify(Object.keys(table).sort()) !== JSON.stringify(want)) {
    errors.push(`route table ${JSON.stringify(Object.keys(table).sort())} != declared ${JSON.stringify(want)}`);
  }
  if (want.length !== contractCount(root)) {
    errors.push(`declared ${want.length} URLs != contract expected_public_urls ${contractCount(root)}`);
  }
  const got = Object.keys(routes).sort();
  if (JSON.stringify(want) !== JSON.stringify(got)) {
    errors.push(`manifest routes ${JSON.stringify(got)} != declared ${JSON.stringify(want)}`);
  }
  const builtKeys = Object.keys(built).sort();
  const expectedKeys = Object.keys(expected).sort();
  if (JSON.stringify(builtKeys) !== JSON.stringify(expectedKeys)) {
    errors.push(`sitemap routes ${JSON.stringify(builtKeys)} != declared ${JSON.stringify(expectedKeys)}`);
  }
  for (const path of want) {
    const date = routes[path];
    if (!ISO.test(String(date))) errors.push(`${path}: manifest date ${date} is not YYYY-MM-DD`);
    else if (date > TODAY) errors.push(`${path}: manifest date ${date} is in the future`);
    else if (date !== declared[path]) errors.push(`${path}: manifest ${date} != declared ${declared[path]}`);
    if (declared[path] !== BUILD_DAY) errors.push(`${path}: declared ${declared[path]} != build-day stamp ${BUILD_DAY}`);
    if (table[path] !== declared[path]) errors.push(`${path}: route table ${table[path]} != declared ${declared[path]}`);
    if (built[path] !== routes[path]) {
      errors.push(`${path}: sitemap ${built[path]} != manifest ${routes[path]}`);
    }
  }
  if (!("_headDate" in manifest)) errors.push("manifest lost its _headDate provenance field");
  return { errors, count: expectedKeys.length };
}

const base = checkTree(MANIFEST, SITEMAP);
if (base.errors.length) {
  for (const e of base.errors) fail(e);
  console.error(`lastmod gate FAILED on the real export (${base.count} routes)`);
  process.exit(1);
}
console.log(`ok pristine: ${base.count} routes agree across manifest, route table and sitemap`);

const cases = [];
function withCopy(name, mutate, pattern) {
  const dir = mkdtempSync(join(tmpdir(), `fta-lastmod-${name}-`));
  try {
    cpSync(join(ROOT, "src"), join(dir, "src"), { recursive: true });
    cpSync(join(ROOT, "out/sitemap.xml"), join(dir, "out/sitemap.xml"));
    cpSync(join(ROOT, "scripts"), join(dir, "scripts"), { recursive: true });
    const docs = join(dir, "docs");
    mkdirSync(docs, { recursive: true });
    cpSync(join(ROOT, "docs/locales.contract.json"), join(docs, "locales.contract.json"));
    mutate(dir);
    const r = checkTree(
      join(dir, "src/generated/sitemap-lastmod.json"),
      join(dir, "out/sitemap.xml"),
      dir,
    );
    const joined = r.errors.join("\n");
    const ok = r.errors.length > 0 && pattern.test(joined);
    if (!ok) fail(`${name}: expected ${pattern} but got ${r.errors.length ? joined : "no error"}`);
    else console.log(`ok ${name}: ${r.errors[0]}`);
    cases.push(ok);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

withCopy(
  "future-date",
  (dir) => {
    const p = join(dir, "src/generated/sitemap-lastmod.json");
    const m = JSON.parse(readFileSync(p, "utf8"));
    m.routes["/codes"] = "2026-12-31";
    writeFileSync(p, JSON.stringify(m, null, 2));
  },
  /is in the future/,
);

withCopy(
  "missing-route",
  (dir) => {
    const p = join(dir, "src/generated/sitemap-lastmod.json");
    const m = JSON.parse(readFileSync(p, "utf8"));
    // Add a route to the manifest that is NOT in the declared route table.
    m.routes["/badges"] = "2026-12-07";
    writeFileSync(p, JSON.stringify(m, null, 2));
  },
  /manifest routes .* != declared/,
);

withCopy(
  "route-table-drift",
  (dir) => {
    const p = join(dir, "src/lib/routes.ts");
    const src = readFileSync(p, "utf8");
    // Drift the /codes route lastmod so it differs from the manifest.
    writeFileSync(
      p,
      src.replace(
        /(path: "\/codes"[^}]*?lastmod: ")\d{4}-\d{2}-\d{2}/,
        "$12026-11-20",
      ),
    );
  },
  /route table .* != declared/,
);

withCopy(
  "sitemap-manifest-drift",
  (dir) => {
    const p = join(dir, "out/sitemap.xml");
    const xml = readFileSync(p, "utf8");
    writeFileSync(
      p,
      xml.replace(
        `<lastmod>${BUILD_DAY}T00:00:00.000Z</lastmod>`,
        "<lastmod>2026-11-19T00:00:00.000Z</lastmod>",
        1,
      ),
    );
  },
  /sitemap .* != manifest/,
);

{
  const dir = mkdtempSync(join(tmpdir(), "fta-lastmod-determinism-"));
  try {
    cpSync(join(ROOT, "src"), join(dir, "src"), { recursive: true });
    cpSync(join(ROOT, "scripts"), join(dir, "scripts"), { recursive: true });
    const docs = join(dir, "docs");
    mkdirSync(docs, { recursive: true });
    cpSync(join(ROOT, "docs/locales.contract.json"), join(docs, "locales.contract.json"));
    const gen = () =>
      spawnSync(process.execPath, [join(dir, "scripts/gen-sitemap-lastmod.mjs")], {
        cwd: dir,
        encoding: "utf8",
        env: { ...process.env, SITEMAP_TODAY: TODAY },
      });
    const r = gen();
    const first = readFileSync(join(dir, "src/generated/sitemap-lastmod.json"));
    const r2 = gen();
    const second = readFileSync(join(dir, "src/generated/sitemap-lastmod.json"));
    const same = first.equals(second) && r2.status === 0;
    if (r.status !== 0) fail(`generator exit ${r.status}: ${String(r.stderr || "").slice(-400)}`);
    else if (!same) fail("generator is not deterministic on an unchanged tree");
    else console.log("ok determinism: generator re-run is byte-identical");
    cases.push(r.status === 0 && same);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const passed = cases.filter(Boolean).length;
console.log(`declared ${cases.length}; passed ${passed}`);
if (passed !== cases.length || failures) {
  console.error("lastmod gate FAILED");
  process.exit(1);
}
console.log("lastmod gate passed");
