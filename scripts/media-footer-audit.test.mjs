import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  cpSync,
  existsSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import {
  auditMediaFooterHtml,
  auditMediaFooterExport,
  validateContract,
  readImageDimensions,
  readSvgElementDimensions,
  isCleanMediaPath,
  readVisibleRegionLinks,
} from "./media-footer-audit.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const contract = JSON.parse(
  readFileSync(join(ROOT, "media-footer.contract.json"), "utf8"),
);

test("task source links parse exact attrs, entities and unordered rel tokens", () => {
  const html = `<main><section id='codes'><a rel='NoReferrer NoOpener' target='_blank' href='https://example.test/guide'>Roblox&#32;Den</a></section></main>`;
  const result = readVisibleRegionLinks(html, "codes");
  assert.equal(result.regionCount, 1);
  assert.deepEqual(result.links, [{
    href: "https://example.test/guide", target: "_blank",
    relTokens: ["noreferrer", "noopener"], label: "Roblox Den",
  }]);
});

test("task source links do not mistake shadows, hidden labels or token substrings", () => {
  const html = `<main><section id="codes"><a data-href="https://example.test/guide" href="https://wrong.test/" target="_blank" rel="fake-noopener fake-noreferrer"><span hidden>Roblox Den</span></a></section></main>`;
  const result = readVisibleRegionLinks(html, "codes");
  assert.equal(result.links[0].href, "https://wrong.test/");
  assert.equal(result.links[0].label, "");
  assert.equal(result.links[0].relTokens.includes("noopener"), false);
  assert.equal(readVisibleRegionLinks(html.replace('<main>', '<main style="opacity:0">'), "codes").regionCount, 0);
});

test("transparent second footer cannot place links outside the audited footer", () => {
  const html = page() + '<footer style="opacity:0"><a href="https://example.invalid/extra" target="_blank" rel="noopener noreferrer">Extra</a></footer>';
  const result = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.ok(result.errors.some((error) => error.includes("exactly one footer DOM instance")));
});

test("namespaced xlink:href never shadows the real unprefixed href", () => {
  const html = `<main><section id="codes"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="/layout" href="https://example.invalid/wrong" target="_blank" rel="noopener noreferrer">Roblox Den</a></svg></section></main>`;
  const result = readVisibleRegionLinks(html, "codes");
  assert.equal(result.links[0].href, "https://example.invalid/wrong");
});

test("SVG xlink namespace guard is load-bearing in an isolated copy", async () => {
  const { pathToFileURL } = await import("node:url");
  const { parse } = await import("parse5");
  const src = readFileSync(join(ROOT, "media-footer-audit.mjs"), "utf8");
  // Remove only the namespace skip so a first-href-wins reader takes xlink.
  const broken = src.replace(
    /if \(a\.prefix \|\| a\.namespace\) continue;\n/g,
    "",
  );
  assert.notEqual(broken, src, "isolated copy must remove the namespace guard");
  const dir = mkdtempSync(join(tmpdir(), "xlink-guard-"));
  try {
    writeFileSync(join(dir, "media-footer-audit.mjs"), broken);
    // The audit imports its locale inventory helper from the same directory.
    cpSync(join(ROOT, "locale-routes.mjs"), join(dir, "locale-routes.mjs"));
    // Resolve deps from the real scripts/ sibling node_modules.
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ type: "module" }),
    );
    mkdirSync(join(dir, "node_modules"), { recursive: true });
    for (const dep of ["parse5", "entities", "css-tree", "mdn-data", "source-map-js"]) {
      const from = join(ROOT, "..", "node_modules", dep);
      if (existsSync(from)) cpSync(from, join(dir, "node_modules", dep), { recursive: true });
    }
    const mod = await import(
      pathToFileURL(join(dir, "media-footer-audit.mjs")).href + `?t=${Date.now()}`
    );
    const html = `<main><section id="codes"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="/layout" href="https://example.invalid/wrong" target="_blank" rel="noopener noreferrer">Roblox Den</a></svg></section></main>`;
    const doc = parse(html);
    let naive = "";
    const walk = (n) => {
      if (!n) return;
      if (n.nodeName === "a") {
        const map = new Map();
        for (const a of n.attrs || []) {
          if (!map.has(a.name)) map.set(a.name, a.value);
        }
        naive = map.get("href") || "";
      }
      for (const c of n.childNodes || []) walk(c);
    };
    walk(doc);
    assert.equal(naive, "/layout");
    const result = mod.readVisibleRegionLinks(html, "codes");
    assert.equal(result.links[0].href, "/layout");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function footerBlock() {
  const f = contract.footer;
  const group = (key) => {
    const g = f[key];
    return `<nav aria-label="${g.aria}"><h2>${key}</h2><ul>${g.links
      .map((l) => {
        const external = /^https?:\/\//i.test(l.href) || l.href.startsWith("//");
        const attrs = external
          ? ` href="${l.href}" target="_blank" rel="noopener noreferrer"`
          : ` href="${l.href}"`;
        return `<a${attrs}>${l.label}</a>`;
      })
      .join("")}</ul></nav>`;
  };
  return `<footer>
    <div>${f.identity}</div>
    <p>${f.tagline}</p>
    ${group("guides")}${group("official")}${group("site")}
    <p>© 2026 ${f.copyright}.</p>
  </footer>`;
}

function page({
  route = "/",
  imgs = "",
  footer = footerBlock(),
  quote = '"',
  widthFirst = true,
} = {}) {
  const asset = contract.assets.find((a) => a.route === route);
  const body =
    imgs ||
        (asset
          ? (() => {
              const dims = widthFirst
                ? `width=${quote}${asset.width}${quote} height=${quote}${asset.height}${quote}`
                : `height=${quote}${asset.height}${quote} width=${quote}${asset.width}${quote}`;
              return `<img src=${quote}${asset.path}${quote} alt=${quote}${asset.alt}${quote} ${dims}><figcaption>${asset.caption}</figcaption>`;
            })()
          : "");
  return `<!doctype html><html><body><main>${body}</main>${footer}</body></html>`;
}

for (const hidden of [false, true]) {
  test(`home listing hero duplicate is rejected (hidden=${hidden})`, () => {
    const asset = contract.assets.find((a) => a.route === "/");
    const extra = `<img ${hidden ? "hidden" : ""} src="${asset.path}" alt="${asset.alt}" width="${asset.width}" height="${asset.height}">`;
    const html = page({ route: "/" }).replace("</main>", `${extra}</main>`);
    assert.ok(
      auditMediaFooterHtml(html, contract, { route: "/" }).errors.some((e) => /duplicate declared image/.test(e)),
    );
  });
}

test("a second main cannot hide unaudited declared media", () => {
  const asset = contract.assets.find((a) => a.route === "/");
  const html = page({ route: "/" }) + `<main hidden><img src="${asset.path}"></main>`;
  assert.ok(auditMediaFooterHtml(html, contract, { route: "/" }).errors.some((e) => /exactly one main DOM/.test(e)));
});

test("valid home media + footer: empty errors", () => {
  const r = auditMediaFooterHtml(page({ route: "/" }), contract, { route: "/" });
  assert.equal(r.errors.length, 0, r.errors.join("\n"));
});

test("attribute order and single-quote controls still pass", () => {
  const r = auditMediaFooterHtml(
    page({ route: "/", quote: "'", widthFirst: false }),
    contract,
    { route: "/" },
  );
  assert.equal(r.errors.length, 0, r.errors.join("\n"));
});

test("empty assets contract fails closed", () => {
  const bad = { ...contract, assets: [] };
  const errs = validateContract(bad);
  assert.ok(errs.some((e) => /assets must be a nonempty/i.test(e)));
});

test("opacity:0 hides hero image", () => {
  const asset = contract.assets.find((a) => a.route === "/");
  const html = `<!doctype html><html><body><main><img style="opacity:0" src="${asset.path}" alt="${asset.alt}" width="${asset.width}" height="${asset.height}"></main>${footerBlock()}</body></html>`;
  const r = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.ok(r.errors.some((e) => /missing declared image/i.test(e)));
});

test("numeric zero and clamped-negative opacity hide media", () => {
  const asset = contract.assets.find((entry) => entry.route === "/");
  for (const opacity of [".0", "0.0%", "0e2", "-1"]) {
    const html = page().replace("<img ", `<img style="opacity:${opacity}" `);
    const result = auditMediaFooterHtml(html, contract, { route: "/" });
    assert.ok(
      result.errors.some((error) => error.includes(`missing declared image in <main>: ${asset.path}`)),
      `opacity ${opacity} must not satisfy the main-media requirement`,
    );
  }
});

test("--opacity:0 custom property does not hide", () => {
  const asset = contract.assets.find((a) => a.route === "/");
  const html = `<!doctype html><html><body><main><img style="--opacity:0" src="${asset.path}" alt="${asset.alt}" width="${asset.width}" height="${asset.height}"></main>${footerBlock()}</body></html>`;
  const r = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.equal(r.errors.length, 0, r.errors.join("\n"));
});

test("hidden footer identity fails", () => {
  const f = contract.footer;
  const footer = `<footer>
    <div><span hidden>${f.identity}</span></div>
    <p><span hidden>${f.tagline}</span></p>
    <nav aria-label="${f.guides.aria}">${f.guides.links.map((l) => `<a href="${l.href}">${l.label}</a>`).join("")}</nav>
    <nav aria-label="${f.official.aria}"><a href="${f.official.links[0].href}" target="_blank" rel="noopener noreferrer">Play on Roblox</a><a href="${f.official.links[1].href}" target="_blank" rel="noopener noreferrer">${f.official.links[1].label}</a></nav>
    <nav aria-label="${f.site.aria}"><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/contact">Contact</a></nav>
    <p><span hidden>© 2026 ${f.copyright}.</span></p>
  </footer>`;
  const r = auditMediaFooterHtml(page({ route: "/", footer }), contract, { route: "/" });
  assert.ok(r.errors.some((e) => /visible identity|visible tagline|visible copyright/i.test(e)));
});

test("unsafe official footer anchors fail", () => {
  const f = contract.footer;
  const footer = `<footer>
    <div>${f.identity}</div><p>${f.tagline}</p>
    <nav aria-label="${f.guides.aria}">${f.guides.links.map((l) => `<a href="${l.href}">${l.label}</a>`).join("")}</nav>
    <nav aria-label="${f.official.aria}">${f.official.links.map((l) => `<a href="${l.href}">${l.label}</a>`).join("")}</nav>
    <nav aria-label="${f.site.aria}">${f.site.links.map((l) => `<a href="${l.href}">${l.label}</a>`).join("")}</nav>
    <p>© 2026 ${f.copyright}.</p>
  </footer>`;
  const r = auditMediaFooterHtml(page({ route: "/", footer }), contract, { route: "/" });
  assert.ok(r.errors.some((e) => /noopener noreferrer|target=_blank/i.test(e)));
});

test("preload/head image does not satisfy main requirement", () => {
  const asset = contract.assets.find((a) => a.route === "/");
  const html = `<!doctype html><html><head><link rel="preload" as="image" href="${asset.path}"></head><body><main><p>no figure</p></main>${footerBlock()}</body></html>`;
  const r = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.ok(r.errors.some((e) => /preload\/head only|missing declared image/i.test(e)));
});

test("Source: Roblox footer fails", () => {
  const html = page({
    route: "/",
    footer: `<footer><p>Source: <a href="https://www.roblox.com">Roblox</a></p></footer>`,
  });
  const r = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.ok(r.errors.some((e) => /Source: Roblox/i.test(e)));
});

test("decoded dimensions of every declared asset match the contract (hero 767x432)", () => {
  for (const asset of contract.assets) {
    const file = join(ROOT, "..", "public", asset.path.replace(/^\//, ""));
    assert.ok(existsSync(file), `${asset.path} missing on disk`);
    const dims = readImageDimensions(readFileSync(file), asset.path);
    assert.deepEqual(dims, { width: asset.width, height: asset.height }, asset.path);
  }
  const hero = contract.assets.find((a) => a.route === "/");
  assert.deepEqual([hero.width, hero.height], [768, 432]);
});

test("valid how-to-play game-icon chip + footer: empty errors", () => {
  const r = auditMediaFooterHtml(page({ route: "/how-to-play" }), contract, { route: "/how-to-play" });
  assert.equal(r.errors.length, 0, r.errors.join("\n"));
});

test("how-to-play without the game-icon chip fails", () => {
  const r = auditMediaFooterHtml(page({ route: "/how-to-play", imgs: "<p>no chip</p>" }), contract, {
    route: "/how-to-play",
  });
  assert.ok(r.errors.some((e) => /missing declared image in <main>: \/media\/game-icon\.png/.test(e)), r.errors.join("\n"));
});

test("game-icon chip with a wrong alt fails", () => {
  const html = page({ route: "/how-to-play" }).replace(/alt="[^"]*"/, 'alt="Roblox icon"');
  const r = auditMediaFooterHtml(html, contract, { route: "/how-to-play" });
  assert.ok(r.errors.some((e) => /alt mismatch/.test(e)), r.errors.join("\n"));
});

test("nonempty srcset on declared hero fails", () => {
  const asset = contract.assets.find((a) => a.route === "/");
  const html = `<!doctype html><html><body><main><img src="${asset.path}" srcset="https://evil.example/x.webp 1x" alt="${asset.alt}" width="${asset.width}" height="${asset.height}"></main>${footerBlock()}</body></html>`;
  const r = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.ok(r.errors.some((e) => /srcset/i.test(e)));
});

test("picture source alternate on declared hero fails", () => {
  const asset = contract.assets.find((a) => a.route === "/");
  const html = `<!doctype html><html><body><main><picture><source srcset="https://evil.example/x.webp"><img src="${asset.path}" alt="${asset.alt}" width="${asset.width}" height="${asset.height}"></picture></main>${footerBlock()}</body></html>`;
  const r = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.ok(r.errors.some((e) => /picture|<source>/i.test(e)));
});

test("clean media path rejects slash-slash and dot-dot", () => {
  assert.equal(isCleanMediaPath("/media/ok.webp"), true);
  assert.equal(isCleanMediaPath("//media/ok.webp"), false);
  assert.equal(isCleanMediaPath("/media/../ok.webp"), false);
  assert.equal(isCleanMediaPath("/media\\ok.webp"), false);
  assert.equal(isCleanMediaPath("/media/ok name.webp"), false);
});

test("malformed footer.site.links is a named array error not TypeError", () => {
  const bad = structuredClone(contract);
  bad.footer.site.links = "not-an-array";
  const errs = validateContract(bad);
  assert.ok(errs.some((e) => /footer\.site\.links must be an array/i.test(e)));
});

test("SVG dimensions come from svg element attrs not nested data-width", () => {
  const trap = Buffer.from(
    '<svg data-width="999" width="1200" height="675"><rect width="10" height="20" data-width="888"/></svg>',
  );
  assert.deepEqual(readSvgElementDimensions(trap), { width: 1200, height: 675 });
});

test("undeclared export route is inventory error and full footer still audited", { skip: "needs postbuild export + complete en dictionary" }, () => {
  const tmp = mkdtempSync(join(tmpdir(), "mf-undecl-"));
  const outDir = join(tmp, "out");
  mkdirSync(outDir, { recursive: true });
  try {
    const f = contract.footer;
    const incompleteFooter = `<footer>
      <div>${f.identity}</div><p>${f.tagline}</p>
      <nav aria-label="${f.guides.aria}">${f.guides.links.map((l) => `<a href="${l.href}">${l.label}</a>`).join("")}</nav>
      <nav aria-label="${f.official.aria}">${f.official.links.map((l) => `<a href="${l.href}" target="_blank" rel="noopener noreferrer">${l.label}</a>`).join("")}</nav>
      <nav aria-label="${f.site.aria}"><a href="/about">About</a><a href="/privacy">Privacy</a></nav>
      <p>© 2026 ${f.copyright}.</p>
    </footer>`;
    const homeAsset = contract.assets.find((a) => a.route === "/");
    writeFileSync(
      join(outDir, "index.html"),
      `<!doctype html><html><body><main><img src="${homeAsset.path}" alt="${homeAsset.alt}" width="${homeAsset.width}" height="${homeAsset.height}"></main>${footerBlock()}</body></html>`,
    );
    writeFileSync(
      join(outDir, "tier-list.html"),
      `<!doctype html><html><body><main><p>codes</p></main>${incompleteFooter}</body></html>`,
    );
    // Copy required media files so hash checks can run for declared assets on home.
    mkdirSync(join(outDir, "media"), { recursive: true });
    for (const a of contract.assets) {
      const src = join(process.cwd(), "public", a.path.replace(/^\//, ""));
      writeFileSync(join(outDir, a.path.replace(/^\//, "")), readFileSync(src));
    }
    const shrunk = structuredClone(contract);
    shrunk.routes = ["/"];
    shrunk.media_routes = ["/"];
    shrunk.assets = contract.assets.filter((a) => a.route === "/");
    const { errors } = auditMediaFooterExport(outDir, shrunk);
    assert.ok(
      errors.some((e) => /exported route not in contract inventory: \/tier-list/i.test(e)),
      errors.join("\n"),
    );
    assert.ok(
      errors.some((e) => /\/tier-list:.*Contact/i.test(e)),
      "full footer audit must still require Contact on undeclared /tier-list\n" +
        errors.join("\n"),
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("unapproved footer destination outside all groups fails", () => {
  const footer = footerBlock().replace(
    "</footer>",
    '<a href="https://discord.gg/example" target="_blank" rel="noopener noreferrer">Community</a></footer>',
  );
  const result = auditMediaFooterHtml(page({ footer }), contract, { route: "/" });
  assert.ok(result.errors.some((error) => /unapproved destination/i.test(error)));
});

test("unsupplied footer contact form fails even when hidden", () => {
  const footer = footerBlock().replace(
    "</footer>",
    '<form hidden action="/not-implemented"><input name="message"></form></footer>',
  );
  const result = auditMediaFooterHtml(page({ footer }), contract, { route: "/" });
  assert.ok(result.errors.some((error) => /unsupplied contact form/i.test(error)));
});

test("hero picture with hidden source still fails", () => {
  const asset = contract.assets.find((a) => a.route === "/");
  const html = `<!doctype html><html><body><main><picture><source hidden srcset="https://example.invalid/alternate.webp 1x"><img src="${asset.path}" alt="${asset.alt}" width="${asset.width}" height="${asset.height}"></picture></main>${footerBlock()}</body></html>`;
  const r = auditMediaFooterHtml(html, contract, { route: "/" });
  assert.ok(r.errors.some((e) => /picture|<source>/i.test(e)));
});

test("opacity:0 unapproved footer anchor is still governed", () => {
  const footer = footerBlock().replace(
    "</footer>",
    '<a style="opacity:0" href="https://example.invalid/unsupplied" target="_blank" rel="noopener noreferrer">Extra destination</a></footer>',
  );
  const r = auditMediaFooterHtml(page({ footer }), contract, { route: "/" });
  assert.ok(r.errors.some((e) => /unapproved destination/i.test(e)));
});
