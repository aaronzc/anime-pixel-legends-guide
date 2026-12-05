// Pure navigation HTML audit. No I/O, network, spawn, or writes.
//
// Static-visibility boundary: HTML `hidden` plus inline style declarations
// for display/visibility, resolved with css-tree declarationList parsing
// (cascade + !important; custom properties ignored; comments stripped by the
// CSS parser). Stylesheet / variable-dependent computed visibility remains a
// separate actual-browser check. aria-hidden alone is NOT a CSS hide.
// The More ul may be hidden while closed; its href inventory is still collected.
import { parse } from "parse5";
import * as csstree from "css-tree";

const SKIP_TAGS = new Set(["script", "style", "template", "noscript"]);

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

/**
 * Resolve whether an inline style attribute hides the element.
 * Uses css-tree declarationList + property/value grammar matching.
 */
function styleHides(style) {
  if (!style) return false;
  let display = null; // { hide: boolean, important: boolean }
  let visibility = null;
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
      if (prop.startsWith("--")) return; // custom properties are not display/visibility
      if (prop !== "display" && prop !== "visibility") return;
      if (!csstree.lexer.matchDeclaration(node).matched) return;
      const val = csstree.generate(node.value).trim().toLowerCase();
      const important = Boolean(node.important);
      const hide =
        prop === "display"
          ? val === "none"
          : val === "hidden" || val === "collapse";
      const cur = prop === "display" ? display : visibility;
      // Later declaration wins within the same importance; !important beats normal.
      if (!cur || (important && !cur.important) || (important === cur.important)) {
        if (prop === "display") display = { hide, important };
        else visibility = { hide, important };
      }
    },
  });
  return Boolean(display?.hide || visibility?.hide);
}

function isSelfHidden(el) {
  if (!el || el.nodeName === "#document" || el.nodeName === "#document-fragment") {
    return false;
  }
  if (hasAttr(el, "hidden")) return true;
  return styleHides(getAttr(el, "style"));
}

/** True if el or any ancestor up to the document is structurally hidden. */
function isHidden(el) {
  let cur = el;
  while (cur) {
    if (cur.nodeName === "#document" || cur.nodeName === "#document-fragment") {
      break;
    }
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

function collectBy(root, pred) {
  const out = [];
  walkElements(root, (el) => {
    if (pred(el)) out.push(el);
  });
  return out;
}

/** Visible decoded text under el; skips hidden subtrees and non-rendered tags. */
function visibleText(el) {
  let out = "";
  function go(node) {
    if (!node) return;
    if (node.nodeName === "#comment") return;
    if (node.nodeName === "#text") {
      out += node.value;
      return;
    }
    if (SKIP_TAGS.has(node.nodeName)) return;
    if (node !== el && isSelfHidden(node)) return;
    for (const child of node.childNodes || []) go(child);
  }
  go(el);
  return out;
}

function normalizeHomeKey(label) {
  return label.replace(/\s+/g, "");
}

function isHomeLabel(label, homeLabel) {
  if (homeLabel !== undefined) return normalizeHomeKey(label) === normalizeHomeKey(homeLabel);
  return /^home$/i.test(normalizeHomeKey(label));
}

function anchorHref(a) {
  if (!hasAttr(a, "href")) return null;
  return getAttr(a, "href");
}

function readLinks(container, { requireVisible }) {
  const anchors = [];
  walkElements(container, (el) => {
    if (el.nodeName === "a") anchors.push(el);
  });
  const links = [];
  for (const a of anchors) {
    const hidden = isHidden(a);
    if (requireVisible && hidden) continue;
    const href = anchorHref(a);
    const label = visibleText(a).replace(/\s+/g, " ").trim();
    links.push({ href, label, hidden, el: a });
  }
  return links;
}

/** Parsed class tokens from the exact class attribute (whitespace-normalized). */
function classTokens(el) {
  const raw = getAttr(el, "class");
  if (!raw) return [];
  return String(raw).trim().split(/\s+/).filter(Boolean);
}

/**
 * Tailwind horizontal overflow scroller: overflow-x-auto(/scroll), with optional
 * breakpoint variants. Known layout contract only — not arbitrary CSS.
 */
function isHorizontalOverflowScroller(tokens) {
  return tokens.some((t) => {
    const base = t.includes(":") ? t.slice(t.lastIndexOf(":") + 1) : t;
    return base === "overflow-x-auto" || base === "overflow-x-scroll";
  });
}

/**
 * Unsafe end/center packing inside a horizontal scroller (incl. breakpoint
 * variants). Safe flex-end/center (`*-safe`) remain valid.
 */
function hasUnsafeScrollerAlignment(tokens) {
  return tokens.some((t) => {
    const base = t.includes(":") ? t.slice(t.lastIndexOf(":") + 1) : t;
    return base === "justify-end" || base === "justify-center";
  });
}

/**
 * @param {string} html
 * @param {{ expectedPrimaryHrefs: string[], expectedMoreHrefs: string[], wedgeHrefs: string[],
 *   primaryLabel?: string, homeLabel?: string, homeHref?: string, expectedLabels?: string[] }} opts
 *   Locale options (all default to the English behaviour): primaryLabel is the
 *   nav's aria-label, homeLabel the visible Home text, homeHref the Home
 *   destination (`/tl` on a localized page), expectedLabels the visible label of
 *   each expectedPrimaryHrefs entry, in order (the locale dictionary's `nav`).
 *   wedgeHrefs — the site's ORDERED distinct wedge URL list (highest priority
 *   first). Visible primary hrefs must begin with the continuous prefix
 *   ["/", ...wedgeHrefs]. No top-three cap, no gaps, no weaker-wedge inversion.
 */
export function auditNavigation(html, opts) {
  const {
    expectedPrimaryHrefs,
    expectedMoreHrefs,
    wedgeHrefs,
    primaryLabel = "Primary",
    homeLabel,
    homeHref = "/",
    expectedLabels,
  } = opts || {};

  const errors = [];
  if (
    !Array.isArray(expectedPrimaryHrefs) ||
    !Array.isArray(expectedMoreHrefs) ||
    !Array.isArray(wedgeHrefs) ||
    expectedPrimaryHrefs.length === 0
  ) {
    errors.push(
      "auditNavigation requires non-empty expectedPrimaryHrefs and wedgeHrefs; expectedMoreHrefs may be empty when the site has no overflow",
    );
    return {
      primaryLinks: [],
      moreLinks: [],
      primaryNavCount: 0,
      moreMenuCount: 0,
      moreInsidePrimary: false,
      errors,
    };
  }

  // Wedge declaration fails closed: empty, duplicate, or malformed (incl. "/").
  if (wedgeHrefs.length === 0) {
    errors.push(
      "empty wedgeHrefs: ordered wedge list is required (highest priority first)",
    );
  } else {
    const seen = new Set();
    for (const w of wedgeHrefs) {
      // An on-site path only: "/" is Home, "//host/path" is protocol-relative and
      // would point at ANOTHER host, and a path never contains whitespace.
      const validShape =
        typeof w === "string" &&
        w.length > 1 &&
        w.startsWith("/") &&
        !w.startsWith("//") &&
        !/\s/.test(w);
      if (!validShape) {
        errors.push(
          `malformed wedgeHrefs entry: ${JSON.stringify(w)} (need an on-site path like "/words", not "/" or "//host")`,
        );
        break;
      }
      if (seen.has(w)) {
        errors.push(`duplicate wedgeHrefs entry: ${w}`);
        break;
      }
      seen.add(w);
    }
  }

  const doc = parse(String(html ?? ""));

  const primaryNavs = collectBy(
    doc,
    (el) => el.nodeName === "nav" && getAttr(el, "aria-label") === primaryLabel,
  );
  const moreMenus = collectBy(
    doc,
    (el) => el.nodeName === "ul" && getAttr(el, "id") === "nav-more-menu",
  );

  const primaryNavCount = primaryNavs.length;
  const moreMenuCount = moreMenus.length;

  if (primaryNavCount === 0) {
    errors.push(`missing Primary nav (aria-label="${primaryLabel}")`);
  } else if (primaryNavCount > 1) {
    errors.push(
      `duplicate Primary nav: found ${primaryNavCount}, want exactly one`,
    );
  }

  if (moreMenuCount === 0) {
    if (Array.isArray(expectedMoreHrefs) && expectedMoreHrefs.length > 0) {
      errors.push('missing More menu (id="nav-more-menu")');
    }
  } else if (moreMenuCount > 1) {
    errors.push(
      `duplicate More menu: found ${moreMenuCount}, want exactly one`,
    );
  }

  const primaryNav = primaryNavs[0] || null;
  const moreMenu = moreMenus[0] || null;

  if (primaryNav) {
    const tokens = classTokens(primaryNav);
    if (
      isHorizontalOverflowScroller(tokens) &&
      hasUnsafeScrollerAlignment(tokens)
    ) {
      errors.push(
        "primary nav uses unsafe alignment in horizontal scroller",
      );
    }
  }

  let moreInsidePrimary = false;
  if (primaryNav && moreMenu) {
    let cur = moreMenu.parentNode;
    while (cur) {
      if (cur === primaryNav) {
        moreInsidePrimary = true;
        break;
      }
      cur = cur.parentNode;
    }
    if (moreInsidePrimary) {
      errors.push(
        "More menu nested INSIDE Primary nav — overflow will clip it",
      );
    }
  }

  // Primary inventory is VISIBLE entries only: a hidden anchor/ancestor cannot
  // satisfy the expected href order or the wedge-order rule.
  const primaryRaw = primaryNav
    ? readLinks(primaryNav, { requireVisible: true })
    : [];
  // More ul is intentionally hidden while closed; still inventory all hrefs.
  const moreRaw = moreMenu
    ? readLinks(moreMenu, { requireVisible: false })
    : [];

  const primaryLinks = primaryRaw.map(({ href, label }) => ({ href, label }));
  const moreLinks = moreRaw.map(({ href, label }) => ({ href, label }));

  if (primaryNav) {
    if (primaryLinks.length > 9) {
      errors.push(
        `primary nav count-budget failure: ${primaryLinks.length} links, want ≤9`,
      );
    }

    for (const [i, link] of primaryLinks.entries()) {
      if (link.href === null) {
        errors.push(`primary link ${i + 1} missing href attribute`);
      } else if (link.href === "") {
        errors.push(`primary link ${i + 1} has empty href`);
      }
      if (!link.label) {
        errors.push(`primary link ${i + 1} has empty visible label`);
      }
    }

    const homeIndexes = [];
    for (const [i, raw] of primaryRaw.entries()) {
      if (!isHomeLabel(raw.label, homeLabel)) continue;
      homeIndexes.push(i);
    }

    if (homeIndexes.length === 0) {
      errors.push(
        `no Home: primary nav has no visible entry labelled "Home" ` +
          `(nav: ${primaryLinks.map((l) => l.label || l.href).join(" > ")})`,
      );
    } else if (homeIndexes.length > 1) {
      errors.push(
        `duplicate Home: primary nav has ${homeIndexes.length} visible entries labelled "Home" ` +
          `(positions ${homeIndexes.map((i) => i + 1).join(", ")})`,
      );
    } else if (homeIndexes[0] !== 0) {
      errors.push(
        `Home not FIRST: labelled "Home" is at position ${homeIndexes[0] + 1} of ${primaryLinks.length}`,
      );
    } else if (primaryLinks[0].href !== homeHref) {
      errors.push(
        `Home href must point at "${homeHref}": got "${primaryLinks[0].href}"`,
      );
    }

    const gotPrimary = primaryLinks.map((l) => l.href);

    if (wedgeHrefs.length > 0 && !errors.some((e) => /wedgeHrefs/i.test(e))) {
      const expectedPrefix = [homeHref, ...wedgeHrefs];
      const actualPrefix = gotPrimary.slice(0, expectedPrefix.length);
      if (JSON.stringify(actualPrefix) !== JSON.stringify(expectedPrefix)) {
        errors.push(
          `wedge order broken: expected prefix [${expectedPrefix.join(", ")}] but ` +
            `rendered primary is [${gotPrimary.join(", ")}]`,
        );
      }
    }

    if (JSON.stringify(gotPrimary) !== JSON.stringify(expectedPrimaryHrefs)) {
      errors.push(
        `wrong primary href order: [${gotPrimary.join(", ")}] ≠ [${expectedPrimaryHrefs.join(", ")}]`,
      );
    }

    if (expectedLabels !== undefined) {
      const gotLabels = primaryLinks.map((l) => l.label);
      if (
        expectedLabels.length !== expectedPrimaryHrefs.length ||
        JSON.stringify(gotLabels) !== JSON.stringify(expectedLabels)
      ) {
        errors.push(
          `wrong primary labels: [${gotLabels.join(", ")}] ≠ [${expectedLabels.join(", ")}]`,
        );
      }
    }
  }

  if (moreMenu) {
    for (const [i, link] of moreLinks.entries()) {
      if (link.href === null) {
        errors.push(`More link ${i + 1} missing href attribute`);
      } else if (link.href === "") {
        errors.push(`More link ${i + 1} has empty href`);
      }
    }

    if (moreLinks.length === 1) {
      errors.push(
        "More nav has a single entry — overflow must stay multi-item or fold into primary",
      );
    } else if (moreLinks.length < 2) {
      errors.push(
        `More nav count-budget failure: ${moreLinks.length} items, want ≥2`,
      );
    }

    const gotMore = moreLinks.map((l) => l.href);
    if (JSON.stringify(gotMore) !== JSON.stringify(expectedMoreHrefs)) {
      errors.push(
        `wrong More href order: [${gotMore.join(", ")}] ≠ [${expectedMoreHrefs.join(", ")}]`,
      );
    }
  }

  return {
    primaryLinks,
    moreLinks,
    primaryNavCount,
    moreMenuCount,
    moreInsidePrimary,
    errors,
  };
}
