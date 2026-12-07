import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse, parseFragment } from "parse5";

export const NAME = "Anime Pixel Legends Guide";

function iconVersionFromSite(cwd) {
  const src = readFileSync(join(cwd, "src/lib/site.ts"), "utf8");
  const m = src.match(/export const ICON_VERSION\s*=\s*"([^"]+)"/);
  return m ? m[1] : null;
}

function approvedMarkSha(cwd) {
  const mark = join(cwd, "public/mark.svg");
  if (!existsSync(mark)) return null;
  return createHash("sha256").update(readFileSync(mark)).digest("hex");
}

export function resolveIconVersion(cwd = process.cwd()) {
  const declared = iconVersionFromSite(cwd);
  const sha = approvedMarkSha(cwd);
  if (sha) return `v-${sha.slice(0, 8)}`;
  return declared || "v-pending";
}

export const ICON_VERSION = resolveIconVersion();

const ICON_PATHS = [
  "/favicon.ico",
  "/favicon.svg",
  "/icon-96.png",
  "/icon-192.png",
  "/apple-touch-icon.png",
];
const attr = (node, name) =>
  node.attrs?.find(
    (a) => !a.prefix && !a.namespace && a.name.toLowerCase() === name.toLowerCase(),
  )?.value;
function collect(node, predicate, found = []) {
  if (predicate(node)) found.push(node);
  for (const child of node.childNodes || []) collect(child, predicate, found);
  return found;
}

export function auditSvgIdentity(bytes, label = "favicon.svg", cwd = process.cwd()) {
  const errors = [];
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const declared = iconVersionFromSite(cwd);
  if (declared === "v-pending") {
    errors.push(`${label}: ICON_VERSION is still v-pending — generate the site mark first`);
    return errors;
  }
  const expectedSha = approvedMarkSha(cwd);
  if (!expectedSha) {
    errors.push(`${label}: public/mark.svg missing — cannot verify favicon identity`);
    return errors;
  }
  const fragment = parseFragment(buffer.toString("utf8"));
  const roots = fragment.childNodes.filter(
    (node) => node.nodeName !== "#text" && node.nodeName !== "#comment",
  );
  const svg =
    roots.length === 1 && roots[0].nodeName === "svg" ? roots[0] : null;
  if (!svg || attr(svg, "aria-label") !== NAME || attr(svg, "viewBox") !== "0 0 64 64") {
    errors.push(`${label}: favicon SVG identity must be the approved ${NAME} mark`);
  }
  if (createHash("sha256").update(buffer).digest("hex") !== expectedSha) {
    errors.push(`${label}: favicon SVG bytes do not match the approved mark`);
  }
  return errors;
}

export function auditIconLinks(html, route = "/", iconVersion = ICON_VERSION) {
  const doc = parse(html);
  const links = collect(doc, (node) => node.nodeName === "link").filter((node) =>
    (attr(node, "rel") || "")
      .toLowerCase()
      .split(/[\t\n\f\r ]+/)
      .some((token) => token === "icon" || token === "apple-touch-icon"),
  );
  const hrefs = links.map((node) => attr(node, "href"));
  const expected = ICON_PATHS.map((path) => `${path}?v=${iconVersion}`);
  const errors = [];
  for (const href of expected)
    if (!hrefs.includes(href))
      errors.push(`${route}: missing intended icon cache URL ${href}`);
  for (const href of hrefs)
    if (!expected.includes(href))
      errors.push(`${route}: stale or unapproved icon cache URL ${href}`);
  return errors;
}

export function auditSiteIdentityExport(outDir, publicDir, cwd = process.cwd()) {
  const errors = [];
  const iconVersion = resolveIconVersion(cwd);
  if (iconVersion === "v-pending") {
    errors.push("ICON_VERSION is v-pending — run make-mark-assets.py and update src/lib/site.ts");
  }
  for (const [dir, file] of [
    [publicDir, "mark.svg"],
    [publicDir, "favicon.svg"],
    [outDir, "favicon.svg"],
  ]) {
    const path = join(dir, file);
    if (!existsSync(path)) errors.push(`${path}: favicon identity file is missing`);
    else errors.push(...auditSvgIdentity(readFileSync(path), path, cwd));
  }
  const htmlFiles = readdirSync(outDir).filter((file) => file.endsWith(".html"));
  for (const file of htmlFiles) {
    errors.push(...auditIconLinks(readFileSync(join(outDir, file), "utf8"), file, iconVersion));
  }
  return { errors, htmlFilesChecked: htmlFiles.length, iconVersion };
}