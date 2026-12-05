/**
 * Write the crawler-control robots.txt into the static export.
 */
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { siteOrigin } from "./site-origin.mjs";

// The origin has one definition (src/lib/site.ts); never restate it here.
const origin = siteOrigin();

if (/localhost|127\.0\.0\.1|\.local/i.test(origin)) {
  console.error(`refusing local origin: ${origin}`);
  process.exit(1);
}

const out = join(process.cwd(), "out");
if (!existsSync(out)) {
  console.error("out/ missing — run build first");
  process.exit(1);
}

const RSC_MARKER = "$Sreact.fragment";
const target = join(out, "robots.txt");

// Refuse to clobber an RSC router payload that landed on out/robots.txt
// (that happens if a page route is named /robots). Keep refusing unexpected
// content; only overwrite when the file is already our crawler robots.txt.
if (existsSync(target)) {
  const existing = readFileSync(target, "utf8");
  const isRsc = existing.includes(RSC_MARKER);
  const isOurs = /^User-agent:\s*\*/i.test(existing);
  if (isRsc) {
    console.error(
      "refusing to overwrite out/robots.txt: RSC router payload from colliding route /robots — rename the page route",
    );
    process.exit(1);
  }
  if (!isOurs) {
    console.error(
      "refusing to overwrite out/robots.txt: unexpected existing content",
    );
    process.exit(1);
  }
}

const body = `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
writeFileSync(target, body);
console.log(`wrote out/robots.txt -> ${origin}/sitemap.xml`);
