// Parser-based media + footer artifact audit (v2 gate).
import { readFileSync, existsSync, realpathSync } from "node:fs";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { parse } from "parse5";
import * as csstree from "css-tree";
import {
  loadLocaleContext,
  localeOfRoute,
  listExportedRoutes,
  routeFor,
  routeHtmlFile,
} from "./locale-routes.mjs";

const SKIP_TAGS = new Set(["script", "style", "template", "noscript"]);
const CDN_HOST_RE = /rbxcdn\.com|roblox\.com\/.*thumbnail|tr\.rbxcdn/i;
const HEX64 = /^[a-f0-9]{64}$/;

function attrMap(el) {
  const map = new Map();
  for (const a of el.attrs || []) {
    // A namespaced attribute is NOT the plain HTML attribute of the same name.
    // parse5 reports SVG `xlink:href` as name "href" with prefix "xlink", so a
    // naive first-href-wins reader would take the decoy while the browser
    // follows the unprefixed `href`. Only null-namespace attributes count.
    if (a.prefix || a.namespace) continue;
    if (!map.has(a.name)) map.set(a.name, a.value);
  }
  return map;
}

function getAttr(el, name) {
  return attrMap(el).get(name);
}

function hasAttr(el, name) {
  return attrMap(el).has(name);
}

/** Literal opacity 0 / 0% hide; custom properties ignored. */
function styleHides(style) {
  if (!style) return false;
  let display = null;
  let visibility = null;
  let opacity = null;
  let ast;
  try {
    ast = csstree.parse(String(style), { context: "declarationList" });
  } catch {
    return false;
  }
  csstree.walk(ast, {
    visit: "Declaration",
    enter(node) {
      const prop = String(node.property || "").toLowerCase();
      if (prop.startsWith("--")) return;
      if (prop !== "display" && prop !== "visibility" && prop !== "opacity") return;
      if (!csstree.lexer.matchDeclaration(node).matched) return;
      const val = csstree.generate(node.value).trim().toLowerCase();
      const important = Boolean(node.important);
      let hide = false;
      if (prop === "display") hide = val === "none";
      else if (prop === "visibility") hide = val === "hidden" || val === "collapse";
      else if (prop === "opacity") {
        const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?%?$/i.test(val);
        const value = numeric ? Number(val.replace(/%$/, "")) : NaN;
        // Valid numeric opacity below zero is clamped to zero by the browser.
        hide = numeric && value <= 0;
      }
      const cur =
        prop === "display" ? display : prop === "visibility" ? visibility : opacity;
      if (!cur || (important && !cur.important) || important === cur.important) {
        if (prop === "display") display = { hide, important };
        else if (prop === "visibility") visibility = { hide, important };
        else opacity = { hide, important };
      }
    },
  });
  return Boolean(display?.hide || visibility?.hide || opacity?.hide);
}

function isSelfHidden(el) {
  if (!el || el.nodeName === "#document" || el.nodeName === "#document-fragment") {
    return false;
  }
  if (hasAttr(el, "hidden")) return true;
  return styleHides(getAttr(el, "style"));
}

function isHidden(el) {
  let cur = el;
  while (cur) {
    if (cur.nodeName === "#document" || cur.nodeName === "#document-fragment") break;
    if (isSelfHidden(cur)) return true;
    cur = cur.parentNode;
  }
  return false;
}

function walkElements(node, visit, { skipSubtrees = true } = {}) {
  if (!node || node.nodeName === "#text" || node.nodeName === "#comment") return;
  if (skipSubtrees && SKIP_TAGS.has(node.nodeName)) return;
  visit(node);
  for (const child of node.childNodes || []) {
    walkElements(child, visit, { skipSubtrees });
  }
}

/** Visible text only — skips hidden subtrees and skipped tags. */
function visibleTextContent(el) {
  let out = "";
  const walk = (n) => {
    if (!n) return;
    if (n.nodeName === "#text") {
      out += n.value || "";
      return;
    }
    if (n.nodeName === "#comment") return;
    if (SKIP_TAGS.has(n.nodeName)) return;
    if (n.nodeName !== "#document" && n.nodeName !== "#document-fragment") {
      if (isSelfHidden(n)) return;
    }
    for (const c of n.childNodes || []) walk(c);
  };
  walk(el);
  return out.replace(/\s+/g, " ").trim();
}

function findFirst(root, pred) {
  let found = null;
  walkElements(root, (el) => {
    if (!found && pred(el)) found = el;
  });
  return found;
}

function collect(root, pred) {
  const out = [];
  walkElements(root, (el) => {
    if (pred(el)) out.push(el);
  });
  return out;
}

/** Parsed visible links in one named task section; shared by source audits. */
export function readVisibleRegionLinks(html, regionId) {
  const doc = parse(html);
  const regions = collect(doc, (el) =>
    el.nodeName === "section" && getAttr(el, "id") === regionId && !isHidden(el),
  );
  const links = regions.flatMap((region) =>
    collect(region, (el) => el.nodeName === "a" && !isHidden(el)).map((el) => ({
      href: getAttr(el, "href") ?? "",
      target: getAttr(el, "target") ?? "",
      // HTML token separators are ASCII whitespace only; NBSP is not one.
      relTokens: (getAttr(el, "rel") ?? "")
        .toLowerCase()
        .split(/[\t\n\f\r ]+/)
        .filter(Boolean),
      label: visibleTextContent(el),
    })),
  );
  return { regionCount: regions.length, links };
}

/**
 * Visible data rows inside tables of one named section.
 * Header-only thead rows are skipped; hidden rows/cells are excluded with the
 * same inline-visibility semantics as the media helper.
 */
export function readVisibleRegionTableRows(html, regionId) {
  const doc = parse(html);
  const regions = collect(doc, (el) =>
    el.nodeName === "section" && getAttr(el, "id") === regionId && !isHidden(el),
  );
  const rows = [];
  for (const region of regions) {
    for (const table of collect(region, (el) => el.nodeName === "table" && !isHidden(el))) {
      for (const tr of collect(table, (el) => el.nodeName === "tr" && !isHidden(el))) {
        let parent = tr.parentNode;
        let inThead = false;
        while (parent) {
          if (parent.nodeName === "thead") {
            inThead = true;
            break;
          }
          if (parent.nodeName === "table" || parent.nodeName === "section") break;
          parent = parent.parentNode;
        }
        if (inThead) continue;
        const cells = collect(
          tr,
          (el) => (el.nodeName === "td" || el.nodeName === "th") && !isHidden(el),
        ).map((el) => visibleTextContent(el));
        if (cells.length < 2) continue;
        rows.push({
          cells,
          code: cells[0] || "",
          reward: cells[1] || "",
          label: cells[2] || "",
        });
      }
    }
  }
  return rows;
}

/**
 * Trim ASCII whitespace only.
 *
 * JavaScript's String.trim() also removes Unicode spaces such as NBSP, but a
 * URL's leading/trailing whitespace is stripped by the URL parser using ASCII
 * whitespace only. A src like "\u00a0/media/hero.webp" therefore resolves to a
 * DIFFERENT url than the declared path, so it must not be silently trimmed
 * into a match — and a srcset holding only NBSP is a real (unsupported)
 * candidate, not an empty attribute.
 */
function trimAscii(value) {
  return String(value ?? "").replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, "");
}

function localSrcToken(src) {
  if (!src) return "";
  return trimAscii(src);
}

function isExternalSrc(src) {
  const bare = localSrcToken(src);
  return /^https?:\/\//i.test(bare) || bare.startsWith("//");
}

function pathOnly(src) {
  const bare = localSrcToken(src);
  if (!bare || isExternalSrc(bare)) return bare;
  const noQuery = bare.split("?")[0];
  return noQuery.startsWith("/") ? noQuery : `/${noQuery}`;
}

const routeHtmlPath = routeHtmlFile;

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function readU32BE(buf, offset) {
  return buf.readUInt32BE(offset);
}

/** Portable decoded dimensions from PNG / JPEG / WebP / SVG headers. */
export function readImageDimensions(buf, path) {
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) {
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) return null;
      const marker = buf[offset + 1];
      const size = (buf[offset + 2] << 8) | buf[offset + 3];
      if (size < 2) return null;
      // SOF0 / SOF1 / SOF2 carry height then width as u16 BE after precision byte.
      if (
        marker === 0xc0 ||
        marker === 0xc1 ||
        marker === 0xc2
      ) {
        const height = (buf[offset + 5] << 8) | buf[offset + 6];
        const width = (buf[offset + 7] << 8) | buf[offset + 8];
        if (width > 0 && height > 0) return { width, height };
        return null;
      }
      offset += 2 + size;
    }
    return null;
  }
  if (path.endsWith(".png")) {
    if (
      buf.length < 24 ||
      buf[0] !== 0x89 ||
      buf[1] !== 0x50 ||
      buf[2] !== 0x4e ||
      buf[3] !== 0x47
    ) {
      return null;
    }
    return { width: readU32BE(buf, 16), height: readU32BE(buf, 20) };
  }
  if (path.endsWith(".webp")) {
    if (
      buf.length < 30 ||
      buf.toString("ascii", 0, 4) !== "RIFF" ||
      buf.toString("ascii", 8, 12) !== "WEBP"
    ) {
      return null;
    }
    let offset = 12;
    while (offset + 8 <= buf.length) {
      const fourcc = buf.toString("ascii", offset, offset + 4);
      const size = buf.readUInt32LE(offset + 4);
      const dataStart = offset + 8;
      const dataEnd = dataStart + size;
      if (dataEnd > buf.length) return null;
      if (fourcc === "VP8X" && size >= 10) {
        const w =
          1 +
          (buf[dataStart + 4] | (buf[dataStart + 5] << 8) | (buf[dataStart + 6] << 16));
        const h =
          1 +
          (buf[dataStart + 7] | (buf[dataStart + 8] << 8) | (buf[dataStart + 9] << 16));
        return { width: w, height: h };
      }
      if (fourcc === "VP8 " && size >= 10) {
        // lossy key frame: bytes 6-9 hold 14-bit width/height after 3-byte frame tag + start code
        const w = buf[dataStart + 6] | ((buf[dataStart + 7] & 0x3f) << 8);
        const h = buf[dataStart + 8] | ((buf[dataStart + 9] & 0x3f) << 8);
        if (w > 0 && h > 0) return { width: w, height: h };
      }
      if (fourcc === "VP8L" && size >= 5) {
        const b0 = buf[dataStart + 1];
        const b1 = buf[dataStart + 2];
        const b2 = buf[dataStart + 3];
        const b3 = buf[dataStart + 4];
        const w = 1 + (((b1 & 0x3f) << 8) | b0);
        const h = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
        return { width: w, height: h };
      }
      offset = dataEnd + (size & 1); // pad to even
    }
    return null;
  }
  if (path.endsWith(".svg")) {
    return readSvgElementDimensions(buf);
  }
  return null;
}

/**
 * Read width/height/viewBox from the actual <svg> element's attributes
 * (parse5), never a document-wide \\bwidth search that could hit data-width
 * or nested shapes.
 */
export function readSvgElementDimensions(buf) {
  const text = buf.toString("utf8");
  if (!/<svg[\s>]/i.test(text)) return null;
  let svg = null;
  try {
    const doc = parse(text);
    walkElements(doc, (el) => {
      if (!svg && el.nodeName === "svg") svg = el;
    });
  } catch {
    return null;
  }
  if (!svg) return null;
  const width = getAttr(svg, "width");
  const height = getAttr(svg, "height");
  const parseLen = (raw) => {
    if (raw == null || raw === "") return null;
    const m = String(raw).trim().match(/^([\d.]+)(?:px)?$/i);
    return m ? Math.round(Number(m[1])) : null;
  };
  const w = parseLen(width);
  const h = parseLen(height);
  if (w != null && h != null && w > 0 && h > 0) return { width: w, height: h };
  const vb = getAttr(svg, "viewBox") || getAttr(svg, "viewbox");
  if (vb) {
    const parts = String(vb).trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
      return { width: Math.round(parts[2]), height: Math.round(parts[3]) };
    }
  }
  return null;
}

/** Clean local media path: /media/... with no //, .., backslash or whitespace. */
export function isCleanMediaPath(p) {
  if (typeof p !== "string" || !p.startsWith("/media/")) return false;
  if (p.includes("//") || p.includes("..") || p.includes("\\") || /\s/.test(p)) {
    return false;
  }
  return true;
}

function fileLooksLikeImage(buf, path) {
  return readImageDimensions(buf, path) != null || (
    path.endsWith(".svg") && /<svg[\s>]/i.test(buf.slice(0, 200).toString("utf8"))
  );
}

export function loadContract(contractPath) {
  return JSON.parse(readFileSync(contractPath, "utf8"));
}

/**
 * Fail-closed contract validation — empty/partial/malformed must return named errors.
 */
export function validateContract(contract) {
  const errors = [];
  if (!contract || typeof contract !== "object") {
    return ["contract: missing or not an object"];
  }

  const routes = contract.routes;
  if (!Array.isArray(routes) || routes.length === 0) {
    errors.push("contract: routes must be a nonempty array");
  } else {
    const seen = new Set();
    for (const r of routes) {
      if (typeof r !== "string" || !r.startsWith("/") || r.includes("//") || /\s/.test(r)) {
        errors.push(`contract: invalid route token "${r}"`);
      } else if (seen.has(r)) {
        errors.push(`contract: duplicate route "${r}"`);
      } else seen.add(r);
    }
  }

  const mediaRoutes = contract.media_routes;
  if (!Array.isArray(mediaRoutes) || mediaRoutes.length === 0) {
    errors.push("contract: media_routes must be a nonempty array");
  } else if (Array.isArray(routes)) {
    for (const r of mediaRoutes) {
      if (!routes.includes(r)) {
        errors.push(`contract: media_route "${r}" is not in routes`);
      }
    }
    if (!mediaRoutes.includes("/")) {
      errors.push("contract: media_routes must include home \"/\"");
    }
  }

  const assets = contract.assets;
  if (!Array.isArray(assets) || assets.length === 0) {
    errors.push("contract: assets must be a nonempty array");
  } else {
    const ids = new Set();
    const paths = new Set();
    for (const a of assets) {
      if (!a || typeof a !== "object") {
        errors.push("contract: asset entry is not an object");
        continue;
      }
      if (!a.id || typeof a.id !== "string") errors.push("contract: asset missing id");
      else if (ids.has(a.id)) errors.push(`contract: duplicate asset id "${a.id}"`);
      else ids.add(a.id);
      if (!isCleanMediaPath(a.path)) {
        errors.push(
          `contract: asset ${a.id || "?"} path must be clean local /media/... (no //, .., backslash or whitespace)`,
        );
      } else if (paths.has(a.path)) {
        errors.push(`contract: duplicate asset path "${a.path}"`);
      } else paths.add(a.path);
      if (!(Number(a.width) > 0) || !(Number(a.height) > 0)) {
        errors.push(`contract: asset ${a.id || a.path} needs positive width/height`);
      }
      if (!HEX64.test(String(a.sha256 || ""))) {
        errors.push(`contract: asset ${a.id || a.path} needs a 64-hex sha256`);
      }
      if (!a.route || !Array.isArray(routes) || !routes.includes(a.route)) {
        errors.push(`contract: asset ${a.id || a.path} route not in routes`);
      }
      if (a.kind === "pass_icon") {
        if (!a.pass_name) errors.push(`contract: pass_icon ${a.id} missing pass_name`);
        if (!/^\d+$/.test(String(a.id))) {
          errors.push(`contract: pass_icon id must be numeric, got "${a.id}"`);
        }
      }
    }
    if (Array.isArray(mediaRoutes)) {
      for (const mr of mediaRoutes) {
        const backing = assets.filter((a) => a && a.route === mr);
        if (backing.length === 0) {
          errors.push(`contract: media_route "${mr}" has no assets`);
        }
      }
    }
  }

  const footer = contract.footer;
  if (!footer || typeof footer !== "object") {
    errors.push("contract: footer object required");
  } else {
    for (const key of ["identity", "tagline", "copyright"]) {
      if (!footer[key] || typeof footer[key] !== "string") {
        errors.push(`contract: footer.${key} required`);
      }
    }
    for (const group of ["guides", "official", "site"]) {
      const g = footer[group];
      if (!g || typeof g !== "object") {
        errors.push(`contract: footer.${group} required`);
        continue;
      }
      if (!g.aria || typeof g.aria !== "string") {
        errors.push(`contract: footer.${group}.aria required`);
      }
      if (!Array.isArray(g.links)) {
        errors.push(`contract: footer.${group}.links must be an array`);
      } else if (g.links.length === 0) {
        errors.push(`contract: footer.${group}.links must be nonempty`);
      } else {
        for (const l of g.links) {
          if (!l?.href || !l?.label) {
            errors.push(`contract: footer.${group} link needs href and label`);
          }
        }
      }
    }
    if (!footer.site || typeof footer.site !== "object") {
      errors.push("contract: footer.site required");
    } else if (!Array.isArray(footer.site.links)) {
      errors.push("contract: footer.site.links must be an array");
    } else {
      const siteHrefs = footer.site.links.map((l) => l?.href);
      for (const need of ["/about", "/privacy", "/contact"]) {
        if (!siteHrefs.includes(need)) {
          errors.push(`contract: footer.site missing policy link ${need}`);
        }
      }
    }
  }

  return errors;
}

function relIsSafe(rel) {
  if (!rel) return false;
  // HTML token separators are ASCII whitespace only; NBSP must not count.
  const parts = String(rel).toLowerCase().split(/[\t\n\f\r ]+/).filter(Boolean);
  return parts.includes("noopener") && parts.includes("noreferrer");
}

/**
 * Reject nonempty srcset / any <picture><source> candidates on a declared-media
 * img instance. Source elements are resource selectors — never skip when hidden.
 */
function checkResponsiveCandidates(img, assetPath, route, errors) {
  const srcset = trimAscii(getAttr(img, "srcset") || "");
  if (srcset) {
    errors.push(
      `${route}: declared image ${assetPath} has nonempty srcset alternate "${srcset}"`,
    );
  }
  let pic = img.parentNode;
  while (
    pic &&
    pic.nodeName !== "picture" &&
    pic.nodeName !== "main" &&
    pic.nodeName !== "#document" &&
    pic.nodeName !== "html" &&
    pic.nodeName !== "body"
  ) {
    pic = pic.parentNode;
  }
  if (pic && pic.nodeName === "picture") {
    const sources = collect(pic, (el) => el.nodeName === "source");
    if (sources.length > 0) {
      errors.push(
        `${route}: declared image ${assetPath} has <picture><source> alternate candidates`,
      );
    }
  }
}

/**
 * Audit one HTML string.
 */
export function auditMediaFooterHtml(html, contract, opts = {}) {
  const errors = [];
  const route = opts.route || "/";
  // Locale of this page. English is judged by the English contract exactly as
  // before. A localized page is judged by a footer spec derived from its own
  // dictionary (opts.footer / opts.dict) against the SAME task's declared media
  // (opts.base); without that spec it cannot be audited, so it fails.
  const locale = opts.locale || "en";
  const base = opts.base || route;
  const footerSpec = opts.footer || contract.footer;
  const dict = opts.dict;
  if (locale !== "en" && (!opts.footer || !dict)) {
    return {
      errors: [`${route}: ${locale} page audited without a dictionary-derived footer spec`],
      mainImgSrcs: [],
      route,
    };
  }

  const contractErrors = validateContract(contract);
  if (contractErrors.length) {
    return { errors: contractErrors.map((e) => `${route}: ${e}`), mainImgSrcs: [], route };
  }

  const document = parse(html);
  const allMains = collect(document, (el) => el.nodeName === "main");
  if (allMains.length !== 1) errors.push(`${route}: expected exactly one main DOM instance, found ${allMains.length}`);
  const main = findFirst(document, (el) => el.nodeName === "main" && !isHidden(el));
  const allFooters = collect(document, (el) => el.nodeName === "footer");
  const footers = allFooters.filter((el) => !isHidden(el));
  // A transparent second footer must not hide links outside the audited region.
  if (allFooters.length !== 1) {
    errors.push(`${route}: expected exactly one footer DOM instance, found ${allFooters.length}`);
  }

  const mainImgs = main
    ? collect(main, (el) => el.nodeName === "img" && !isHidden(el))
    : [];
  // Include hidden/duplicate instances for responsive-candidate validation.
  const allMainImgs = main ? collect(main, (el) => el.nodeName === "img") : [];
  const mainImgSrcs = mainImgs
    .map((img) => pathOnly(getAttr(img, "src")))
    .filter((s) => s && !isExternalSrc(s));

  const declaredPaths = new Set(contract.assets.map((a) => a.path));
  for (const img of allMainImgs) {
    const src = localSrcToken(getAttr(img, "src"));
    if (isExternalSrc(src)) continue;
    const p = pathOnly(src);
    if (!declaredPaths.has(p)) continue;
    checkResponsiveCandidates(img, p, route, errors);
  }

  const assetsForRoute = contract.assets.filter((a) => a.route === base);
  const localAlts = new Set(
    locale === "en" ? [] : Object.values(dict.data.media).map((m) => String(m.alt).trim()),
  );
  for (const asset of assetsForRoute) {
    const instances = allMainImgs.filter((img) => {
      const src = localSrcToken(getAttr(img, "src"));
      return !isExternalSrc(src) && pathOnly(src) === asset.path;
    });
    if (instances.length > 1) {
      errors.push(`${route}: duplicate declared image ${asset.path}: expected exactly one instance, found ${instances.length}`);
    }
    const matches = mainImgs.filter((img) => {
      const src = localSrcToken(getAttr(img, "src"));
      if (isExternalSrc(src)) return false;
      return pathOnly(src) === asset.path;
    });
    if (matches.length === 0) {
      const inHeadOnly =
        /<link[^>]+rel=["']preload["'][^>]+as=["']image["']/i.test(html) &&
        html.includes(asset.path) &&
        !mainImgSrcs.includes(asset.path);
      if (inHeadOnly) {
        errors.push(
          `${route}: declared image ${asset.path} is preload/head only — not in <main>`,
        );
      } else {
        errors.push(`${route}: missing declared image in <main>: ${asset.path}`);
      }
      continue;
    }
    const img = matches[0];
    const alt = getAttr(img, "alt");
    if (!alt || !String(alt).trim()) {
      errors.push(`${route}: image ${asset.path} has empty alt`);
    } else if (locale === "en" && asset.alt && String(alt).trim() !== asset.alt) {
      errors.push(
        `${route}: image ${asset.path} alt mismatch: got "${alt}" want "${asset.alt}"`,
      );
    } else if (locale !== "en" && !localAlts.has(String(alt).trim())) {
      errors.push(
        `${route}: image ${asset.path} alt "${alt}" is not a ${locale} dictionary alt`,
      );
    }
    const width = getAttr(img, "width");
    const height = getAttr(img, "height");
    if (String(width) !== String(asset.width) || String(height) !== String(asset.height)) {
      errors.push(
        `${route}: image ${asset.path} dimensions ${width}x${height}, want ${asset.width}x${asset.height}`,
      );
    }
    const src = localSrcToken(getAttr(img, "src"));
    if (CDN_HOST_RE.test(src) || isExternalSrc(src)) {
      errors.push(`${route}: image ${asset.path} hotlinks external CDN: ${src}`);
    }
  }

  // Footer
  if (footers.length !== 1) {
    errors.push(
      `${route}: expected exactly one visible <footer>, found ${footers.length}`,
    );
  } else {
    const footer = footers[0];
    const footerText = visibleTextContent(footer);
    if (!footerText.includes(footerSpec.identity)) {
      errors.push(`${route}: footer missing visible identity "${footerSpec.identity}"`);
    }
    if (!footerText.includes(footerSpec.tagline)) {
      errors.push(`${route}: footer missing visible tagline`);
    }
    // Localized pages follow the dictionary's own template ("© {year} {siteName}."
    // today); English keeps the contract wording.
    const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const copyRe = footerSpec.copyrightTemplate
      ? new RegExp(
          footerSpec.copyrightTemplate
            .split(/(\{year\}|\{siteName\})/)
            .map((part) =>
              part === "{year}"
                ? "\\d{4}"
                : part === "{siteName}"
                  ? escapeRe(footerSpec.copyright)
                  : escapeRe(part).replace(/\s+/g, "\\s*"),
            )
            .join(""),
        )
      : new RegExp(`©\\s*\\d{4}\\s*${escapeRe(footerSpec.copyright)}\\.?`);
    if (!copyRe.test(footerText)) {
      errors.push(`${route}: footer missing visible copyright for ${footerSpec.copyright}`);
    }
    if (/Source:\s*Roblox/i.test(footerText)) {
      errors.push(`${route}: footer still has isolated Source: Roblox`);
    }
    if (/not affiliated/i.test(footerText)) {
      errors.push(`${route}: footer has affiliation disclaimer`);
    }
    if (/https?:\/\//i.test(footerText)) {
      errors.push(`${route}: footer shows raw http(s) URL text`);
    }
    if (/\bTerms\b/i.test(footerText) || /discord\.gg/i.test(footerText)) {
      errors.push(`${route}: footer has unsupplied Terms/Discord`);
    }
    // Govern every footer anchor; opacity:0 can still receive clicks, and
    // invisibility never exempts an anchor from the declared inventory.
    const allFooterAnchors = collect(footer, (el) => el.nodeName === "a");
    const allowedFooterLinks = ["guides", "official", "site"].flatMap(
      (group) => footerSpec[group].links,
    );
    const allowedHrefs = new Set(allowedFooterLinks.map((l) => l.href));
    if (allFooterAnchors.length !== allowedFooterLinks.length) {
      errors.push(
        `${route}: footer has ${allFooterAnchors.length} total anchors, want ${allowedFooterLinks.length} approved links`,
      );
    }
    const seenHrefs = [];
    for (const a of allFooterAnchors) {
      const href = getAttr(a, "href") || "";
      if (/^mailto:/i.test(href)) {
        errors.push(`${route}: footer has fake contact mailbox`);
      }
      if (!allowedHrefs.has(href)) {
        errors.push(`${route}: footer has unapproved destination ${href}`);
      }
      if (isExternalSrc(href)) {
        if (getAttr(a, "target") !== "_blank" || !relIsSafe(getAttr(a, "rel"))) {
          errors.push(
            `${route}: footer external destination lacks safe target/rel ${href}`,
          );
        }
      }
      seenHrefs.push(href);
    }
    if (new Set(seenHrefs).size !== seenHrefs.length) {
      errors.push(`${route}: footer has duplicate anchor destinations`);
    }
    if (collect(footer, (el) => el.nodeName === "form").length) {
      errors.push(`${route}: footer has an unsupplied contact form`);
    }

    for (const group of ["guides", "official", "site"]) {
      const spec = footerSpec[group];
      const navs = collect(footer, (el) => {
        if (el.nodeName !== "nav" || isHidden(el)) return false;
        return getAttr(el, "aria-label") === spec.aria;
      });
      if (navs.length !== 1) {
        errors.push(
          `${route}: footer expected exactly one visible nav "${spec.aria}", found ${navs.length}`,
        );
        continue;
      }
      const nav = navs[0];
      if (spec.heading) {
        const headings = collect(nav, (el) => el.nodeName === "h2" && !isHidden(el)).map((h) =>
          visibleTextContent(h),
        );
        if (headings.length !== 1 || headings[0] !== spec.heading) {
          errors.push(
            `${route}: footer ${group} heading [${headings.join(" | ")}], want "${spec.heading}"`,
          );
        }
      }
      const anchors = collect(nav, (el) => el.nodeName === "a" && !isHidden(el));
      if (anchors.length !== spec.links.length) {
        errors.push(
          `${route}: footer ${group} has ${anchors.length} links, want ${spec.links.length} exact`,
        );
      }
      for (let i = 0; i < spec.links.length; i++) {
        const want = spec.links[i];
        const a = anchors[i];
        if (!a) {
          errors.push(`${route}: footer ${group} missing ${want.label} → ${want.href}`);
          continue;
        }
        const href = getAttr(a, "href") || "";
        const label = visibleTextContent(a);
        if (href !== want.href || label !== want.label) {
          errors.push(
            `${route}: footer ${group} link ${i} got "${label}" → ${href}, want "${want.label}" → ${want.href}`,
          );
        }
        const external = isExternalSrc(href);
        if (external) {
          const target = getAttr(a, "target") || "";
          const rel = getAttr(a, "rel") || "";
          if (target !== "_blank") {
            errors.push(
              `${route}: footer ${group} external "${want.label}" missing target=_blank`,
            );
          }
          if (!relIsSafe(rel)) {
            errors.push(
              `${route}: footer ${group} external "${want.label}" missing rel noopener noreferrer`,
            );
          }
        }
      }
      // Reject extras beyond declared order already covered by length; also
      // reject duplicate hrefs inside the group.
      const hrefs = anchors.map((a) => getAttr(a, "href") || "");
      if (new Set(hrefs).size !== hrefs.length) {
        errors.push(`${route}: footer ${group} has duplicate hrefs`);
      }
    }
  }

  return { errors, mainImgSrcs, route };
}

/**
 * Footer spec for one locale. English is the contract's own footer plus the
 * dictionary headings. Every other locale is derived from ITS dictionary:
 * same-task, same-language hrefs; the locale's own labels, aria and headings;
 * the official roblox.com hrefs unchanged. A dictionary key missing for a
 * contract base path was already reported by loadLocaleContext (fail-closed).
 */
export function buildFooterSpec(ctx, contractFooter, locale) {
  const dict = ctx.dicts[locale];
  const f = dict.common.footer;
  const to = (base) => routeFor(locale, base, ctx.defaultLocale);
  if (locale === ctx.defaultLocale) {
    return {
      ...contractFooter,
      guides: { ...contractFooter.guides, heading: f.guidesHeading },
      official: { ...contractFooter.official, heading: f.officialHeading },
      site: { ...contractFooter.site, heading: f.siteHeading },
    };
  }
  const links = (bases) => bases.map((base) => ({ href: to(base), label: f.labels[base] }));
  return {
    identity: dict.common.siteName,
    tagline: dict.common.footerBlurb,
    copyright: dict.common.siteName,
    copyrightTemplate: dict.common.footerCopyright,
    guides: {
      aria: f.guidesAria,
      heading: f.guidesHeading,
      links: links(ctx.primary.filter((b) => b !== "/")),
    },
    official: {
      aria: f.officialAria,
      heading: f.officialHeading,
      links: contractFooter.official.links.map((l) => ({
        href: l.href,
        label: f.labels[/\/groups\//.test(l.href) ? "official:group" : "official:play"],
      })),
    },
    site: { aria: f.siteAria, heading: f.siteHeading, links: links(ctx.footerOrder) },
  };
}

/**
 * Full export audit. The expected inventory is docs/locales.contract.json
 * (base_paths x locales); the media contract still owns the English routes'
 * assets, and must agree with it.
 */
export function auditMediaFooterExport(outDir, contract, opts = {}) {
  const errors = [...validateContract(contract)];
  if (errors.length) {
    return { errors };
  }
  const ctx = loadLocaleContext(opts);
  if (ctx.errors.length) {
    return { errors: ctx.errors };
  }

  const exported = listExportedRoutes(outDir);
  const derivedEn = ctx.inventory.filter((i) => i.locale === ctx.defaultLocale).map((i) => i.route);
  if (
    derivedEn.length !== contract.routes.length ||
    derivedEn.some((r) => !contract.routes.includes(r))
  ) {
    errors.push(
      `media contract routes [${contract.routes.join(", ")}] diverge from docs/locales.contract.json [${derivedEn.join(", ")}]`,
    );
  }
  // English routes are accepted only when BOTH sources declare them.
  const accepted = new Set(
    ctx.inventory
      .filter((i) => i.locale !== ctx.defaultLocale || contract.routes.includes(i.route))
      .map((i) => i.route),
  );
  const declared = [...new Set([...accepted, ...contract.routes])].sort();
  const missing = declared.filter((r) => !exported.includes(r));
  for (const r of missing) errors.push(`declared route missing from export: ${r}`);
  const undeclared = exported.filter((r) => !accepted.has(r));
  for (const r of undeclared) {
    errors.push(`exported route not in contract inventory: ${r}`);
  }
  // Full footer (and media) audit on every actual export route — shrinking the
  // contract must not let an undeclared route skip Contact / groups.
  const routesToAudit = [...new Set([...declared, ...exported])];
  const footerFor = new Map(
    ctx.locales.map((l) => [l, buildFooterSpec(ctx, contract.footer, l)]),
  );

  const listingHits = new Map();

  for (const route of routesToAudit) {
    const htmlPath = routeHtmlPath(outDir, route);
    if (!existsSync(htmlPath)) {
      errors.push(`missing route HTML: ${route}`);
      continue;
    }
    const html = readFileSync(htmlPath, "utf8");
    const locale = localeOfRoute(ctx, route);
    const base = ctx.inventory.find((i) => i.route === route)?.base ?? route;
    const result = auditMediaFooterHtml(html, contract, {
      outDir,
      route,
      locale,
      base,
      footer: footerFor.get(locale),
      dict: ctx.dicts[locale],
    });
    errors.push(...result.errors);

    // Uniqueness is per locale: the same artwork may sit on an English page
    // and on its translations, never on two routes (or twice) of one locale.
    for (const src of result.mainImgSrcs) {
      const asset = contract.assets.find((a) => a.path === src);
      if (asset && asset.kind === "listing_preview") {
        const key = `${locale}\u0000${src}`;
        const list = listingHits.get(key) || { locale, src, routes: [] };
        list.routes.push(route);
        listingHits.set(key, list);
      }
    }
  }

  // Disk reads only for clean /media paths already validated in the contract.
  for (const asset of contract.assets) {
    if (!isCleanMediaPath(asset.path)) {
      errors.push(`refusing disk read for unclean asset path: ${asset.path}`);
    }
  }

  for (const { locale, src, routes } of listingHits.values()) {
    if (routes.length > 1) {
      errors.push(
        `listing frame ${src} appears in multiple route bodies: ${routes.join(", ")}` +
          (locale === ctx.defaultLocale ? "" : ` [${locale}]`),
      );
    }
  }

  for (const asset of contract.assets) {
    const disk = join(outDir, asset.path.replace(/^\//, ""));
    if (!existsSync(disk)) {
      errors.push(`missing media file in export: ${asset.path}`);
      continue;
    }
    const buf = readFileSync(disk);
    if (!fileLooksLikeImage(buf, asset.path)) {
      errors.push(`media file header invalid: ${asset.path}`);
      continue;
    }
    const dims = readImageDimensions(buf, asset.path);
    if (!dims) {
      errors.push(`media decoded dimensions unreadable: ${asset.path}`);
    } else if (dims.width !== asset.width || dims.height !== asset.height) {
      errors.push(
        `media actual dimensions ${dims.width}x${dims.height} for ${asset.path}, want ${asset.width}x${asset.height}`,
      );
    }
    const hash = sha256(buf);
    if (hash !== asset.sha256) {
      errors.push(
        `media hash mismatch ${asset.path}: got ${hash} want ${asset.sha256}`,
      );
    }
  }

  return { errors };
}

export function defaultContractPath() {
  return join(dirname(fileURLToPath(import.meta.url)), "media-footer.contract.json");
}

function parseArgs(argv) {
  let outDir = join(process.cwd(), "out");
  let contractPath = defaultContractPath();
  let localeContractPath;
  let messagesDir;
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--out-dir" && argv[i + 1]) {
      outDir = argv[++i];
    } else if (argv[i] === "--contract" && argv[i + 1]) {
      contractPath = argv[++i];
    } else if (argv[i] === "--locale-contract" && argv[i + 1]) {
      localeContractPath = argv[++i];
    } else if (argv[i] === "--messages-dir" && argv[i + 1]) {
      messagesDir = argv[++i];
    }
  }
  return { outDir, contractPath, localeContractPath, messagesDir };
}

// Resolve BOTH sides through realpath before comparing. On macOS the temp
// directory is reached as /var/folders/... while the module URL resolves to
// /private/var/folders/..., so a plain string comparison said "not main" and
// the CLI silently did nothing — the artifact runner then saw an empty audit
// output and its duplicate-image case failed for the wrong reason.
function samePath(a, b) {
  if (!a || !b) return false;
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return a === b;
  }
}

const isMain =
  process.argv[1] &&
  samePath(fileURLToPath(import.meta.url), process.argv[1]);

if (isMain) {
  const { outDir, contractPath, localeContractPath, messagesDir } = parseArgs(process.argv);
  if (!existsSync(contractPath)) {
    console.error(`FAIL contract missing: ${contractPath}`);
    process.exit(1);
  }
  let contract;
  try {
    contract = loadContract(contractPath);
  } catch (err) {
    console.error(`FAIL contract unreadable: ${err.message}`);
    process.exit(1);
  }
  if (!existsSync(outDir)) {
    console.error("FAIL out/ missing — run build first");
    process.exit(1);
  }
  const { errors } = auditMediaFooterExport(outDir, contract, {
    ...(localeContractPath && { contractPath: localeContractPath }),
    ...(messagesDir && { messagesDir }),
  });
  if (errors.length) {
    for (const e of errors) console.error(`FAIL ${e}`);
    console.error("\nmedia-footer audit FAILED");
    process.exit(1);
  }
  console.log(
    `ok   media-footer audit: ${contract.routes.length} routes, ${contract.assets.length} assets`,
  );
  console.log("media-footer audit passed");
}
