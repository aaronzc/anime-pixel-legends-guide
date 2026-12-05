#!/usr/bin/env node
/**
 * Fail fast when the CSS toolchain's native binary cannot load.
 *
 * The symptom this prevents: `next build` dies deep inside css-loader with
 * "Cannot find module '../lightningcss.darwin-arm64.node'" — a message that
 * names a file inside node_modules and says nothing about the real cause,
 * which is a node_modules tree built for another platform (a container-side
 * `npm install` against the mounted host repo writes linux-arm64 binaries).
 *
 * The check is deliberately platform-agnostic: it just requires the package
 * and lets its own loader resolve the binary, so it passes on darwin, linux
 * and CI alike, and fails only when the tree is genuinely mixed.
 */
const path = require("node:path");

function fail(pkg, err) {
  console.error(`\n[native-check] ${pkg} cannot load its native binary.`);
  console.error(`  platform: ${process.platform}-${process.arch}`);
  console.error(`  error:    ${String(err && err.message).slice(0, 200)}`);
  console.error(
    "\n[native-check] node_modules was most likely installed for a different platform.\n" +
      "  Fix on the host:  rm -rf node_modules && npm ci\n" +
      "  Never run npm install inside the container against this repo.\n",
  );
  process.exit(1);
}

for (const pkg of ["lightningcss"]) {
  try {
    require(pkg);
  } catch (err) {
    fail(pkg, err);
  }
}

// Report the resolved package so a mixed tree is visible in the build log.
try {
  const resolved = require.resolve("lightningcss");
  console.log(`[native-check] ok ${path.relative(process.cwd(), resolved)}`);
} catch {
  /* require above already proved it loads */
}
