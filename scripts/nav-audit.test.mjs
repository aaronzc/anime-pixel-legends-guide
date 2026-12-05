import { test } from "node:test";
import assert from "node:assert/strict";
import { auditNavigation } from "./nav-audit.mjs";

const PRIMARY = [
  "/",
  "/codes",
  "/game-passes",
  "/badges",
  "/how-to-play",
  "/animals",
  "/zones",
  "/instruments",
];
const MORE = [];
const WEDGE = ["/codes", "/game-passes", "/badges"];
const OPTS = {
  expectedPrimaryHrefs: PRIMARY,
  expectedMoreHrefs: MORE,
  wedgeHrefs: WEDGE,
};

const LABELS = [
  "Home",
  "Codes",
  "Game Passes",
  "Badges",
  "How to Play",
  "Animals",
  "Zones",
  "Instruments",
];

function primaryAnchors(hrefs = PRIMARY, labels = LABELS, hrefAttr = (h) => `href="${h}"`) {
  return hrefs
    .map((h, i) => `<a ${hrefAttr(h)}>${labels[i]}</a>`)
    .join("");
}

function moreList(hrefs = MORE, labels = [], hrefAttr = (h) => `href="${h}"`) {
  if (!hrefs.length) return "";
  return `<ul id="nav-more-menu" hidden>${hrefs
    .map((h, i) => `<li><a ${hrefAttr(h)}>${labels[i] || h}</a></li>`)
    .join("")}</ul>`;
}

function page({
  primaryInner = primaryAnchors(),
  more = moreList(),
  navOpen = '<nav aria-label="Primary">',
  before = "",
  after = "",
} = {}) {
  return `<!doctype html><html><body>${before}<header>${navOpen}${primaryInner}</nav>${more}</header>${after}</body></html>`;
}

function audit(html, opts = OPTS) {
  return auditNavigation(html, opts);
}

function hasError(result, re) {
  return result.errors.some((e) => re.test(e));
}

test("valid nav: empty errors and locked href inventories", () => {
  const r = audit(page());
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
  assert.deepEqual(
    r.primaryLinks.map((l) => l.href),
    PRIMARY,
  );
  assert.deepEqual(r.moreLinks.map((l) => l.href), MORE);
  assert.equal(r.primaryNavCount, 1);
  assert.equal(r.moreMenuCount, 0);
  assert.equal(r.moreInsidePrimary, false);
});

test("exact aria-label=Primary only; data-aria-label is ignored", () => {
  const html = page({
    before: '<nav data-aria-label="Primary"><a href="/">Home</a></nav>',
  });
  const r = audit(html);
  assert.equal(r.primaryNavCount, 1);
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("missing Primary nav fails", () => {
  const html = `<header><nav aria-label="Footer"><a href="/">Home</a></nav>${moreList()}</header>`;
  const r = audit(html);
  assert.ok(hasError(r, /missing.*Primary|no Primary|Primary nav/i), r.errors.join(" | "));
});

test("duplicate Primary nav fails", () => {
  const html = page({
    after: '<nav aria-label="Primary"><a href="/">Home</a></nav>',
  });
  const r = audit(html);
  assert.ok(hasError(r, /duplicate.*Primary/i), r.errors.join(" | "));
});

test("unrelated nav before Primary is ignored", () => {
  const html = page({
    before: '<nav aria-label="Breadcrumb"><a href="/trail">Trail</a></nav>',
  });
  const r = audit(html);
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
  assert.deepEqual(
    r.primaryLinks.map((l) => l.href),
    PRIMARY,
  );
});

test("reads actual href only; data-href never substitutes", () => {
  const hrefs = [...PRIMARY];
  hrefs[0] = "/wrong";
  const inner = PRIMARY.map((want, i) => {
    const href = hrefs[i];
    const label = LABELS[i];
    if (i === 0) return `<a href="${href}" data-href="${want}">${label}</a>`;
    return `<a href="${href}">${label}</a>`;
  }).join("");
  const r = audit(page({ primaryInner: inner }));
  assert.ok(hasError(r, /Home href|must point at "\/"/i), r.errors.join(" | "));
  assert.equal(r.primaryLinks[0].href, "/wrong");
});

test("SVG namespaced xlink:href never shadows the real unprefixed href", () => {
  const inner = PRIMARY.map((href, i) => {
    const label = LABELS[i];
    if (i === 0) {
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="/" href="/wrong">${label}</a></svg>`;
    }
    return `<a href="${href}">${label}</a>`;
  }).join("");
  const r = audit(page({ primaryInner: inner }));
  assert.equal(r.primaryLinks[0].href, "/wrong");
  assert.ok(hasError(r, /Home href|must point at "\/"/i), r.errors.join(" | "));
});

test("SVG xlink namespace guard is load-bearing in an isolated copy", async () => {
  const { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync, cpSync, existsSync } =
    await import("node:fs");
  const { join, dirname } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { fileURLToPath, pathToFileURL } = await import("node:url");
  const here = dirname(fileURLToPath(import.meta.url));
  const src = readFileSync(join(here, "nav-audit.mjs"), "utf8");
  const broken = src.replace(
    /if \(a\.prefix \|\| a\.namespace\) continue;\n/g,
    "",
  );
  assert.notEqual(broken, src, "isolated copy must remove the namespace guard");
  const dir = mkdtempSync(join(tmpdir(), "nav-xlink-guard-"));
  try {
    writeFileSync(join(dir, "nav-audit.mjs"), broken);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
    mkdirSync(join(dir, "node_modules"), { recursive: true });
    for (const dep of ["parse5", "entities", "css-tree", "mdn-data", "source-map-js"]) {
      const from = join(here, "..", "node_modules", dep);
      if (existsSync(from)) cpSync(from, join(dir, "node_modules", dep), { recursive: true });
    }
    const mod = await import(
      pathToFileURL(join(dir, "nav-audit.mjs")).href + `?t=${Date.now()}`
    );
    const inner = PRIMARY.map((href, i) => {
      const label = LABELS[i];
      if (i === 0) {
        return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="/" href="/wrong">${label}</a></svg>`;
      }
      return `<a href="${href}">${label}</a>`;
    }).join("");
    const r = mod.auditNavigation(page({ primaryInner: inner }), OPTS);
    assert.equal(r.primaryLinks[0].href, "/");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("empty or missing href fails", () => {
  const inner = primaryAnchors().replace('href="/"', "href=\"\"");
  const r = audit(page({ primaryInner: inner }));
  assert.ok(hasError(r, /href|empty|missing/i), r.errors.join(" | "));
});

test("Home not first fails", () => {
  const hrefs = [...PRIMARY.slice(1), "/"];
  const labels = [...LABELS.slice(1), "Home"];
  const r = audit(page({ primaryInner: primaryAnchors(hrefs, labels) }));
  assert.ok(hasError(r, /Home.*FIRST|not FIRST|first/i), r.errors.join(" | "));
});

test("Home removed fails", () => {
  const labels = ["Start", ...LABELS.slice(1)];
  const r = audit(page({ primaryInner: primaryAnchors(PRIMARY, labels) }));
  assert.ok(hasError(r, /no Home|no entry labelled "Home"/i), r.errors.join(" | "));
});

test("duplicate Home fails", () => {
  const labels = ["Home", "Home", ...LABELS.slice(2)];
  const r = audit(page({ primaryInner: primaryAnchors(PRIMARY, labels) }));
  assert.ok(hasError(r, /duplicate Home|entries labelled "Home"/i), r.errors.join(" | "));
});

test("wrong Home href fails", () => {
  const hrefs = ["/home", ...PRIMARY.slice(1)];
  const r = audit(page({ primaryInner: primaryAnchors(hrefs) }));
  assert.ok(hasError(r, /Home href must point at "\/"|points at/i), r.errors.join(" | "));
});

test("Homepage label is not Home", () => {
  const labels = ["Homepage", ...LABELS.slice(1)];
  const r = audit(page({ primaryInner: primaryAnchors(PRIMARY, labels) }));
  assert.ok(hasError(r, /no Home|no entry labelled "Home"/i), r.errors.join(" | "));
});

test("Go home label is not Home", () => {
  const labels = ["Go home", ...LABELS.slice(1)];
  const r = audit(page({ primaryInner: primaryAnchors(PRIMARY, labels) }));
  assert.ok(hasError(r, /no Home|no entry labelled "Home"/i), r.errors.join(" | "));
});

test("nested split Home counts", () => {
  const inner = primaryAnchors().replace(
    ">Home<",
    "><span>Ho</span> <span>me</span><",
  );
  const r = audit(page({ primaryInner: inner }));
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("numeric-entity Home (Ho&#109;e) counts", () => {
  const inner = primaryAnchors().replace(">Home<", ">Ho&#109;e<");
  const r = audit(page({ primaryInner: inner }));
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("display:none Home label cannot satisfy Home", () => {
  const inner = primaryAnchors().replace(
    ">Home<",
    '><span style="display:none">Home</span><',
  );
  const r = audit(page({ primaryInner: inner }));
  assert.ok(hasError(r, /no Home|no entry labelled "Home"/i), r.errors.join(" | "));
});

test("hidden attribute on Home text cannot satisfy Home", () => {
  const inner = primaryAnchors().replace(
    ">Home<",
    "><span hidden>Home</span><",
  );
  const r = audit(page({ primaryInner: inner }));
  assert.ok(hasError(r, /no Home|no entry labelled "Home"/i), r.errors.join(" | "));
});

test("visibility:hidden Home cannot satisfy Home", () => {
  const inner = primaryAnchors().replace(
    ">Home<",
    '><span style="visibility: hidden">Home</span><',
  );
  const r = audit(page({ primaryInner: inner }));
  assert.ok(hasError(r, /no Home|no entry labelled "Home"/i), r.errors.join(" | "));
});

test("hidden primary ancestor cannot satisfy a visible entry", () => {
  const inner = `<a href="/" style="display:none">Home</a>${primaryAnchors(PRIMARY.slice(1), LABELS.slice(1))}`;
  const r = audit(page({ primaryInner: inner }));
  assert.ok(hasError(r, /no Home|no entry labelled "Home"/i), r.errors.join(" | "));
});

test("visible Home plus hidden irrelevant span still passes", () => {
  const inner = primaryAnchors().replace(
    ">Home<",
    '>Home<span style="display:none">noise</span><',
  );
  const r = audit(page({ primaryInner: inner }));
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

// Continuous-prefix fixtures (synthetic multi-wedge inventory).
const ORDER_PRIMARY = ["/", "/words", "/badges", "/codes"];
const ORDER_LABELS = ["Home", "Words", "Badges", "Codes"];
const ORDER_MORE = ["/about", "/privacy"];
const ORDER_MORE_LABELS = ["Items", "Updates"];
const ORDER_WEDGES = ["/words", "/badges"];
const ORDER_OPTS = {
  expectedPrimaryHrefs: ORDER_PRIMARY,
  expectedMoreHrefs: ORDER_MORE,
  wedgeHrefs: ORDER_WEDGES,
};

function orderPage(hrefs = ORDER_PRIMARY, labels = ORDER_LABELS) {
  return page({
    primaryInner: primaryAnchors(hrefs, labels),
    more: moreList(ORDER_MORE, ORDER_MORE_LABELS),
  });
}

test("gap between wedges fails continuous prefix", () => {
  // Former relative-order false pass: non-wedge between two wedges.
  const hrefs = ["/", "/words", "/codes", "/badges"];
  const labels = ["Home", "Words", "Codes", "Badges"];
  const r = audit(
    orderPage(hrefs, labels),
    { ...ORDER_OPTS, expectedPrimaryHrefs: hrefs },
  );
  assert.ok(hasError(r, /wedge order broken: expected prefix/i), r.errors.join(" | "));
});

test("wedge order inverted fails", () => {
  const hrefs = ["/", "/badges", "/codes", "/words"];
  const labels = ["Home", "Badges", "Codes", "Words"];
  const r = audit(
    orderPage(hrefs, labels),
    { ...ORDER_OPTS, expectedPrimaryHrefs: hrefs },
  );
  assert.ok(hasError(r, /wedge order/i), r.errors.join(" | "));
  assert.ok(
    !r.errors.some((e) => /first-three/i.test(e)),
    r.errors.join(" | "),
  );
});

test("strongest wedge after ordinary task fails", () => {
  const hrefs = ["/", "/codes", "/words", "/badges"];
  const labels = ["Home", "Codes", "Words", "Badges"];
  const r = audit(
    orderPage(hrefs, labels),
    { ...ORDER_OPTS, expectedPrimaryHrefs: hrefs },
  );
  assert.ok(hasError(r, /wedge order/i), r.errors.join(" | "));
});

test("continuous prefix with four wedges beyond first three passes", () => {
  const hrefs = ["/", "/w1", "/w2", "/w3", "/w4", "/other"];
  const labels = ["Home", "W1", "W2", "W3", "W4", "Other"];
  const r = audit(orderPage(hrefs, labels), {
    expectedPrimaryHrefs: hrefs,
    expectedMoreHrefs: ORDER_MORE,
    wedgeHrefs: ["/w1", "/w2", "/w3", "/w4"],
  });
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("shipped continuous three-wedge prefix passes", () => {
  const r = audit(page());
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
  assert.deepEqual(r.primaryLinks.map((l) => l.href).slice(0, 4), [
    "/",
    "/codes",
    "/game-passes",
    "/badges",
  ]);
});

test("wedge entirely missing fails", () => {
  const hrefs = ["/", "/codes", "/badges", "/how-to-play"];
  const labels = ["Home", "Codes", "Badges", "How to Play"];
  const r = audit(
    orderPage(hrefs, labels),
    {
      ...ORDER_OPTS,
      expectedPrimaryHrefs: hrefs,
      wedgeHrefs: ["/words", "/badges"],
    },
  );
  assert.ok(hasError(r, /wedge order/i), r.errors.join(" | "));
});

test("empty wedge list fails without first-three wording", () => {
  const r = audit(orderPage(), { ...ORDER_OPTS, wedgeHrefs: [] });
  assert.ok(r.errors.length > 0, "empty wedgeHrefs must fail");
  assert.ok(
    r.errors.some((e) => /wedge/i.test(e) && !/first-three/i.test(e)),
    r.errors.join(" | "),
  );
});

test("duplicate wedgeHrefs fails closed", () => {
  const r = audit(orderPage(), {
    ...ORDER_OPTS,
    wedgeHrefs: ["/words", "/words"],
  });
  assert.ok(hasError(r, /duplicate wedgeHrefs/i), r.errors.join(" | "));
});

test("malformed wedgeHrefs including / fails closed", () => {
  const r = audit(orderPage(), { ...ORDER_OPTS, wedgeHrefs: ["/"] });
  assert.ok(hasError(r, /malformed wedgeHrefs/i), r.errors.join(" | "));
});

test("protocol-relative wedgeHrefs fails closed even when the nav matches it", () => {
  // "//example.invalid/w" is an off-site URL. A gate that only checks the first
  // character would accept it, and with a matching nav the audit would pass.
  const bad = "//example.invalid/w";
  const r = audit(page({ primaryInner: primaryAnchors(["/", bad], ["Home", "W"]) }), {
    ...ORDER_OPTS,
    expectedPrimaryHrefs: ["/", bad],
    wedgeHrefs: [bad],
  });
  assert.ok(hasError(r, /malformed wedgeHrefs/i), r.errors.join(" | "));
});

test("wedgeHrefs containing whitespace fails closed", () => {
  const r = audit(orderPage(), { ...ORDER_OPTS, wedgeHrefs: ["/ words"] });
  assert.ok(hasError(r, /malformed wedgeHrefs/i), r.errors.join(" | "));
});

test("wrong primary href order fails", () => {
  const hrefs = ["/", "/game-passes", "/badges", ...PRIMARY.slice(3)];
  const labels = ["Home", "Anomalies", "Badges", ...LABELS.slice(3)];
  const r = audit(page({ primaryInner: primaryAnchors(hrefs, labels) }));
  assert.ok(hasError(r, /primary.*href|order/i), r.errors.join(" | "));
});

const SAMPLE_MORE = ["/about", "/privacy"];
const SAMPLE_MORE_LABELS = ["About", "Privacy"];
const MORE_OPTS = {
  expectedPrimaryHrefs: PRIMARY,
  expectedMoreHrefs: SAMPLE_MORE,
  wedgeHrefs: WEDGE,
};

test("wrong More href order fails when overflow is configured", () => {
  const more = ["/wrong-more", SAMPLE_MORE[1]];
  const r = audit(page({ more: moreList(more, SAMPLE_MORE_LABELS) }), MORE_OPTS);
  assert.ok(hasError(r, /More.*href|order/i), r.errors.join(" | "));
});

test("missing More menu fails when overflow is configured", () => {
  const r = audit(page({ more: "" }), MORE_OPTS);
  assert.ok(hasError(r, /More menu|missing.*More/i), r.errors.join(" | "));
});

test("More menu nested inside Primary nav fails", () => {
  const html = `<header><nav aria-label="Primary">${primaryAnchors()}${moreList(SAMPLE_MORE, SAMPLE_MORE_LABELS)}</nav></header>`;
  const r = audit(html, MORE_OPTS);
  assert.ok(
    hasError(r, /More.*inside Primary|nested INSIDE Primary/i),
    r.errors.join(" | "),
  );
  assert.equal(r.moreInsidePrimary, true);
});

test("maximum nine primary links", () => {
  const hrefs = [...PRIMARY, "/extra-a", "/extra-b", "/extra-c"];
  const labels = [...LABELS, "Extra A", "Extra B", "Extra C"];
  const r = audit(page({ primaryInner: primaryAnchors(hrefs, labels) }));
  assert.ok(
    hasError(r, /count-budget failure|max(?:imum)?.?9|want ≤9|<= 9/i),
    r.errors.join(" | "),
  );
});

test("exactly one More item fails", () => {
  const r = audit(page({ more: moreList(["/about"], ["About"]) }), {
    ...MORE_OPTS,
    expectedMoreHrefs: ["/about"],
  });
  assert.ok(hasError(r, /exactly one|single|not have exactly one/i), r.errors.join(" | "));
});

test("single-quoted Primary href and aria-label", () => {
  const html = page({
    navOpen: "<nav aria-label='Primary'>",
    primaryInner: primaryAnchors(PRIMARY, LABELS, (h) => `href='${h}'`),
  });
  const r = audit(html);
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("single-quoted More href", () => {
  const r = audit(
    page({ more: moreList(SAMPLE_MORE, SAMPLE_MORE_LABELS, (h) => `href='${h}'`) }),
    MORE_OPTS,
  );
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("reordered nav/anchor attrs", () => {
  const inner = PRIMARY.map(
    (h, i) => `<a class="x" href="${h}" id="n${i}">${LABELS[i]}</a>`,
  ).join("");
  const html = page({
    navOpen: '<nav class="site-nav" aria-label="Primary" data-x="1">',
    primaryInner: inner,
  });
  const r = audit(html);
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("valid unquoted hrefs", () => {
  const inner = PRIMARY.map((h, i) => `<a href=${h}>${LABELS[i]}</a>`).join("");
  const r = audit(page({ primaryInner: inner }));
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("encoded Home href &#47; counts as /", () => {
  const inner = primaryAnchors().replace('href="/"', 'href="&#47;"');
  const r = audit(page({ primaryInner: inner }));
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
  assert.equal(r.primaryLinks[0].href, "/");
});

test("script/template markup is ignored for nav text", () => {
  const poison = `<script>document.write('<nav aria-label="Primary"><a href="/x">Home</a></nav>')</script>
<template><nav aria-label="Primary"><a href="/y">Home</a></nav></template>`;
  const r = audit(page({ before: poison }));
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
  assert.equal(r.primaryNavCount, 1);
});

test("duplicate attrs keep first href (parser semantics)", () => {
  const inner = primaryAnchors().replace(
    'href="/"',
    'href="/wrong" href="/"',
  );
  const r = audit(page({ primaryInner: inner }));
  assert.ok(hasError(r, /Home href|must point at "\/"/i), r.errors.join(" | "));
  assert.equal(r.primaryLinks[0].href, "/wrong");
});

test("primaryNavCount and moreMenuCount reflect inventories", () => {
  const r = audit(page());
  assert.equal(r.primaryLinks.length, PRIMARY.length);
  assert.equal(r.moreLinks.length, 0);
});

test("options must be the real inventories; empty options do not vacuous-pass", () => {
  const r = audit(page(), {
    expectedPrimaryHrefs: [],
    expectedMoreHrefs: [],
    wedgeHrefs: [],
  });
  assert.ok(r.errors.length > 0, "empty expected inventories must not vacuous-pass");
});

// ---- parent boundary fixtures (nav-parser-boundary-fix-spec.md) ----
const PARENT_OPTS = {
  expectedPrimaryHrefs: ["/", "/badges", "/codes"],
  expectedMoreHrefs: ["/about", "/privacy"],
  wedgeHrefs: ["/badges"],
};
const PARENT_HTML = `<header><nav aria-label="Primary"><a href="/">Home</a><a href="/badges">Badges</a><a href="/codes">Codes</a></nav><ul id="nav-more-menu" hidden><li><a href="/about">About</a></li><li><a href="/privacy">Privacy</a></li></ul></header>`;

test("parent fixture: normal header passes", () => {
  const r = audit(PARENT_HTML, PARENT_OPTS);
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test("parent fixture: HTML hidden on HEADER ancestor fails", () => {
  const r = audit(
    PARENT_HTML.replace("<header>", "<header hidden>"),
    PARENT_OPTS,
  );
  assert.ok(r.errors.length > 0, "hidden header must fail");
});

test("parent fixture: HTML hidden on primary WEDGE anchor fails", () => {
  const r = audit(
    PARENT_HTML.replace('href="/badges"', 'hidden href="/badges"'),
    PARENT_OPTS,
  );
  assert.ok(r.errors.length > 0, "hidden wedge must fail");
  assert.ok(
    r.errors.some((e) => /wedge order|wrong primary href order/i.test(e)),
    r.errors.join(" | "),
  );
});

test("parent fixture: empty wedgeHrefs fails", () => {
  const r = audit(PARENT_HTML, { ...PARENT_OPTS, wedgeHrefs: [] });
  assert.ok(r.errors.length > 0, "empty wedgeHrefs must fail");
  assert.ok(
    r.errors.some((e) => /wedge/i.test(e) && !/first-three/i.test(e)),
    r.errors.join(" | "),
  );
});

test('parent fixture: style="--display:none" on Home passes', () => {
  const r = audit(
    PARENT_HTML.replace('href="/"', 'style="--display:none" href="/"'),
    PARENT_OPTS,
  );
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test('parent fixture: style="display:none!important;display:inline" on Home fails', () => {
  const r = audit(
    PARENT_HTML.replace(
      'href="/"',
      'style="display:none!important;display:inline" href="/"',
    ),
    PARENT_OPTS,
  );
  assert.ok(r.errors.length > 0, "important hide must beat later normal display");
  assert.ok(
    r.errors.some((e) => /no Home|no entry labelled "Home"/i.test(e)),
    r.errors.join(" | "),
  );
});

test('parent fixture: style="display:none;display:inline" on Home passes', () => {
  const r = audit(
    PARENT_HTML.replace(
      'href="/"',
      'style="display:none;display:inline" href="/"',
    ),
    PARENT_OPTS,
  );
  assert.equal(r.errors.length, 0, r.errors.join(" | "));
});

test('parent fixture: style="display:/*comment*/none" on Home fails', () => {
  const r = audit(
    PARENT_HTML.replace(
      'href="/"',
      'style="display:/*comment*/none" href="/"',
    ),
    PARENT_OPTS,
  );
  assert.ok(r.errors.length > 0, "comment inside display:none must still hide");
  assert.ok(
    r.errors.some((e) => /no Home|no entry labelled "Home"/i.test(e)),
    r.errors.join(" | "),
  );
});

// ---- unsafe scroller alignment (nav-safe-alignment-fix-spec.md) ----
function scrollerPage(justifyToken) {
  return page({
    navOpen: `<nav aria-label="Primary" class="flex flex-nowrap overflow-x-auto ${justifyToken}">`,
  });
}

test("horizontal scroller + sm:justify-end is unsafe alignment", () => {
  const r = audit(scrollerPage("sm:justify-end"));
  assert.ok(r.errors.length > 0, "expected unsafe alignment errors");
  assert.ok(
    hasError(r, /primary nav uses unsafe alignment in horizontal scroller/i),
    r.errors.join(" | "),
  );
});

test("horizontal scroller + sm:justify-end-safe passes (normalized tokens)", () => {
  const ok = audit(scrollerPage("sm:justify-end-safe"));
  assert.equal(ok.errors.length, 0, ok.errors.join(" | "));
  const normalized = audit(
    page({
      navOpen:
        '<nav   aria-label="Primary" class="  overflow-x-auto   flex-nowrap   sm:justify-end-safe  flex ">',
    }),
  );
  assert.equal(normalized.errors.length, 0, normalized.errors.join(" | "));
});

test("horizontal scroller + justify-center fails; justify-center-safe passes", () => {
  const bad = audit(scrollerPage("justify-center"));
  assert.ok(
    hasError(bad, /primary nav uses unsafe alignment in horizontal scroller/i),
    bad.errors.join(" | "),
  );
  const good = audit(scrollerPage("justify-center-safe"));
  assert.equal(good.errors.length, 0, good.errors.join(" | "));
});
