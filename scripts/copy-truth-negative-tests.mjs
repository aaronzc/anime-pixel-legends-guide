// Real-export negative suite for the public-copy truth gate.
//
// Every case mutates a COPY of the real export, proves the case landed,
// runs the COMPLETE static-smoke process, and requires a non-zero exit with
// that case's named error. The original export must stay byte-identical.
import {
  readFileSync,
  writeFileSync,
  existsSync,
  cpSync,
  rmSync,
  mkdirSync,
  mkdtempSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { domText } from "./copy-truth.mjs";
import { workingCodesFromPayload } from "./code-publication-audit.mjs";

const ROOT = process.cwd();
const OUT = join(ROOT, "out");

function codesPayload(dir) {
  return JSON.parse(readFileSync(join(dir, "src/data/codes.json"), "utf8"));
}

function mainText(html) {
  const m = html.match(/<main[\s\S]*?<\/main>/i);
  return domText(m ? m[0] : html);
}

if (!existsSync(join(OUT, "index.html"))) {
  console.error("out/index.html missing — run the build first");
  process.exit(1);
}

function hashFile(p) {
  return createHash("sha256").update(readFileSync(p)).digest("hex");
}

/**
 * `dir` is the copied REPO root, so a route file lives under <dir>/out/.
 */
function routeFile(dir, route) {
  const out = join(dir, "out");
  return route === "/" ? join(out, "index.html") : join(out, `${route.slice(1)}.html`);
}

/**
 * Run the complete smoke against a repository COPY, so the real repo and its
 * `out/` are never touched. The smoke resolves `out/`, `src/data/**` and
 * `scripts/**` from process.cwd(), so the copy needs the whole tree.
 */
function runSmoke(cwd) {
  const r = spawnSync(process.execPath, [join(cwd, "scripts", "static-smoke.mjs")], {
    encoding: "utf8",
    // The origin resolves from the copy's own src/lib/site.ts — no literal here.
    env: { ...process.env },
    cwd,
    timeout: 180000,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (!Number.isInteger(r.status) || r.error) {
    throw new Error(
      `smoke status unreadable: ${r.error?.message || r.signal || "null status"}`,
    );
  }
  return {
    code: r.status,
    out: `${r.stdout || ""}\n${r.stderr || ""}`,
    failures: `${r.stdout || ""}\n${r.stderr || ""}`
      .split("\n")
      .filter((line) => line.startsWith("FAIL")),
  };
}

/** Each case: mutate(work) -> void; proof(work) -> boolean; expectError regex. */
const cases = [
  {
    id: "meta-description-affiliation",
    description: "affiliation disclaimer in the meta description",
    mutate(dir) {
      const p = routeFile(dir, "/about");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace(
          '<meta name="description" content="',
          '<meta name="description" content="Not affiliated with Roblox. ',
        ),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/about"), "utf8");
      return html.includes('content="Not affiliated with Roblox. ');
    },
    expectError: /non-affiliation disclaimer/i,
  },
  {
    id: "daily-cadence-claim",
    description: "'we re-check the codes daily' still fails the copy-truth gate",
    mutate(dir) {
      const p = routeFile(dir, "/game-passes");
      const html = readFileSync(p, "utf8");
      const mutated = html.replace(
        "</main>",
        '<p data-copy-probe="daily-claim">We re-check the codes daily.</p></main>',
      );
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/game-passes"), "utf8");
      return html.includes('data-copy-probe="daily-claim"') && html.includes("We re-check the codes daily.");
    },
    expectError: /daily/i,
  },
  {
    id: "meta-description-process-denial",
    description: "research-process denial in the meta description",
    mutate(dir) {
      const p = routeFile(dir, "/heroes");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace(
          '<meta name="description" content="',
          '<meta name="description" content="We do not publish numbers we cannot check. ',
        ),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/heroes"), "utf8");
      return html.includes("We do not publish numbers we cannot check.");
    },
    expectError: /research-process denial/i,
  },
  {
    id: "og-description-synonym",
    description: "process-denial synonym in the og description",
    mutate(dir) {
      const p = routeFile(dir, "/contact");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace(
          '<meta property="og:description" content="',
          '<meta property="og:description" content="Rather than guessing, we never guess. ',
        ),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/contact"), "utf8");
      return html.includes("Rather than guessing, we never guess.");
    },
    expectError: /research-process denial/i,
  },
  {
    id: "jsonld-description-process-denial",
    description: "process denial inside the JSON-LD description field",
    mutate(dir) {
      const p = routeFile(dir, "/about");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace(
          '"description":"',
          '"description":"We will not invent numbers. ',
        ),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/about"), "utf8");
      return html.includes('"description":"We will not invent numbers. ');
    },
    expectError: /research-process denial/i,
  },
  {
    id: "split-element-invent",
    description: "banned phrase split across inline elements",
    mutate(dir) {
      const p = routeFile(dir, "/about");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace(
          "</main>",
          "<p>we will not <span>invent</span> it.</p></main>",
        ),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/about"), "utf8");
      return html.includes("we will not <span>invent</span> it.") && mainText(html).includes("we will not invent it.");
    },
    expectError: /research-process denial|banned string "we will not invent"/i,
  },
  {
    id: "entity-spaced-ban",
    description: "banned phrase separated by a numeric entity",
    mutate(dir) {
      const p = routeFile(dir, "/codes");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace(
          "</main>",
          "<p>Discord&#32;fan wiki.</p></main>",
        ),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/codes"), "utf8");
      return html.includes("Discord&#32;fan wiki.") && mainText(html).includes("Discord fan wiki.");
    },
    expectError: /banned string "fan wiki"/i,
  },
  {
    id: "false-cheapest-pass",
    description: "a pass falsely called the cheapest with an invented price",
    mutate(dir) {
      const p = routeFile(dir, "/game-passes");
      const html = readFileSync(p, "utf8");
      const pass = { name: "VIP", price: 49 }; // VIP costs 199; cheapest for-sale passes are 99 R$
      const mutated = html.replace(
        "</main>",
        `<p>${pass.name} is the cheapest pass at ${pass.price} R$.</p></main>`,
      );
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/game-passes"), "utf8");
      return html.includes("is the cheapest pass at");
    },
    expectError: /cheapest/i,
  },
  {
    id: "false-pass-total",
    description: "catalogue pass total claimed as nine instead of eight",
    mutate(dir) {
      const p = routeFile(dir, "/game-passes");
      const html = readFileSync(p, "utf8");
      const mutated = html.replace(
        "</main>",
        "<p>All nine game passes from the official catalogue are listed here.</p></main>",
      );
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/game-passes"), "utf8");
      return html.includes("All nine game passes from the official catalogue");
    },
    expectError: /game pass count/i,
  },
  {
    id: "false-code-count",
    description: "a false working-code count injected into the empty codes page",
    mutate(dir) {
      const p = routeFile(dir, "/codes");
      const html = readFileSync(p, "utf8");
      const payload = codesPayload(dir);
      const active = workingCodesFromPayload(payload).length;
      const wrong = active === 4 ? 5 : 4;
      const lie = `${wrong} codes are community-reported as working`;
      const mutated = html.replace(
        "</main>",
        `<p data-copy-probe="code-count">${lie}</p></main>`,
      );
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/codes"), "utf8");
      const payload = codesPayload(dir);
      const active = workingCodesFromPayload(payload).length;
      const wrong = active === 4 ? 5 : 4;
      const text = mainText(html);
      return text.includes(`${wrong} codes are community-reported as working`);
    },
    expectError: /code count/i,
  },
  {
    id: "false-active-equals-expired-count",
    description: "false expired-code count injected when the public list is empty",
    mutate(dir) {
      const p = routeFile(dir, "/codes");
      const html = readFileSync(p, "utf8");
      const lie = "8 known codes have already stopped working";
      const mutated = html.replace(
        "</main>",
        `<p data-copy-probe="expired-count">${lie}</p></main>`,
      );
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const text = mainText(readFileSync(routeFile(dir, "/codes"), "utf8"));
      return text.includes("8 known codes have already stopped working");
    },
    expectError: /code count/i,
  },
  {
    id: "wrong-reward-bound-to-code-row",
    description: "invented active code row inserted into the empty codes table",
    mutate(dir) {
      const p = routeFile(dir, "/codes");
      const html = readFileSync(p, "utf8");
      const fakeRow =
        "<tr><th scope=\"row\">FAKECODE</th><td>999 Cash</td><td>Active</td></tr>";
      const mutated = html.replace("</tbody>", `${fakeRow}</tbody>`);
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/codes"), "utf8");
      return /FAKECODE/.test(html) && /999 Cash/.test(html);
    },
    expectError: /active table has|Cash amount|code/i,
  },
  {
    id: "false-cash-total",
    description: "invented reported Cash total injected",
    mutate(dir) {
      const p = routeFile(dir, "/codes");
      const html = readFileSync(p, "utf8");
      const mutated = html.replace(
        "</main>",
        '<p data-copy-probe="cash-total">The reported Cash total is 10,000 Cash.</p></main>',
      );
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      const text = mainText(readFileSync(routeFile(dir, "/codes"), "utf8"));
      return text.includes("The reported Cash total is 10,000 Cash.");
    },
    expectError: /Cash total|Cash amount/i,
  },
  {
    id: "llms-code-count-lie",
    description: "llms.txt claims a different code count",
    mutate(dir) {
      const p = join(dir, "out", "llms.txt");
      const body = readFileSync(p, "utf8");
      const payload = codesPayload(dir);
      const active = workingCodesFromPayload(payload).length;
      const wrong = active === 9 ? 10 : 9;
      const lie = `${wrong} reported working codes`;
      if (body.includes(lie)) throw new Error("fixture already contains the lie");
      writeFileSync(p, `${body}\n${lie}\n`);
    },
    proof(dir) {
      const body = readFileSync(join(dir, "out", "llms.txt"), "utf8");
      const payload = codesPayload(dir);
      const active = workingCodesFromPayload(payload).length;
      const wrong = active === 9 ? 10 : 9;
      return body.includes(`${wrong} reported working codes`);
    },
    expectError: /code count/i,
  },
  {
    id: "external-host-link-injected",
    description: "a link to a non-roblox/youtube host injected into /codes",
    mutate(dir) {
      const p = routeFile(dir, "/codes");
      const html = readFileSync(p, "utf8");
      const mutated = html.replace(
        "</main>",
        '<p><a href="https://example.invalid/codes" target="_blank" rel="noopener noreferrer">More codes</a></p></main>',
      );
      if (mutated === html) throw new Error("case was a no-op");
      writeFileSync(p, mutated);
    },
    proof(dir) {
      return readFileSync(routeFile(dir, "/codes"), "utf8").includes("https://example.invalid/codes");
    },
    expectError: /external host example\.invalid/i,
  },
  {
    id: "llms-code-fence-hidden-ban",
    description: "banned phrase hidden in an llms.txt code fence",
    mutate(dir) {
      const p = join(dir, "out", "llms.txt");
      const body = readFileSync(p, "utf8");
      writeFileSync(
        p,
        body + "\n```\n<script>fan wiki</script>\n```\n",
      );
    },
    proof(dir) {
      const body = readFileSync(join(dir, "out", "llms.txt"), "utf8");
      return body.includes("fan wiki");
    },
    expectError: /banned string "fan wiki"/i,
  },
  {
    id: "llms-missing-official-sources",
    description: "llms.txt lost its Official sources section",
    mutate(dir) {
      const p = join(dir, "out", "llms.txt");
      const body = readFileSync(p, "utf8");
      writeFileSync(p, body.replace(/## Official sources[\s\S]*$/, ""));
    },
    proof(dir) {
      const body = readFileSync(join(dir, "out", "llms.txt"), "utf8");
      return !/## Official sources/i.test(body);
    },
    expectError: /Official sources/i,
  },
  {
    id: "ad-unit-on-codes-page",
    description: "an ad unit injected on /codes",
    mutate(dir) {
      const p = routeFile(dir, "/codes");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace(
          "</main>",
          '<ins class="adsbygoogle" data-ad-slot="12345"></ins></main>',
        ),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/codes"), "utf8");
      return html.includes('data-ad-slot="12345"');
    },
    expectError: /ad unit/i,
  },
  {
    id: "ad-push-on-privacy-page",
    description: "an adsbygoogle push call injected on /privacy",
    mutate(dir) {
      const p = routeFile(dir, "/privacy");
      const html = readFileSync(p, "utf8");
      writeFileSync(
        p,
        html.replace("</body>", "<script>adsbygoogle.push({})</script></body>"),
      );
    },
    proof(dir) {
      const html = readFileSync(routeFile(dir, "/privacy"), "utf8");
      return html.includes("adsbygoogle.push({})");
    },
    expectError: /ad unit/i,
  },
];

for (const c of cases) {
  if (typeof c.proof !== "function" || typeof c.mutate !== "function") {
    console.error(`FAIL case ${c.id}: missing mandatory mutate/proof function`);
    process.exit(1);
  }
}

const tmp = mkdtempSync(join(tmpdir(), "copy-truth-neg-"));
let failed = false;
let ran = 0;
let passed = 0;
const pristine = new Map();
for (const file of [
  "index.html",
  "about.html",
  "codes.html",
  "contact.html",
  "updates.html",
  "privacy.html",
  "llms.txt",
]) {
  const p = join(OUT, file);
  if (existsSync(p)) pristine.set(file, hashFile(p));
}

try {
  const work = join(tmp, "repo");
  const copyRepo = () => {
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    for (const dir of ["scripts", "src", "public", "out", "docs"]) {
      cpSync(join(ROOT, dir), join(work, dir), { recursive: true });
    }
    for (const file of ["package.json", "package-lock.json", "next.config.ts"]) {
      if (existsSync(join(ROOT, file))) {
        cpSync(join(ROOT, file), join(work, file));
      }
    }
    // The smoke imports parse5/css-tree; the copy needs those pure-JS deps.
    mkdirSync(join(work, "node_modules"), { recursive: true });
    for (const dep of [
      "parse5",
      "entities",
      "css-tree",
      "mdn-data",
      "source-map-js",
    ]) {
      const from = join(ROOT, "node_modules", dep);
      if (existsSync(from)) {
        cpSync(from, join(work, "node_modules", dep), { recursive: true });
      }
    }
  };

  // Materialize and prove EVERY case before any baseline/expensive smoke.
  for (const testCase of cases) {
    copyRepo();
    testCase.mutate(work);
    if (testCase.proof(work) !== true) {
      throw new Error(`FAIL preflight ${testCase.id}: case proof returned false`);
    }
  }
  copyRepo();
  const baseline = runSmoke(work);
  if (baseline.code !== 0) {
    console.error(
      `FAIL control: the pristine export did not pass the complete smoke\n${baseline.out}`,
    );
    failed = true;
  }

  for (const testCase of cases) {
    copyRepo();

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
      throw new Error(`FAIL ${testCase.id}: case proof returned false`);
    }

    const smoke = runSmoke(work);
    ran += 1;
    const messageOk = testCase.expectError.test(smoke.out);
    if (smoke.code === 0) {
      console.error(
        `FAIL ${testCase.id}: the complete smoke exited 0 in the violating state`,
      );
      failed = true;
    } else if (!messageOk) {
      console.error(
        `FAIL ${testCase.id}: unexpected reason: ${smoke.failures[0] || "(no FAIL line)"}\n${smoke.out.slice(-2000)}`,
      );
      failed = true;
    } else {
      console.log(
        `ok   ${testCase.id}: ${testCase.description} -> smoke exit ${smoke.code}`,
      );
      passed += 1;
    }
  }

  for (const [file, hash] of pristine) {
    if (!existsSync(join(OUT, file)) || hashFile(join(OUT, file)) !== hash) {
      console.error(`FAIL restoration: export bytes changed for ${file}`);
      failed = true;
    }
  }
  if (!failed) console.log("ok   restoration: original export byte-identical");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\ndeclared ${cases.length}; ran ${ran}; passed ${passed}`);
if (failed || ran !== cases.length || passed !== cases.length) {
  console.error("copy-truth negative tests FAILED");
  process.exit(1);
}
console.log("copy-truth negative tests passed");
