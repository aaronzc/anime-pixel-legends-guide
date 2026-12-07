// Real-process artifact regression for the media/footer gate (v2).
import {
  readFileSync,
  writeFileSync,
  existsSync,
  cpSync,
  rmSync,
  mkdirSync,
  mkdtempSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { parse, serialize } from "parse5";
import { defaultContractPath } from "./media-footer-audit.mjs";
import {
  DEFAULT_LOCALE_CONTRACT,
  DEFAULT_MESSAGES_DIR,
  loadLocaleContext,
} from "./locale-routes.mjs";

const ROOT = process.cwd();
const OUT = join(ROOT, "out");
const HERE = dirname(fileURLToPath(import.meta.url));
const THIS_RUNNER = fileURLToPath(import.meta.url);
const AUDIT_CLI = join(HERE, "media-footer-audit.mjs");
const CONTRACT_PATH = defaultContractPath();
const CONTRACT = JSON.parse(readFileSync(CONTRACT_PATH, "utf8"));
const COSTLY_STAGE_MARKER = "COSTLY_STAGE:";

function injectProofMode() {
  const arg = process.argv.find((a) => a.startsWith("--inject-proof-failure="));
  if (!arg) return null;
  const mode = arg.slice("--inject-proof-failure=".length);
  if (mode !== "missing" && mode !== "false") {
    console.error(`FAIL unknown inject-proof-failure mode: ${mode}`);
    process.exit(1);
  }
  return mode;
}
const INJECT_MODE = injectProofMode();

if (!existsSync(join(OUT, "index.html"))) {
  console.error("out/index.html missing — run the build first");
  process.exit(1);
}

function hashFile(p) {
  return createHash("sha256").update(readFileSync(p)).digest("hex");
}
// Localized cases mutate the "tl" pages; every expected string comes from its
// dictionary so no case hard-codes a translation.
const LOCALE_CTX = loadLocaleContext();
const TL = LOCALE_CTX.dicts.tl ?? null;
const HAS_TL = Boolean(TL) && existsSync(routeFile(OUT, "/tl"));
if (LOCALE_CTX.errors.length) {
  console.error(`FAIL locale context: ${LOCALE_CTX.errors.join("; ")}`);
  process.exit(1);
}
if (!HAS_TL && LOCALE_CTX.locales.includes("tl")) {
  console.error("FAIL locale context: contract serves tl but export/dictionary missing");
  process.exit(1);
}

function snapshotExport(dir) {
  const map = new Map();
  for (const route of LOCALE_CTX.inventory.map((i) => i.route)) {
    const f = routeFile(dir, route);
    if (existsSync(f)) map.set(f, hashFile(f));
  }
  return map;
}
const pristineHashes = snapshotExport(OUT);

function routeFile(dir, route) {
  return route === "/" ? join(dir, "index.html") : join(dir, `${route.slice(1)}.html`);
}

function parseDoc(html) {
  return parse(html);
}

function walk(node, visit) {
  if (!node) return;
  visit(node);
  for (const c of node.childNodes || []) walk(c, visit);
}

function attrs(el) {
  const m = new Map();
  for (const a of el.attrs || []) if (!m.has(a.name)) m.set(a.name, a.value);
  return m;
}

function getAttr(el, name) {
  return attrs(el).get(name);
}

function setAttr(el, name, value) {
  const existing = (el.attrs || []).find((a) => a.name === name);
  if (existing) existing.value = value;
  else {
    el.attrs = el.attrs || [];
    el.attrs.push({ name, value });
  }
}

function removeAttr(el, name) {
  el.attrs = (el.attrs || []).filter((a) => a.name !== name);
}

function findEls(root, pred) {
  const out = [];
  walk(root, (n) => {
    if (n.nodeName && !n.nodeName.startsWith("#") && pred(n)) out.push(n);
  });
  return out;
}

function textOf(el) {
  let out = "";
  walk(el, (n) => {
    if (n.nodeName === "#text") out += n.value || "";
  });
  return out.replace(/\s+/g, " ").trim();
}

function runAuditCli({ outDir, contractPath = CONTRACT_PATH, extraArgs = [] }) {
  const r = spawnSync(
    process.execPath,
    [AUDIT_CLI, "--out-dir", outDir, "--contract", contractPath, ...extraArgs],
    { encoding: "utf8", env: process.env },
  );
  if (!Number.isInteger(r.status) || r.error) {
    throw new Error(`audit CLI status unreadable: ${r.error?.message || r.signal || "null status"}`);
  }
  return {
    code: r.status,
    out: `${r.stdout || ""}\n${r.stderr || ""}`,
  };
}

function runSmoke() {
  const r = spawnSync(process.execPath, [join(HERE, "static-smoke.mjs")], {
    encoding: "utf8",
    env: process.env,
  });
  if (!Number.isInteger(r.status) || r.error) {
    throw new Error(`full smoke status unreadable: ${r.error?.message || r.signal || "null status"}`);
  }
  return { code: r.status, out: `${r.stdout || ""}\n${r.stderr || ""}` };
}

function writeHtml(path, doc) {
  writeFileSync(path, serialize(doc));
}

const heroSrc = "/media/listing-hero.png";
const listingAsset = CONTRACT.assets.find((a) => a.path === heroSrc);
const HERO_ROUTE = listingAsset.route;
const heroAltEn = listingAsset.alt;
const chipAsset = CONTRACT.assets.find((a) => a.kind === "entity_chip")
  ?? CONTRACT.assets.find((a) => a.kind === "game_icon");
const chipSrc = chipAsset.path;
const CHIP_ROUTE = chipAsset.route;
const LISTING_DUP_ROUTE = "/modes";
const TL_LISTING_DUP_ROUTE = "/tl/modes";

function mainImgs(doc) {
  const main = findEls(doc, (el) => el.nodeName === "main")[0];
  if (!main) return [];
  return findEls(main, (el) => el.nodeName === "img");
}

function imgBySrc(doc, src) {
  return mainImgs(doc).find((img) => (getAttr(img, "src") || "").split("?")[0] === src);
}

function footerEl(doc) {
  return findEls(doc, (el) => el.nodeName === "footer")[0];
}

function wrapFooterTextHidden(footer, needle) {
  const targets = [];
  walk(footer, (n) => {
    if (n.nodeName === "#text" && String(n.value || "").includes(needle)) {
      targets.push(n);
    }
  });
  for (const textNode of targets) {
    const parent = textNode.parentNode;
    if (!parent) continue;
    const span = {
      nodeName: "span",
      tagName: "span",
      attrs: [{ name: "hidden", value: "" }],
      namespaceURI: "http://www.w3.org/1999/xhtml",
      childNodes: [textNode],
      parentNode: parent,
    };
    textNode.parentNode = span;
    const idx = parent.childNodes.indexOf(textNode);
    parent.childNodes.splice(idx, 1, span);
  }
}

function footerTextIsHidden(footer, needle) {
  const texts = [];
  walk(footer, (n) => {
    if (n.nodeName === "#text" && String(n.value || "").includes(needle)) {
      texts.push(n);
    }
  });
  if (texts.length === 0) return false;
  return texts.every((textNode) => {
    let p = textNode.parentNode;
    while (p && p !== footer) {
      if (p.nodeName && !String(p.nodeName).startsWith("#")) {
        if (attrs(p).has("hidden")) return true;
        const style = getAttr(p, "style") || "";
        if (/display\s*:\s*none/i.test(style) || /visibility\s*:\s*hidden/i.test(style)) {
          return true;
        }
      }
      p = p.parentNode;
    }
    return false;
  });
}

function wrapImgInPicture(doc, src, { hiddenSource = false } = {}) {
  const img = imgBySrc(doc, src);
  if (!img) throw new Error(`img missing for ${src}`);
  const parent = img.parentNode;
  const idx = parent.childNodes.indexOf(img);
  const picture = {
    nodeName: "picture",
    tagName: "picture",
    attrs: [],
    namespaceURI: "http://www.w3.org/1999/xhtml",
    childNodes: [],
    parentNode: parent,
  };
  const sourceAttrs = [
    { name: "srcset", value: "https://example.invalid/alternate.webp 1x" },
  ];
  if (hiddenSource) sourceAttrs.unshift({ name: "hidden", value: "" });
  const source = {
    nodeName: "source",
    tagName: "source",
    attrs: sourceAttrs,
    namespaceURI: "http://www.w3.org/1999/xhtml",
    childNodes: [],
    parentNode: picture,
  };
  picture.childNodes = [source, img];
  source.parentNode = picture;
  img.parentNode = picture;
  parent.childNodes.splice(idx, 1, picture);
}

/** Replace one string inside a route's <footer>; a replacement that changes nothing throws. */
function replaceInFooter(dir, route, from, to) {
  const p = routeFile(dir, route);
  const html = readFileSync(p, "utf8");
  const m = html.match(/<footer[\s\S]*?<\/footer>/i);
  if (!m) throw new Error(`footer missing on ${route}`);
  const next = m[0].replace(from, to);
  if (next === m[0]) throw new Error(`case was a no-op on ${route}: "${from}" not in footer`);
  writeFileSync(p, html.replace(m[0], next));
}

/** Each case: mutate(workDir) -> void; proof(workDir) -> boolean; expectError. */
const enCases = [
  {
    id: "home-hero-removed",
    description: "homepage hero image removed from main",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("hero img missing");
      const parent = img.parentNode;
      parent.childNodes = parent.childNodes.filter((c) => c !== img);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, HERO_ROUTE), "utf8"));
      return !imgBySrc(doc, heroSrc);
    },
    expectError: /missing declared image|preload\/head only/i,
  },
  {
    id: "home-hero-preload-only",
    description: "homepage hero moved to head preload only",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("hero img missing");
      const parent = img.parentNode;
      parent.childNodes = parent.childNodes.filter((c) => c !== img);
      const html = serialize(doc);
      const withPreload = html.replace(
        /<\/head>/i,
        `<link rel="preload" as="image" href="${heroSrc}"></head>`,
      );
      writeFileSync(p, withPreload);
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, HERO_ROUTE), "utf8");
      const doc = parseDoc(html);
      return !imgBySrc(doc, heroSrc) && /rel=["']preload["']/i.test(html);
    },
    expectError: /preload\/head only|missing declared image/i,
  },
  {
    id: "home-hero-hidden",
    description: "homepage hero hidden via ancestor",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("hero img missing");
      const wrap = {
        nodeName: "div",
        tagName: "div",
        attrs: [{ name: "hidden", value: "" }],
        namespaceURI: "http://www.w3.org/1999/xhtml",
        childNodes: [],
        parentNode: null,
      };
      const parent = img.parentNode;
      const idx = parent.childNodes.indexOf(img);
      parent.childNodes.splice(idx, 1, wrap);
      wrap.parentNode = parent;
      wrap.childNodes = [img];
      img.parentNode = wrap;
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, HERO_ROUTE), "utf8"));
      const img = imgBySrc(doc, heroSrc);
      return Boolean(img && img.parentNode && attrs(img.parentNode).has("hidden"));
    },
    expectError: /missing declared image|preload\/head only/i,
  },
  {
    id: "child-src-broken",
    description: "homepage listing hero src broken",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("homepage listing hero missing");
      setAttr(img, "src", "/media/listing-MISSING.webp");
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, HERO_ROUTE), "utf8"));
      return Boolean(imgBySrc(doc, "/media/listing-MISSING.webp")) && !imgBySrc(doc, heroSrc);
    },
    expectError: /missing declared image|listing-hero\.png/i,
  },
  {
    id: "chip-src-broken",
    description: "game-icon chip src broken on /",
    mutate(dir) {
      const p = routeFile(dir, CHIP_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, chipSrc);
      if (!img) throw new Error("game-icon chip missing");
      setAttr(img, "src", "/media/game-icon-MISSING.png");
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, CHIP_ROUTE), "utf8"));
      return Boolean(imgBySrc(doc, "/media/game-icon-MISSING.png")) && !imgBySrc(doc, chipSrc);
    },
    expectError: /(?:missing declared image in <main>:|declared image) \/media\/game-icon\.png(?: is preload\/head only)?/,
  },
  {
    id: "footer-contact-removed",
    description: "Contact removed only from footer Site nav",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const foot = footerEl(doc);
      const siteNav = findEls(foot, (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer")[0];
      if (!siteNav) throw new Error("site nav missing");
      const contact = findEls(siteNav, (el) => el.nodeName === "a" && getAttr(el, "href") === "/contact")[0];
      if (!contact) throw new Error("contact link missing");
      const parent = contact.parentNode;
      parent.childNodes = parent.childNodes.filter((c) => c !== contact);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/"), "utf8"));
      const foot = footerEl(doc);
      const siteNav = findEls(foot, (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer")[0];
      return !findEls(siteNav, (el) => el.nodeName === "a" && getAttr(el, "href") === "/contact").length;
    },
    expectError: /Contact/i,
  },
  {
    id: "footer-source-roblox",
    description: "footer replaced with Source: Roblox stub",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const html = readFileSync(p, "utf8");
      const next = html.replace(
        /<footer[\s\S]*?<\/footer>/i,
        `<footer><p>Source: <a href="${CONTRACT.footer.official.links[0].href}">Roblox</a></p></footer>`,
      );
      writeFileSync(p, next);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/"), "utf8"));
      const foot = footerEl(doc);
      const t = textOf(foot);
      return /Source:/i.test(t) && /Roblox/i.test(t) && !/Footer guides/i.test(serialize(foot));
    },
    expectError: /Source: Roblox|missing|identity|tagline|copyright|exactly one visible nav/i,
  },
  {
    id: "listing-duplicated",
    description: "homepage listing frame duplicated onto another route",
    mutate(dir) {
      const p = routeFile(dir, LISTING_DUP_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const main = findEls(doc, (el) => el.nodeName === "main")[0];
      if (!main) throw new Error("main missing");
      const img = {
        nodeName: "img",
        tagName: "img",
        attrs: [
          { name: "src", value: heroSrc },
          { name: "alt", value: heroAltEn },
          { name: "width", value: String(listingAsset.width) },
          { name: "height", value: String(listingAsset.height) },
        ],
        namespaceURI: "http://www.w3.org/1999/xhtml",
        childNodes: [],
        parentNode: main,
      };
      main.childNodes.push(img);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, LISTING_DUP_ROUTE), "utf8"));
      return Boolean(imgBySrc(doc, heroSrc));
    },
    expectError: /multiple route bodies|listing frame/i,
  },
  // Parent counterexamples
  {
    id: "opacity-zero-main-hero",
    description: "hero img style opacity:0",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("hero missing");
      setAttr(img, "style", "opacity:0");
      writeHtml(p, doc);
    },
    proof(dir) {
      const img = imgBySrc(parseDoc(readFileSync(routeFile(dir, HERO_ROUTE), "utf8")), heroSrc);
      return getAttr(img, "style") === "opacity:0";
    },
    expectError: /missing declared image|preload\/head only|opacity/i,
  },
  {
    id: "chip-alt-wrong",
    description: "game-icon chip alt replaced with a generic label",
    mutate(dir) {
      const p = routeFile(dir, CHIP_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, chipSrc);
      if (!img) throw new Error("game-icon chip missing");
      setAttr(img, "alt", "Roblox icon");
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, CHIP_ROUTE), "utf8"));
      return getAttr(imgBySrc(doc, chipSrc), "alt") === "Roblox icon";
    },
    expectError: /game-icon\.png alt mismatch/,
  },
  {
    id: "unsafe-official-footer-anchors",
    description: "strip target/rel from official footer links",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const foot = footerEl(doc);
      const official = findEls(
        foot,
        (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer official",
      )[0];
      for (const a of findEls(official, (el) => el.nodeName === "a")) {
        removeAttr(a, "target");
        removeAttr(a, "rel");
      }
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/"), "utf8"));
      const foot = footerEl(doc);
      const official = findEls(
        foot,
        (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer official",
      )[0];
      const anchors = findEls(official, (el) => el.nodeName === "a");
      return anchors.length > 0 && anchors.every((a) => !getAttr(a, "rel") && !getAttr(a, "target"));
    },
    expectError: /noopener noreferrer|target=_blank/i,
  },
  {
    id: "svg-xlink-href-shadow",
    description: "replace an approved guide anchor with an SVG xlink:href decoy",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const html = readFileSync(p, "utf8");
      // Target the FOOTER copy of the guide link, so the media/footer audit
      // itself is the gate that has to reject it.
      const footStart = html.indexOf("<footer");
      const footEnd = html.indexOf("</footer>", footStart);
      if (footStart < 0 || footEnd < footStart) throw new Error("footer not found");
      const foot = html.slice(footStart, footEnd);
      const m = foot.match(/<a\b[^>]*href="\/modes"[^>]*>\s*Modes\s*<\/a>/i);
      if (!m) throw new Error("footer /modes guide anchor not found");
      const shadow =
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
        '<a xlink:href="/modes" href="https://example.invalid/wrong" target="_blank" rel="noopener noreferrer">Modes</a>' +
        "</svg>";
      const newFoot = foot.replace(m[0], shadow);
      if (newFoot === foot) throw new Error("case was a no-op");
      const mutated = html.slice(0, footStart) + newFoot + html.slice(footEnd);
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/"), "utf8");
      return (
        html.includes('xlink:href="/modes"') &&
        html.includes("https://example.invalid/wrong")
      );
    },
    expectError: /unapproved destination|total anchors/i,
  },
  {
    id: "nbsp-separated-rel-tokens",
    description: "replace the ASCII space in rel with a non-breaking space",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const foot = footerEl(doc);
      const official = findEls(
        foot,
        (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer official",
      )[0];
      if (!official) throw new Error("official nav missing");
      for (const a of findEls(official, (el) => el.nodeName === "a")) {
        const rel = getAttr(a, "rel");
        if (rel && /noopener/.test(rel)) {
          setAttr(a, "rel", rel.replace(" ", "\u00a0"));
        }
      }
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/"), "utf8"));
      const foot = footerEl(doc);
      const official = findEls(
        foot,
        (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer official",
      )[0];
      const rels = findEls(official, (el) => el.nodeName === "a").map((a) =>
        getAttr(a, "rel") || "",
      );
      return (
        rels.length > 0 &&
        rels.every((rel) => rel.includes("\u00a0")) &&
        rels.every((rel) => !/[\t\n\f\r ]/.test(rel))
      );
    },
    expectError: /missing rel noopener noreferrer|lacks safe target\/rel/i,
  },
  {
    id: "hidden-footer-identity-and-tagline",
    description: "wrap footer identity/tagline/copyright in hidden spans via parse5",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const foot = footerEl(doc);
      if (!foot) throw new Error("footer missing");
      wrapFooterTextHidden(foot, CONTRACT.footer.identity);
      wrapFooterTextHidden(
        foot,
        CONTRACT.footer.tagline,
      );
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/"), "utf8"));
      const foot = footerEl(doc);
      if (!foot) return false;
      return (
        footerTextIsHidden(foot, CONTRACT.footer.identity) &&
        footerTextIsHidden(
          foot,
          CONTRACT.footer.tagline,
        )
      );
    },
    expectError: /visible identity|visible tagline|visible copyright/i,
  },
  {
    id: "empty-assets-contract-plus-no-home-image",
    description: "empty assets contract with homepage images removed",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const doc = parseDoc(readFileSync(p, "utf8"));
      for (const img of [...mainImgs(doc)]) {
        const parent = img.parentNode;
        parent.childNodes = parent.childNodes.filter((c) => c !== img);
      }
      writeHtml(p, doc);
      const badContract = { ...CONTRACT, assets: [] };
      writeFileSync(join(dir, "bad-contract.json"), JSON.stringify(badContract, null, 2));
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/"), "utf8"));
      const bad = JSON.parse(readFileSync(join(dir, "bad-contract.json"), "utf8"));
      return mainImgs(doc).length === 0 && bad.assets.length === 0;
    },
    contractPath: (dir) => join(dir, "bad-contract.json"),
    expectError: /assets must be a nonempty|media_route .* has no assets/i,
  },
  // §9 / §10 additional findings
  {
    id: "home-hero-external-srcset",
    description: "valid hero src plus external nonempty srcset",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("hero missing");
      setAttr(img, "srcset", "https://evil.example/x.webp 1x");
      writeHtml(p, doc);
    },
    proof(dir) {
      const img = imgBySrc(parseDoc(readFileSync(routeFile(dir, HERO_ROUTE), "utf8")), heroSrc);
      return (getAttr(img, "srcset") || "").includes("evil.example");
    },
    expectError: /srcset/i,
  },
  {
    id: "home-hero-picture-source",
    description: "valid hero src wrapped in picture with alternate source",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("hero missing");
      const parent = img.parentNode;
      const idx = parent.childNodes.indexOf(img);
      const picture = {
        nodeName: "picture",
        tagName: "picture",
        attrs: [],
        namespaceURI: "http://www.w3.org/1999/xhtml",
        childNodes: [],
        parentNode: parent,
      };
      const source = {
        nodeName: "source",
        tagName: "source",
        attrs: [{ name: "srcset", value: "https://evil.example/x.webp" }],
        namespaceURI: "http://www.w3.org/1999/xhtml",
        childNodes: [],
        parentNode: picture,
      };
      picture.childNodes = [source, img];
      source.parentNode = picture;
      img.parentNode = picture;
      parent.childNodes.splice(idx, 1, picture);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, HERO_ROUTE), "utf8"));
      const img = imgBySrc(doc, heroSrc);
      let pic = img && img.parentNode;
      while (pic && pic.nodeName !== "picture" && pic.nodeName !== "main") {
        pic = pic.parentNode;
      }
      if (!pic || pic.nodeName !== "picture") return false;
      return findEls(pic, (el) => el.nodeName === "source").length > 0;
    },
    expectError: /picture|<source>/i,
  },
  {
    id: "chip-duplicated",
    description: "game-icon chip duplicated inside its main",
    mutate(dir) {
      const p = routeFile(dir, CHIP_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, chipSrc);
      if (!img) throw new Error("game-icon chip missing");
      const parent = img.parentNode;
      const copy = { ...img, attrs: img.attrs.map((a) => ({ ...a })), childNodes: [], parentNode: parent };
      parent.childNodes.splice(parent.childNodes.indexOf(img) + 1, 0, copy);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, CHIP_ROUTE), "utf8"));
      return mainImgs(doc).filter((img) => (getAttr(img, "src") || "").split("?")[0] === chipSrc).length === 2;
    },
    expectError: /duplicate declared image \/media\/game-icon\.png/,
  },
  {
    id: "unclean-contract-asset-path",
    description: "contract asset path with // and .. is rejected",
    mutate(dir) {
      const bad = JSON.parse(JSON.stringify(CONTRACT));
      bad.assets = bad.assets.map((a, i) =>
        i === 0 ? { ...a, path: "/media/../listing-evil.webp" } : a,
      );
      writeFileSync(join(dir, "unclean-contract.json"), JSON.stringify(bad, null, 2));
    },
    proof(dir) {
      const bad = JSON.parse(readFileSync(join(dir, "unclean-contract.json"), "utf8"));
      return bad.assets[0].path.includes("..");
    },
    contractPath: (dir) => join(dir, "unclean-contract.json"),
    expectError: /clean local \/media|unclean asset path/i,
  },
  {
    id: "undeclared-route-missing-contact",
    description: "drop /guilds from contract and strip Contact from its footer",
    mutate(dir) {
      const p = routeFile(dir, "/guilds");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const foot = footerEl(doc);
      const siteNav = findEls(
        foot,
        (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer",
      )[0];
      if (!siteNav) throw new Error("site nav missing on /guilds");
      const contact = findEls(
        siteNav,
        (el) => el.nodeName === "a" && getAttr(el, "href") === "/contact",
      )[0];
      if (!contact) throw new Error("contact link missing on /guilds");
      contact.parentNode.childNodes = contact.parentNode.childNodes.filter(
        (c) => c !== contact,
      );
      writeHtml(p, doc);
      const shrunk = {
        ...CONTRACT,
        routes: CONTRACT.routes.filter((r) => r !== "/guilds"),
        media_routes: CONTRACT.media_routes.filter((r) => r !== "/guilds"),
        assets: CONTRACT.assets.filter((a) => a.route !== "/guilds"),
      };
      writeFileSync(join(dir, "shrunk-contract.json"), JSON.stringify(shrunk, null, 2));
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/guilds"), "utf8"));
      const foot = footerEl(doc);
      const siteNav = findEls(
        foot,
        (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer",
      )[0];
      const noContact = !findEls(
        siteNav,
        (el) => el.nodeName === "a" && getAttr(el, "href") === "/contact",
      ).length;
      const shrunk = JSON.parse(readFileSync(join(dir, "shrunk-contract.json"), "utf8"));
      return noContact && !shrunk.routes.includes("/guilds");
    },
    contractPath: (dir) => join(dir, "shrunk-contract.json"),
    expectError:
       /exported route not in contract inventory: \/guilds|\/guilds:[\s\S]*Contact|Contact[\s\S]*\/guilds/i,
  },
  // §12 late-gate regressions (parsed real-export cases)
  {
    id: "chip-srcset",
    description: "game-icon chip with a nonempty srcset alternate",
    mutate(dir) {
      const p = routeFile(dir, CHIP_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, chipSrc);
      if (!img) throw new Error("game-icon chip missing");
      setAttr(img, "srcset", "https://example.invalid/alternate.webp 1x");
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, CHIP_ROUTE), "utf8"));
      return (getAttr(imgBySrc(doc, chipSrc), "srcset") || "").includes("example.invalid");
    },
    expectError: /srcset/i,
  },
  {
    id: "chip-picture-source",
    description: "game-icon chip wrapped in picture with source",
    mutate(dir) {
      const p = routeFile(dir, CHIP_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      wrapImgInPicture(doc, chipSrc);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, CHIP_ROUTE), "utf8"));
      const img = imgBySrc(doc, chipSrc);
      return Boolean(
        img &&
          img.parentNode &&
          img.parentNode.nodeName === "picture" &&
          findEls(img.parentNode, (el) => el.nodeName === "source").length > 0,
      );
    },
    expectError: /picture|<source>/i,
  },
  {
    id: "hero-hidden-source",
    description: "homepage hero picture with hidden source alternate",
    mutate(dir) {
      const p = routeFile(dir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      wrapImgInPicture(doc, heroSrc, { hiddenSource: true });
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, HERO_ROUTE), "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img || !img.parentNode || img.parentNode.nodeName !== "picture") return false;
      const sources = findEls(img.parentNode, (el) => el.nodeName === "source");
      return (
        sources.length === 1 &&
        attrs(sources[0]).has("hidden") &&
        (getAttr(sources[0], "srcset") || "").includes("example.invalid")
      );
    },
    expectError: /picture|<source>/i,
  },
  {
    id: "opacity-zero-extra-footer-anchor",
    description: "opacity:0 unapproved footer destination still governed",
    mutate(dir) {
      const p = routeFile(dir, "/");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const foot = footerEl(doc);
      if (!foot) throw new Error("footer missing");
      const a = {
        nodeName: "a",
        tagName: "a",
        attrs: [
          { name: "style", value: "opacity:0" },
          { name: "href", value: "https://example.invalid/unsupplied" },
          { name: "target", value: "_blank" },
          { name: "rel", value: "noopener noreferrer" },
        ],
        namespaceURI: "http://www.w3.org/1999/xhtml",
        childNodes: [
          {
            nodeName: "#text",
            value: "Extra destination",
            parentNode: null,
          },
        ],
        parentNode: foot,
      };
      a.childNodes[0].parentNode = a;
      foot.childNodes.push(a);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/"), "utf8"));
      const foot = footerEl(doc);
      const anchors = findEls(
        foot,
        (el) =>
          el.nodeName === "a" &&
          getAttr(el, "href") === "https://example.invalid/unsupplied",
      );
      return (
        anchors.length === 1 && getAttr(anchors[0], "style") === "opacity:0"
      );
    },
    expectError: /unapproved destination/i,
  },
];

const tlCases = TL
  ? [
  // ---- localized pages (tl): same task, same language, per-locale uniqueness ----
  {
    id: "tl-footer-wrong-locale-destination",
    description: "/tl footer About links to /about instead of /tl/about",
    mutate(dir) {
      replaceInFooter(dir, "/tl", 'href="/tl/about"', 'href="/about"');
    },
    proof(dir) {
      const foot = footerEl(parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8")));
      const hrefs = findEls(foot, (el) => el.nodeName === "a").map((a) => getAttr(a, "href"));
      return hrefs.includes("/about") && !hrefs.includes("/tl/about");
    },
    expectError: /\/tl: footer site link 0 got "[^"]*" → \/about, want "[^"]*" → \/tl\/about/,
  },
  {
    id: "tl-footer-english-label",
    description: "/tl footer shows the English 'About' instead of the dictionary label",
    mutate(dir) {
      replaceInFooter(dir, "/tl", `>${TL.common.footer.labels["/about"]}<`, ">About<");
    },
    proof(dir) {
      const foot = footerEl(parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8")));
      const about = findEls(foot, (el) => el.nodeName === "a" && getAttr(el, "href") === "/tl/about")[0];
      return Boolean(about) && textOf(about) === "About";
    },
    expectError: new RegExp(
      `/tl: footer site link 0 got "About" → /tl/about, want "${TL.common.footer.labels["/about"]}"`,
    ),
  },
  {
    id: "tl-footer-english-tagline",
    description: "/tl footer carries the English tagline instead of the dictionary blurb",
    mutate(dir) {
      replaceInFooter(dir, "/tl", TL.common.footerBlurb, CONTRACT.footer.tagline);
    },
    proof(dir) {
      const t = textOf(footerEl(parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8"))));
      return t.includes(CONTRACT.footer.tagline) && !t.includes(TL.common.footerBlurb);
    },
    expectError: /\/tl: footer missing visible tagline/,
  },
  {
    id: "tl-footer-english-heading",
    description: "/tl footer Guides heading is English",
    mutate(dir) {
      replaceInFooter(dir, "/tl", `>${TL.common.footer.guidesHeading}<`, ">Guides<");
    },
    proof(dir) {
      const foot = footerEl(parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8")));
      return findEls(foot, (el) => el.nodeName === "h2").some((h) => textOf(h) === "Guides");
    },
    expectError: new RegExp(`/tl: footer guides heading \\[Guides\\], want "${TL.common.footer.guidesHeading}"`),
  },
  {
    id: "tl-footer-english-aria",
    description: "/tl footer Guides nav keeps the English aria-label",
    mutate(dir) {
      replaceInFooter(dir, "/tl", `aria-label="${TL.common.footer.guidesAria}"`, 'aria-label="Footer guides"');
    },
    proof(dir) {
      const foot = footerEl(parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8")));
      return findEls(foot, (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === "Footer guides").length === 1;
    },
    expectError: new RegExp(`/tl: footer expected exactly one visible nav "${TL.common.footer.guidesAria}", found 0`),
  },
  {
    id: "tl-media-alt-english",
    description: "/tl hero image keeps the English alt text",
    mutate(dir) {
      const p = routeFile(dir, "/tl");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("tl hero missing");
      setAttr(img, "alt", CONTRACT.assets.find((a) => a.path === heroSrc).alt);
      writeHtml(p, doc);
    },
    proof(dir) {
      const img = imgBySrc(parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8")), heroSrc);
      return getAttr(img, "alt") === CONTRACT.assets.find((a) => a.path === heroSrc).alt;
    },
    expectError: /\/tl: image \/media\/listing-hero\.png alt .* is not a tl dictionary alt/,
  },
  {
    id: "tl-listing-duplicated-in-page",
    description: "one /tl page renders the same listing image twice",
    mutate(dir) {
      const p = routeFile(dir, "/tl");
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("tl hero missing");
      const parent = img.parentNode;
      const copy = { ...img, attrs: img.attrs.map((a) => ({ ...a })), childNodes: [], parentNode: parent };
      parent.childNodes.splice(parent.childNodes.indexOf(img) + 1, 0, copy);
      writeHtml(p, doc);
    },
    proof(dir) {
      const doc = parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8"));
      return mainImgs(doc).filter((i) => getAttr(i, "src") === heroSrc).length === 2;
    },
    expectError: /\/tl: duplicate declared image \/media\/listing-hero\.png: expected exactly one instance, found 2/,
  },
  {
    id: "tl-listing-shared-by-two-tl-routes",
    description: "the /tl listing frame is also placed on /tl/modes",
    mutate(dir) {
      const p = routeFile(dir, TL_LISTING_DUP_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const main = findEls(doc, (el) => el.nodeName === "main")[0];
      if (!main) throw new Error("main missing");
      const src = imgBySrc(parseDoc(readFileSync(routeFile(dir, "/tl"), "utf8")), heroSrc);
      main.childNodes.push({ ...src, attrs: src.attrs.map((a) => ({ ...a })), childNodes: [], parentNode: main });
      writeHtml(p, doc);
    },
    proof(dir) {
      return Boolean(imgBySrc(parseDoc(readFileSync(routeFile(dir, TL_LISTING_DUP_ROUTE), "utf8")), heroSrc));
    },
    expectError: /listing frame \/media\/listing-hero\.png appears in multiple route bodies: .*\[tl\]/,
  },
  {
    id: "tl-route-missing",
    description: "a contract base path has no /tl page in the export",
    mutate(dir) {
      rmSync(routeFile(dir, "/tl/contact"));
    },
    proof(dir) {
      return !existsSync(routeFile(dir, "/tl/contact"));
    },
    expectError: /declared route missing from export: \/tl\/contact/,
  },
  {
    id: "tl-route-off-contract",
    description: "an extra page under /tl that no contract base path declares",
    mutate(dir) {
      cpSync(routeFile(dir, "/tl/about"), routeFile(dir, "/tl/extra"));
    },
    proof(dir) {
      return existsSync(routeFile(dir, "/tl/extra"));
    },
    expectError: /exported route not in contract inventory: \/tl\/extra/,
  },
  {
    id: "unknown-locale-route",
    description: "an exported page under a locale the contract does not serve",
    mutate(dir) {
      mkdirSync(join(dir, "xx"), { recursive: true });
      cpSync(routeFile(dir, "/tl/about"), routeFile(dir, "/xx/about"));
    },
    proof(dir) {
      return existsSync(routeFile(dir, "/xx/about"));
    },
    expectError: /exported route not in contract inventory: \/xx\/about/,
  },
  {
    id: "unknown-locale-contract",
    description: "the locale contract serves a locale that has no dictionary",
    mutate(dir) {
      const c = JSON.parse(readFileSync(DEFAULT_LOCALE_CONTRACT, "utf8"));
      c.locales = [...c.locales, "xx"];
      writeFileSync(join(dir, "locales-xx.json"), JSON.stringify(c, null, 2));
    },
    proof(dir) {
      return JSON.parse(readFileSync(join(dir, "locales-xx.json"), "utf8")).locales.includes("xx");
    },
    extraArgs: (dir) => ["--locale-contract", join(dir, "locales-xx.json")],
    expectError: /locale xx: dictionary missing/,
  },
  {
    id: "tl-dictionary-key-missing",
    description: "the tl dictionary lacks a footer label for a contract base path",
    mutate(dir) {
      // Works on a COPY of the dictionaries; the frozen inputs are never written.
      const copy = join(dir, "messages-copy");
      mkdirSync(copy, { recursive: true });
      for (const code of LOCALE_CTX.locales) {
        const dict = JSON.parse(readFileSync(join(DEFAULT_MESSAGES_DIR, `${code}.json`), "utf8"));
        if (code === "tl") delete dict.common.footer.labels["/about"];
        writeFileSync(join(copy, `${code}.json`), JSON.stringify(dict));
      }
    },
    proof(dir) {
      const dict = JSON.parse(readFileSync(join(dir, "messages-copy", "tl.json"), "utf8"));
      return !("/about" in dict.common.footer.labels);
    },
    extraArgs: (dir) => ["--messages-dir", join(dir, "messages-copy")],
    expectError: /locale tl: dictionary common\.footer\.labels\["\/about"\] missing for contract base path/,
  },
]
  : [];

const cases = [...enCases, ...tlCases];

const runnableCases = cases;

// Test-only injection into the actual first case — never skips into success.
if (INJECT_MODE === "missing") {
  delete cases[0].proof;
} else if (INJECT_MODE === "false") {
  cases[0].proof = () => false;
}

// Validate every case declares a proof function before running costly stages.
for (const c of runnableCases) {
  if (typeof c.proof !== "function" || typeof c.mutate !== "function") {
    console.error(`FAIL case ${c.id}: missing mandatory mutate/proof function`);
    process.exit(1);
  }
}

let failed = false;
let ran = 0;
let passed = 0;
const tmp = mkdtempSync(join(tmpdir(), "media-footer-neg-"));

try {
  const work = join(tmp, "out");

  // Pristine baseline FIRST: the real audit CLI must pass the unmutated export,
  // otherwise every "fails as designed" below proves nothing.
  if (!INJECT_MODE) {
    const baseline = runAuditCli({ outDir: OUT });
    if (baseline.code !== 0) {
      throw new Error(`FAIL baseline: pristine export fails the audit CLI\n${baseline.out}`);
    }
    console.log("ok   baseline: pristine export passes the audit CLI");
  }

  for (const testCase of runnableCases) {
    rmSync(work, { recursive: true, force: true });
    cpSync(OUT, work, { recursive: true });

    testCase.mutate(work);
    let proved;
    try {
      proved = testCase.proof(work);
    } catch (err) {
      throw new Error(
        `FAIL ${testCase.id}: case proof threw: ${err && err.message ? err.message : err}`,
      );
    }
    if (proved !== true) {
      // Throw so the finally block removes the isolated export before exit 1.
      throw new Error(`FAIL ${testCase.id}: case proof returned false`);
    }

    console.log(`${COSTLY_STAGE_MARKER}audit`);
    const contractPath =
      typeof testCase.contractPath === "function"
        ? testCase.contractPath(work)
        : CONTRACT_PATH;
    const audit = runAuditCli({
      outDir: work,
      contractPath,
      extraArgs: typeof testCase.extraArgs === "function" ? testCase.extraArgs(work) : [],
    });
    ran += 1;
    const messageOk = testCase.expectError.test(audit.out);
    const exitOk = audit.code !== 0;
    if (!exitOk) {
      console.error(`FAIL ${testCase.id}: audit process exited 0 in the violating state`);
      failed = true;
    } else if (!messageOk) {
      const first =
        audit.out.split("\n").find((l) => l.startsWith("FAIL")) || "(no FAIL line)";
      console.error(`FAIL ${testCase.id}: unexpected reason: ${first}`);
      failed = true;
    } else {
      console.log(`ok   ${testCase.id}: ${testCase.description} -> audit exit ${audit.code}`);
      passed += 1;
    }
  }

  // Injection children must not recurse into controls/smoke.
  if (!INJECT_MODE) {
    // Positive control: real smoke on pristine export (integration, not invented exit).
    console.log(`${COSTLY_STAGE_MARKER}smoke`);
    const smoke = runSmoke();
    if (smoke.code !== 0) {
      console.error("FAIL control: pristine export failed the complete smoke process");
      failed = true;
    } else {
      console.log("ok   control: pristine export passes the full smoke process");
    }

    // Quote/attribute-order control — prove parsed markup changed, then CLI passes.
    {
      const quoteDir = join(tmp, "quote-out");
      rmSync(quoteDir, { recursive: true, force: true });
      cpSync(OUT, quoteDir, { recursive: true });
      const p = routeFile(quoteDir, HERO_ROUTE);
      const doc = parseDoc(readFileSync(p, "utf8"));
      const img = imgBySrc(doc, heroSrc);
      if (!img) throw new Error("quote-control: hero missing");
      const originalAttrs = [...img.attrs];
      const heightAttr = originalAttrs.find((a) => a.name === "height" && !a.namespace && !a.prefix);
      const widthAttr = originalAttrs.find((a) => a.name === "width" && !a.namespace && !a.prefix);
      if (!heightAttr || !widthAttr) throw new Error("quote-control: baseline dimensions missing");
      img.attrs = [
        ...originalAttrs.filter((a) => a !== heightAttr && a !== widthAttr),
        heightAttr,
        widthAttr,
      ];
      writeHtml(p, doc);
      const after = parseDoc(readFileSync(p, "utf8"));
      const afterImg = imgBySrc(after, heroSrc);
      const names = (afterImg.attrs || []).map((a) => a.name);
      const orderChanged = names.indexOf("height") < names.indexOf("width") &&
        JSON.stringify(names) !== JSON.stringify(originalAttrs.map((a) => a.name));
      const unchangedValues = JSON.stringify([...afterImg.attrs].sort((a, b) => a.name.localeCompare(b.name))) ===
        JSON.stringify([...originalAttrs].sort((a, b) => a.name.localeCompare(b.name)));
      if (!orderChanged || !unchangedValues) {
        console.error("FAIL quote-control: parsed attribute order did not change");
        failed = true;
      } else {
        console.log(`${COSTLY_STAGE_MARKER}audit`);
        const audit = runAuditCli({ outDir: quoteDir });
        if (audit.code !== 0) {
          console.error("FAIL quote-control: rewrite should still pass the audit CLI");
          failed = true;
        } else {
          console.log("ok   quote-control: reordered width/height still passes audit CLI");
        }
      }
    }

    // Inject into the actual complete runner (missing + false), assert real exits.
    for (const mode of ["missing", "false"]) {
      const r = spawnSync(
        process.execPath,
        [THIS_RUNNER, `--inject-proof-failure=${mode}`],
        { encoding: "utf8", env: process.env, cwd: ROOT },
      );
      const out = `${r.stdout || ""}\n${r.stderr || ""}`;
      if (!Number.isInteger(r.status) || r.error) {
        throw new Error(`actual proof-control status unreadable: ${r.error?.message || r.signal || "null status"}`);
      }
      const status = r.status;
      const expectMsg =
        mode === "missing"
          ? /missing mandatory mutate\/proof function/i
          : /case proof returned false/i;
      if (status === 0) {
        console.error(`FAIL fail-closed: inject-${mode} exited 0`);
        failed = true;
      } else if (!expectMsg.test(out)) {
        console.error(
          `FAIL fail-closed: inject-${mode} missing named proof error (exit ${status})`,
        );
        failed = true;
      } else if (out.includes(COSTLY_STAGE_MARKER)) {
        console.error(
          `FAIL fail-closed: inject-${mode} reached costly stage before abort`,
        );
        failed = true;
      } else {
        console.log(
          `ok   fail-closed: inject-${mode} aborts nonzero without costly stage (exit ${status})`,
        );
      }
    }

    // Export must remain byte-identical to the pristine snapshot.
    for (const [file, hash] of pristineHashes) {
      if (!existsSync(file) || hashFile(file) !== hash) {
        console.error(`FAIL restoration: export bytes changed for ${file}`);
        failed = true;
      }
    }
    if (!failed) console.log("ok   restoration: original export byte-identical");
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (INJECT_MODE) {
  // Injection children should have exited earlier on proof failure.
  console.error(`FAIL inject-${INJECT_MODE}: reached end without aborting`);
  process.exit(1);
}

console.log(`\ndeclared ${runnableCases.length} (${cases.length} total); ran ${ran}; passed ${passed}`);
if (failed || ran !== runnableCases.length || passed !== runnableCases.length) {
  console.error("media-footer negative tests FAILED");
  process.exit(1);
}
console.log("media-footer negative tests passed");
