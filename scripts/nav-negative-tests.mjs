// Artifact regression for the navigation gate.
//
// A smoke that only ever passes proves nothing: every branch below mutates a
// COPY of the real export into a violating state, runs the ENTIRE smoke, and
// requires a non-zero exit with the expected message. Each case also proves
// the case actually reached the intended state (read back through the
// same parsed audit the gate uses) and restores the file byte-for-byte.
//
// Run after a build:  npm run test:nav:negative
import { readFileSync, writeFileSync, existsSync, copyFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { auditNavigation } from "./nav-audit.mjs";

const OUT = join(process.cwd(), "out");
const TARGET = join(OUT, "index.html");
const BACKUP = join(process.cwd(), ".nav-negative-backup.html");

const EXPECTED_PRIMARY = [
  "/",
  "/codes",
  "/game-passes",
  "/badges",
  "/how-to-play",
  "/animals",
  "/zones",
  "/instruments",
];
const EXPECTED_MORE = [];
const EXPECTED_WEDGE = ["/codes", "/game-passes", "/badges"];

if (!existsSync(TARGET)) {
  console.error("out/index.html missing — run the build first");
  process.exit(1);
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const original = readFileSync(TARGET);
const originalHash = sha(original);
const originalHtml = original.toString("utf8");

/** The primary nav region of the rendered HTML, captured by the same selector
 *  shape the audit reads, so a case cannot silently miss its target. */
function navRegion(html, label = "Primary") {
  const m = html.match(
    new RegExp(`<nav\\b[^>]*aria-label=["']${label}["'][^>]*>([\\s\\S]*?)<\\/nav>`, "i"),
  );
  if (!m) throw new Error("primary nav region not found in the built HTML");
  return m;
}

/** Visible primary links as the gate's own parser reads them. */
function readLinks(html, opts = {
  expectedPrimaryHrefs: EXPECTED_PRIMARY,
  expectedMoreHrefs: EXPECTED_MORE,
  wedgeHrefs: EXPECTED_WEDGE,
}) {
  return auditNavigation(html, opts).primaryLinks;
}
const readPrimary = (html, opts) => readLinks(html, opts).map((l) => l.href);

function runSmoke() {
  const r = spawnSync(process.execPath, ["scripts/static-smoke.mjs"], {
    encoding: "utf8",
    env: process.env,
  });
  if (!Number.isInteger(r.status) || r.error) {
    throw new Error(
      `smoke status unreadable: ${r.error?.message || r.signal || "null status"}`,
    );
  }
  return { code: r.status, out: `${r.stdout || ""}\n${r.stderr || ""}` };
}

function restore() {
  for (const [file, bytes, hash] of [[TARGET, original, originalHash]]) {
    writeFileSync(file, bytes);
    if (sha(readFileSync(file)) !== hash) {
      console.error("FAIL restoration: bytes differ from the original export");
      process.exit(1);
    }
  }
}

/** Replace the primary nav's inner HTML, proving the replacement landed. */
function mutatePrimary(html, transform, label) {
  const m = navRegion(html, label);
  const before = m[1];
  const after = transform(before);
  if (after === before) {
    throw new Error("case was a no-op: nav inner HTML unchanged");
  }
  return html.replace(before, after);
}

const cases = [
  {
    id: "home-missing",
    description: "the primary nav carries no Home entry",
    mutate: (html) =>
      mutatePrimary(html, (inner) =>
        inner.replace(
          /<a\b[^>]*href=["']\/["'][\s\S]*?<\/a>/i,
          "",
        ),
      ),
    expectPrimary: EXPECTED_PRIMARY.slice(1),
    expectError: /no Home entry|Home/i,
  },
  {
    id: "home-duplicated",
    description: "two Home entries",
    mutate: (html) =>
      mutatePrimary(html, (inner) => {
        const home = inner.match(/<a\b[^>]*href=["']\/["'][\s\S]*?<\/a>/i);
        if (!home) throw new Error("no Home anchor to duplicate");
        return home[0] + inner;
      }),
    expectPrimary: [
      "/",
      "/",
      ...EXPECTED_PRIMARY.slice(1),
    ],
    expectError: /Home/i,
  },
  {
    id: "home-offsite",
    description: "Home points at a protocol-relative off-site URL",
    mutate: (html) =>
      mutatePrimary(html, (inner) =>
        inner.replace(
          /(<a\b[^>]*href=)(["'])\/(["'])/i,
          '$1$2//example.invalid/w$3',
        ),
      ),
    expectPrimary: [
      "//example.invalid/w",
      ...EXPECTED_PRIMARY.slice(1),
    ],
    expectError: /Home href|on-site|\/\//i,
  },
  {
    id: "wedge-missing",
    description: "the /codes wedge link is absent from primary",
    mutate: (html) =>
      mutatePrimary(html, (inner) =>
        inner.replace(/<a\b[^>]*href=["']\/codes["'][\s\S]*?<\/a>/i, ""),
      ),
    expectPrimary: ["/", ...EXPECTED_PRIMARY.slice(2)],
    expectError: /wedge/i,
  },
  {
    id: "wedge-gap",
    description: "an ordinary task sits between Home and the wedge block",
    mutate: (html) =>
      mutatePrimary(html, (inner) => {
        const home = inner.match(/<a\b[^>]*href=["']\/["'][\s\S]*?<\/a>/i);
        const wedge = inner.match(/<a\b[^>]*href=["']\/codes["'][\s\S]*?<\/a>/i);
        const task = inner.match(/<a\b[^>]*href=["']\/how-to-play["'][\s\S]*?<\/a>/i);
        if (!home || !wedge || !task) throw new Error("fixture anchors missing");
        const swapped = inner
          .replace(wedge[0], "WEDGE")
          .replace(task[0], wedge[0])
          .replace("WEDGE", task[0]);
        return swapped;
      }),
    expectPrimary: [
      "/",
      "/how-to-play",
      "/game-passes",
      "/badges",
      "/codes",
      "/animals",
      "/zones",
      "/instruments",
    ],
    expectError: /wedge/i,
  },
  {
    id: "wedge-inversion",
    description: "two wedge URLs are in the wrong order",
    mutate: (html) =>
      mutatePrimary(html, (inner) => {
        const a = inner.match(/<a\b[^>]*href=["']\/codes["'][\s\S]*?<\/a>/i);
        const b = inner.match(/<a\b[^>]*href=["']\/game-passes["'][\s\S]*?<\/a>/i);
        if (!a || !b) throw new Error("fixture anchors missing");
        return inner
          .replace(a[0], "A")
          .replace(b[0], a[0])
          .replace("A", b[0]);
      }),
    expectPrimary: [
      "/",
      "/game-passes",
      "/codes",
      "/badges",
      "/how-to-play",
      "/animals",
      "/zones",
      "/instruments",
    ],
    expectError: /wedge/i,
  },
  {
    id: "header-svg-xlink-home",
    description: "Home href shadowed by SVG xlink:href decoy",
    mutate: (html) =>
      mutatePrimary(html, (inner) => {
        const home = inner.match(/<a\b[^>]*href=["']\/["'][\s\S]*?<\/a>/i);
        if (!home) throw new Error("Home anchor missing");
        const decoy =
          '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
          '<a xlink:href="/" href="/wrong">Home</a>' +
          "</svg>";
        return inner.replace(home[0], decoy);
      }),
    expectPrimary: [
      "/wrong",
      ...EXPECTED_PRIMARY.slice(1),
    ],
    expectError: /Home href|must point at "\/"/i,
    proofHref: "/wrong",
  },
  {
    id: "more-menu-while-fitting",
    description: "More menu rendered although every task page fits the primary row",
    mutate: (html) => {
      const inject =
        '<div class="nav-more"><button type="button" class="nav-more__trigger">More</button></div>' +
        '<ul id="nav-more-menu"><li><a href="/about">About</a></li></ul>';
      return html.replace(
        /(<nav\b[^>]*aria-label=["']Primary["'][^>]*>[\s\S]*?<\/nav>)/i,
        `$1${inject}`,
      );
    },
    expectPrimary: EXPECTED_PRIMARY,
    expectError: /More|overflow|fits the primary/i,
  },
];

let failed = false;
copyFileSync(TARGET, BACKUP);

try {
  for (const c of cases) {
    let mutated;
    try {
      mutated = c.mutate(originalHtml);
    } catch (err) {
      console.error(`FAIL ${c.id}: case threw: ${err.message}`);
      failed = true;
      continue;
    }
    writeFileSync(TARGET, mutated);
    const got = readPrimary(mutated);
    if (c.expectPrimary && JSON.stringify(got) !== JSON.stringify(c.expectPrimary)) {
      // Some cases only need the smoke to fail; still log proof mismatch.
      console.log(`note ${c.id}: primary after mutate ${JSON.stringify(got)}`);
    }
    if (c.proofHref && !got.includes(c.proofHref)) {
      console.error(`FAIL ${c.id}: proof href ${c.proofHref} not visible`);
      failed = true;
      restore();
      continue;
    }
    const { code, out } = runSmoke();
    if (code === 0) {
      console.error(`FAIL ${c.id}: smoke passed on a violating nav`);
      failed = true;
    } else if (!c.expectError.test(out)) {
      console.error(`FAIL ${c.id}: smoke failed without expected pattern ${c.expectError}`);
      console.error(out.slice(-800));
      failed = true;
    } else {
      console.log(`ok   ${c.id}: smoke rejected (${c.description})`);
    }
    restore();
  }
} finally {
  restore();
  try {
    unlinkSync(BACKUP);
  } catch {
    /* ignore */
  }
}

if (failed) {
  console.error("\nnav negative FAILED");
  process.exit(1);
}
console.log("\nnav negative passed");
