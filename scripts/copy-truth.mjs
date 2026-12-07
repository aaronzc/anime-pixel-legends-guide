// Public-copy truth helpers (shared by the smoke and its negative suites).
//
// Every rule here is payload-derived: the site's frozen `src/data/*.json` is
// the only source of "how many codes", "which pass is cheapest" and "which
// Robux/Cash amounts exist". A sentence that contradicts the payload is a
// defect, not a style choice.
import { parse } from "parse5";

function workingRowsFromPayload(codes) {
  const rows = codes?.codes ?? codes?.data ?? [];
  return rows.filter((r) => {
    const status = String(r.status || "").toLowerCase();
    return status === "active" || status === "working" || status === "reported working";
  });
}

const XLINK = "http://www.w3.org/1999/xlink";

/** Attributes a browser actually resolves: plain, non-namespaced only. */
function plainAttr(el, name) {
  for (const a of el.attrs || []) {
    if (a.prefix || a.namespace) continue;
    if (a.name === name) return a.value;
  }
  return undefined;
}

function collect(root, pred) {
  const out = [];
  const rec = (n) => {
    if (!n) return;
    if (n.nodeName && !n.nodeName.startsWith("#") && pred(n)) out.push(n);
    for (const c of n.childNodes || []) rec(c);
  };
  rec(root);
  return out;
}

function ownText(el) {
  let out = "";
  const rec = (n) => {
    if (!n) return;
    if (n.nodeName === "#text") {
      out += n.value || "";
      return;
    }
    if (n.nodeName === "#comment") return;
    if (["script", "style", "template", "noscript"].includes(n.nodeName)) return;
    // Browser block boundaries separate words; inline nodes do not. This
    // preserves `in<span>vent</span>` without joining `</h1><p>4` into `codes4`.
    const boundary = BLOCK_TAGS.has(n.nodeName) || COPY_CONTAINER_TAGS.has(n.nodeName);
    if (boundary) out += " ";
    for (const c of n.childNodes || []) rec(c);
    if (boundary) out += " ";
  };
  rec(el);
  return out;
}

export function decodeEntities(s) {
  return String(s)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&apos;/g, "'");
}

/** Public document text: preserve inline words and separate block regions. */
export function domText(html) {
  return ownText(parse(html)).replace(/\s+/g, " ").trim();
}

/** Every public metadata string: meta description, og/twitter, JSON-LD. */
export function metadataStrings(html) {
  const doc = parse(html);
  const parts = [];
  for (const meta of collect(doc, (n) => n.nodeName === "meta")) {
    const key = (
      plainAttr(meta, "name") ||
      plainAttr(meta, "property") ||
      ""
    ).toLowerCase();
    if (key || plainAttr(meta, "http-equiv")) {
      parts.push(plainAttr(meta, "content") || "");
    }
  }
  for (const title of collect(doc, (n) => n.nodeName === "title")) {
    parts.push(ownText(title));
  }
  // Public leaf fields only. Wrapper keys are walked so nested FAQ answers
  // and @graph entries stay visible; url/@id are never treated as prose.
  const PUBLIC_JSONLD_KEYS = new Set([
    "description",
    "name",
    "headline",
    "text",
    "abstract",
    "alternativeheadline",
    "keywords",
    "caption",
  ]);
  const collectStrings = (value, isPublic = false) => {
    if (typeof value === "string") {
      if (isPublic) parts.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const v of value) collectStrings(v, isPublic);
      return;
    }
    if (value && typeof value === "object") {
      for (const [key, v] of Object.entries(value)) {
        const k = key.toLowerCase();
        if (["url", "@id", "@type", "@context"].includes(k)) continue;
        collectStrings(v, PUBLIC_JSONLD_KEYS.has(k));
      }
    }
  };
  for (const script of collect(doc, (n) => n.nodeName === "script")) {
    const type = (plainAttr(script, "type") || "").toLowerCase();
    if (type !== "application/ld+json") continue;
    // ownText() skips script/style payloads, so read the script's own text
    // child directly — a JSON-LD description is public copy.
    const raw = (script.childNodes || [])
      .filter((n) => n.nodeName === "#text")
      .map((n) => n.value || "")
      .join("");
    try {
      collectStrings(JSON.parse(raw));
    } catch {
      parts.push(raw);
    }
  }
  return parts.join("\n");
}

const BLOCK_TAGS = new Set([
  "p",
  "li",
  "td",
  "th",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "blockquote",
  "dd",
  "dt",
  "figcaption",
  "summary",
]);

const COPY_CONTAINER_TAGS = new Set([
  "title", "body", "main", "header", "footer", "nav", "article", "section",
  "div", "table", "caption", "thead", "tbody", "tfoot", "tr", "ul", "ol", "dl",
  "details", "figure", "br", "hr",
]);

/** Text of each block element (used for scoped claims like "the cheapest"). */
export function blockTexts(html) {
  const doc = parse(html);
  return collect(doc, (n) => BLOCK_TAGS.has(n.nodeName)).map((el) =>
    ownText(el).replace(/\s+/g, " ").trim(),
  );
}

/**
 * Semantic families of banned public copy. Literal substrings are not enough:
 * a synonym, a number-entity or a split element all escape a substring list.
 */
export const BAN_FAMILIES = [
  {
    name: "voluntary non-affiliation disclaimer",
    re: /\b(?:not affiliated|no affiliation with|non-affiliated|not associated with|unofficial|independent of the developer)\b/i,
  },
  {
    name: "research-process denial",
    re: /\bwe (?:do not|don't|never|will not|won't)\s+(?:publish|invent|make up|guess|fabricate)\b/i,
  },
  {
    name: "research-process denial",
    re: /\b(?:instead of|rather than)\s+guessing\b/i,
  },
  {
    name: "research-process denial",
    re: /\bnever guess (?:the )?(?:amounts?|numbers?|cash total|prices?)\b/i,
  },
  {
    name: "daily cadence claim",
    re: /\b(?:check|checks|checked|re-?check(?:ed|s)?|update[sd]?|refreshed?)\b[\w\s,'-]{0,20}\bdaily\b|\bdaily\s+(?:checks?|re-?checks?|updates?)\b/i,
  },
  {
    name: "author redemption claim",
    re: /\b(?:was|were) redeemed in-game by the authors\b/i,
  },
  {
    name: "author redemption claim",
    re: /\bno code was redeemed by us\b/i,
  },
  {
    name: "author verification claim",
    re: /\b(?:we|the authors) (?:tested|verified) the codes\b/i,
  },
  {
    name: "official code claim",
    re: /\bcodes?\b[^.]{0,80}\b(?:are|is)\s+official\b/i,
  },
  {
    name: "official code claim",
    re: /\bofficial codes? lists?\b/i,
  },
];

const NUMBER_WORDS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  dozen: 12,
  "a dozen": 12,
};
const COUNT_TOKEN = `(?:\\d+|a\\s+dozen|${Object.keys(NUMBER_WORDS).filter((w) => !w.includes(" ")).join("|")})`;

function splitSentences(text) {
  return String(text)
    .split(/\n+|(?<=[.!?;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function numberFromToken(token) {
  const cleaned = token.replace(/,/g, "");
  if (/^\d+$/.test(cleaned)) return Number(cleaned);
  return NUMBER_WORDS[cleaned.toLowerCase().replace(/\s+/g, " ")] ?? null;
}

/**
 * Build the payload-derived truth used by the checks.
 * `codes` = src/data/codes.json, `passes` = src/data/game-passes.json.
 */
export function buildPayloadTruth(codes, passes) {
  const rows = codes?.codes ?? codes?.data ?? [];
  const active = workingRowsFromPayload(codes);
  const expired = (codes?.expired || []).concat(
    rows.filter((r) => String(r.status || "").toLowerCase() === "expired"),
  );
  const disputed = rows.filter((r) => String(r.status || "").toLowerCase() === "disputed");
  const cashFromRewards = [];
  for (const row of rows) {
    const reward = String(row.reward ?? row.desc ?? "");
    for (const m of reward.matchAll(/(\d[\d,]*)\s*Cash\b/gi)) {
      const n = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(n)) cashFromRewards.push(n);
    }
  }
  const flatCash = active.filter((r) => typeof r.cash === "number");
  const cashTotal = flatCash.reduce((s, r) => s + r.cash, 0) + cashFromRewards.reduce((s, v) => s + v, 0);
  const passRows = (passes?.passes ?? passes?.data ?? []).map((p) => ({
    ...p,
    price: p.price ?? p.price_robux,
    forSale: p.is_for_sale ?? p.for_sale ?? p.isForSale ?? p.forSale,
    desc: p.desc ?? p.description ?? p.displayDescription ?? p.dev_description,
  }));
  const prices = passRows
    .map((p) => p.price)
    .filter((v) => typeof v === "number");
  const pricedRows = passRows.filter(
    (p) => typeof p.price === "number" && p.forSale === true,
  );
  const cheapest = pricedRows.length
    ? pricedRows.reduce((a, b) => (a.price <= b.price ? a : b))
    : { name: "", price: null };
  const passNames = passRows.map((p) => p.name);
  const robuxFromDescriptions = [];
  for (const pass of passRows) {
    const desc = pass.desc ?? pass.description ?? "";
    for (const m of String(desc).matchAll(/(\d[\d,]*)\s*(?:R\$|Robux\b)/gi)) {
      const n = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(n)) robuxFromDescriptions.push(n);
    }
  }
  const robuxTotal = prices.reduce((s, v) => s + v, 0);
  return {
    activeCodes: active,
    expiredCodes: expired,
    disputedCodes: disputed,
    codeRows: rows,
    cashAmounts: new Set([
      ...rows.map((r) => r.cash).filter((v) => typeof v === "number"),
      ...cashFromRewards,
      cashTotal,
    ]),
    reputationAmounts: new Set([
      ...rows.map((r) => r.reputation).filter((v) => typeof v === "number"),
      active.reduce((s, r) => s + (r.reputation || 0), 0),
    ]),
    robuxAmounts: new Set([...prices, ...robuxFromDescriptions, robuxTotal]),
    cashTotal,
    reputationTotal: active.reduce((s, r) => s + (r.reputation || 0), 0),
    robuxTotal,
    passPrices: passRows.map((p) => ({ name: p.name, price: p.price })),
    passCount: passRows.length,
    passNames,
    cheapestPass: cheapest.name,
    cheapestPrice: cheapest.price,
  };
}

function checkAmounts(text, label, re, allowed) {
  const failures = [];
  for (const m of text.matchAll(re)) {
    const value = numberFromToken(m[1]);
    if (value == null) continue;
    if (!allowed.has(value)) {
      failures.push(
        `${label} amount ${m[1]} is not in the frozen payload (allowed: ${[...allowed].join(", ")})`,
      );
    }
  }
  return failures;
}

function expectedCodeCount(matchText, truth) {
  const t = matchText.toLowerCase();
  if (/\b(?:stopped working|expired)\b/.test(t)) return truth.expiredCodes.length;
  if (/\bdisputed\b/.test(t)) return truth.disputedCodes.length;
  if (
    /\b(?:reported working|working codes?|community-reported(?:\s+as)?\s+working|active)\b/.test(
      t,
    )
  ) {
    return truth.activeCodes.length;
  }
  if (/\b(?:all|total)\b/.test(t)) return truth.codeRows.length;
  return null;
}

/** Recognizable status-count claims; skips singular "one expired code" asides. */
const CODE_COUNT_CLAIM_RE = new RegExp(
  `\\b((?:all|total(?:\\s+of)?)\\s+)?(${COUNT_TOKEN})\\s+(?:` +
    `codes?\\s+(?:are|is)\\s+(?:community-reported\\s+as\\s+working|reported\\s+working|active|expired)|` +
    `(?:(?:are|is)\\s+)?reported\\s+working(?:\\s+codes?)?|` +
    `(?:active|working)(?:\\s+codes?)?|community-reported\\s+as\\s+working|` +
    `(?:(?:known|reported|listed)\\s+)?(?:codes?\\s+)?(?:have|has)\\s+(?:already\\s+)?(?:stopped\\s+working|expired)|` +
    `of\\s+them\\s+(?:have\\s+)?stopped\\s+working|expired(?:\\s+codes?)?|` +
    `(?:codes?\\s+)?(?:(?:are|is)\\s+)?(?:marked|listed|reported)\\s+(?:as\\s+)?expired(?:\\s+codes?)?|` +
    `(?:codes?\\s+)?(?:(?:are|is)\\s+)?(?:listed\\s+as\\s+)?disputed(?:\\s+codes?)?|codes?)\\b`,
  "gi",
);

/**
 * A count claim is only a subset when the sentence never says "all"/"there
 * are" and the count is demonstrative ("the other codes that raise Cash").
 * "There are nine reported working codes that are listed below" is a TOTAL
 * claim, not a subset — a relative clause does not downgrade it.
 */
function countClaimScope(before, after, explicitPrefix) {
  const explicitTotal =
    Boolean(explicitPrefix) || /\bthere\s+(?:are|is)\s*$/i.test(before);
  const subset =
    /\bthe other\s*$/i.test(before) ||
    /^\s+(?:that|which|of (?:the|these))\b/i.test(after);
  return { explicitTotal, subset: subset && !explicitTotal };
}

function checkCountClaims(text, truth, route, failures) {
  const passRe = new RegExp(
    `\\b(${COUNT_TOKEN})\\s+(?:game passes?|passes|are currently for sale|together cost|passes priced)\\b`,
    "gi",
  );
  for (const sentence of splitSentences(text)) {
    for (const m of sentence.matchAll(CODE_COUNT_CLAIM_RE)) {
      const value = numberFromToken(m[2]);
      const expected = expectedCodeCount(m[0], truth);
      if (expected == null) continue;
      const before = sentence.slice(Math.max(0, m.index - 40), m.index);
      const after = sentence.slice(m.index + m[0].length);
      const { explicitTotal, subset } = countClaimScope(before, after, m[1]);
      const singularAside = value === 1 && /\bexpired code$/i.test(m[0]);
      if (!explicitTotal && (subset || singularAside)) continue;
      if (value == null || value !== expected) {
        failures.push(`${route}: code count "${m[0].trim()}" is not the payload count (${expected})`);
      }
    }
    for (const m of sentence.matchAll(passRe)) {
      const value = numberFromToken(m[1]);
      const before = sentence.slice(Math.max(0, m.index - 70), m.index);
      const after = sentence.slice(m.index + m[0].length);
      const explicitTotal = /\b(?:all(?:\s+the)?|total(?: number)?(?: of)?|every one of the|there are|there is)\s*$/i.test(before) ||
        /currently for sale/i.test(m[0]) || /^\s+(?:in total|altogether|are currently for sale)\b/i.test(after);
      // "All the nine game passes" is still a total claim: the definite
      // article between the quantifier and the count does not soften it.
      // "The first four game passes" names a leading subset, not the total.
      const subset = /\b(?:the(?: other)?|first|earliest|latest)\s*$/i.test(before) ||
        /^\s+(?:that|which|of (?:the|these))\b/i.test(after);
      if (!explicitTotal && subset) continue;
      if (value == null || value !== truth.passCount) {
        failures.push(`${route}: game pass count "${m[0].trim()}" is not the payload count (${truth.passCount})`);
      }
    }
  }
}

/**
 * Aggregate ("total") claims in both directions:
 *   prefix  — "the reported Cash total is 10,000 Cash"
 *   postfix — "10,000 Cash in total before you have sold a single tree"
 * A postfix total is still a total, so it must be checked against the same
 * payload total as a prefix one.
 */
const AGGREGATE_RE = new RegExp(
  `\\b(?:total(?:\\s+(?:cash|reputation|robux|cost))?|(?:cash|reputation|robux)\\s+(?:total|sum)|sum|combined(?:\\s+(?:rewards?|cost|payouts?))?|together(?:\\s+(?:cost|pay|pays|are worth|give|gives))?|flat\\s+(?:cash\\s+)?(?:rewards?|payouts?)(?:\\s+total)?)(?:\\s+(?:is|of|are|worth|cost|costs|pay|pays|credits|comes to|add up to))*\\s*:?\\s*(\\d[\\d,]*)\\s*(Cash\\b|Reputation\\b|Robux\\b|R\\$)` +
    `|\\b(\\d[\\d,]*)\\s*(Cash\\b|Reputation\\b|Robux\\b)\\s+(?:in\\s+total|total|combined\\s+together)\\b`,
  "gi",
);
function checkAggregateClaims(text, truth, route, failures) {
  for (const m of text.matchAll(AGGREGATE_RE)) {
    // Branch 1 (prefix) owns groups 1/2; branch 2 (postfix) owns groups 3/4.
    const prefix = m[1] !== undefined;
    const amountToken = prefix ? m[1] : m[3];
    const currencyToken = prefix ? m[2] : m[4];
    const value = numberFromToken(amountToken);
    const currency = /^cash$/i.test(currencyToken) ? "Cash" :
      /^reputation$/i.test(currencyToken) ? "Reputation" : "Robux";
    const expected = currency === "Cash" ? truth.cashTotal :
      currency === "Reputation" ? truth.reputationTotal : truth.robuxTotal;
    if (value !== expected) {
      failures.push(`${route}: ${currency} total ${amountToken} is not the payload total (${expected})`);
    }
  }
}

/** "compared with 2x Reputation" — the comparison object, not the subject. */
const COMPARISON_BEFORE = /\b(?:compared\s+(?:with|to)|versus|vs\.?|rather\s+than|instead\s+of)\s*$/i;

function checkCheapestClaims(text, truth, route, failures) {
  for (const sentence of splitSentences(text.replace(/[’‘]/g, "'"))) {
    let previousName = null;
    let previousPrice = null;
    // A comparison clause ("2x Cash, compared with 2x Reputation, is the
    // cheapest pass") must not let the compared-against pass become the
    // subject of the claim, so the clause break includes comparison markers.
    const clauses = sentence.split(
      /\s+(?:and|but|while|whereas)\s+|,\s+(?=(?:2x |VIP\b|First Frost\b|Instant Delivery\b|compared\b|versus\b|vs\.?\b))/i,
    );
    for (const clause of clauses) {
      const lower = clause.toLowerCase();
      // A pass name must match as a WHOLE NAME, not as a substring. "Present
      // Pro" occurs inside "Co-op Present Pro", and a plain indexOf would
      // report the shorter name at the longer name's position — which then
      // made a CORRECT "Co-op Present Pro is the cheapest pass" claim fail.
      // Match each name at a word boundary and keep the longest match at any
      // given position.
      const mentions = [];
      for (const name of truth.passNames) {
        const needle = name.toLowerCase();
        let from = 0;
        for (;;) {
          const at = lower.indexOf(needle, from);
          if (at < 0) break;
          const before = at === 0 ? " " : lower[at - 1];
          const after = lower[at + needle.length] ?? " ";
          const boundaryBefore = !/[a-z0-9]/i.test(before);
          const boundaryAfter = !/[a-z0-9]/i.test(after);
          if (boundaryBefore && boundaryAfter) {
            mentions.push({ name, index: at });
          }
          from = at + 1;
        }
      }
      const deduped = [];
      for (const m of mentions.sort((a, b) => a.index - b.index)) {
        const overlapping = deduped.find(
          (d) => m.index >= d.index && m.index < d.index + d.name.length,
        );
        if (overlapping) {
          // Keep the longer name at this position.
          if (m.name.length > overlapping.name.length) {
            Object.assign(overlapping, m);
          }
          continue;
        }
        deduped.push(m);
      }
      mentions.length = 0;
      mentions.push(...deduped);
      // A pass named after a comparison marker ("compared with 2x
      // Reputation") is the object of the comparison, not the subject of
      // the claim, so it can never satisfy the subject check.
      const comparable = mentions.filter(
        (m) => !COMPARISON_BEFORE.test(clause.slice(Math.max(0, m.index - 24), m.index)),
      );
      mentions.length = 0;
      mentions.push(...comparable);
      const prices = [...clause.matchAll(/(\d[\d,]*)\s*(?:R\$|Robux\b)/gi)];
      const cheapest = /\bcheapest\b/i.exec(clause);
      if (cheapest && !/\b(?:not|isn't)\s+(?:the\s+)?$/i.test(clause.slice(0, cheapest.index))) {
        const before = mentions.filter((m) => m.index < cheapest.index);
        const after = mentions.filter((m) => m.index >= cheapest.index);
        const anaphoric = /^\s*(?:it|this|that|is|it's)\b/i.test(clause) ||
          // "2x Cash, compared with 2x Reputation, is the cheapest pass" —
          // the clause opens on the comparison, so its subject is the pass
          // named in the clause before it.
          /^\s*(?:compared\s+(?:with|to)|versus|vs\.?)\b/i.test(clause);
        const subject = before.at(-1)?.name || after[0]?.name || (anaphoric ? previousName : null);
        if (subject && subject !== truth.cheapestPass) {
          failures.push(`${route}: "cheapest" is claimed for a pass that is not the payload cheapest (${truth.cheapestPass})`);
        }
        // The price that must equal the payload cheapest is the one bound to
        // the "cheapest" claim — the nearest price after it, or the nearest
        // price before it when the claim ends the clause. A decoy price that
        // merely sits earlier in the clause must not satisfy the claim.
        const price =
          prices.find((p) => p.index >= cheapest.index) ||
          [...prices].reverse().find((p) => p.index < cheapest.index) ||
          (anaphoric ? previousPrice : null);
        if (price) {
          const value = numberFromToken(price[1]);
          if (value !== truth.cheapestPrice) {
            failures.push(`${route}: "cheapest" is claimed next to ${price[0].trim()}, but the payload cheapest is ${truth.cheapestPrice} R$`);
          }
        }
      }
      if (mentions.length) previousName = mentions.at(-1).name;
      if (prices.length) previousPrice = prices.at(-1);
    }
  }
}

/**
 * All copy-truth failures for one document. `route` is only used in messages.
 * Pass `{ raw: true }` for non-HTML public text (llms.txt): never strip
 * `<script>` / code fences from that surface.
 */
export function copyTruthFailures(input, truth, route, { raw = false } = {}) {
  const failures = [];
  const copy = raw
    ? String(input)
    : `${domText(input)}\n${metadataStrings(input)}`;

  const semanticCopy = copy.replace(/[’‘]/g, "'");
  for (const family of BAN_FAMILIES) {
    if (family.re.test(semanticCopy)) {
      failures.push(`${route}: ${family.name} in public copy`);
    }
  }

  failures.push(
    ...checkAmounts(copy, "Robux", /(\d[\d,]*)\s*(?:R\$|Robux\b)/gi, truth.robuxAmounts),
  );
  failures.push(
    // Require a word boundary before the digits so official pass text like
    // "x2 Cash" / "x1.5 Cash" is not treated as a bare Cash payout claim.
    ...checkAmounts(copy, "Cash", /(?<![x.\d])(\d[\d,]*)\s*Cash\b/gi, truth.cashAmounts),
  );
  failures.push(
    ...checkAmounts(
      copy,
      "Reputation",
      /(\d[\d,]*)\s*Reputation\b/gi,
      truth.reputationAmounts,
    ),
  );

  // Each assertion binds to its own block/metadata field, not a sentence
  // accidentally joined to a neighbouring heading or source label.
  const claimBlocks = raw ? [copy] : [...blockTexts(input), ...metadataStrings(input).split("\n")];
  for (const block of claimBlocks) {
    checkCountClaims(block, truth, route, failures);
    checkAggregateClaims(block, truth, route, failures);
    checkCheapestClaims(block, truth, route, failures);
  }

  return [...new Set(failures)];
}

export { XLINK };
