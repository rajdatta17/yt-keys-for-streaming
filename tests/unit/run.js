"use strict";
/*
 * Layer 1 runner - behavioral unit tests, plain Node, no dependencies.
 * Usage: node tests/unit/run.js
 */
const suites = [
  ["shared core + Prime adapter", require("./test-shared-prime")],
  ["Netflix bridge (mocked player)", require("./test-netflix-bridge")],
  ["Netflix adapter (simulated bridge)", require("./test-netflix-adapter")],
];

let passed = 0;
let failed = 0;
const failures = [];

const t = {
  async test(name, fn) {
    try {
      await fn();
      passed += 1;
      console.log("  ok - " + name);
    } catch (err) {
      failed += 1;
      failures.push(name + ": " + (err && err.message ? err.message : String(err)));
      console.log("  FAIL - " + name);
      console.log("        " + (err && err.message ? err.message : String(err)));
    }
  },
};

(async () => {
  for (const [name, suite] of suites) {
    console.log("\n# " + name);
    await suite(t);
  }
  console.log("\nUnit tests: " + passed + " passed, " + failed + " failed");
  if (failures.length) {
    console.log("Failures:");
    for (const f of failures) console.log("  - " + f);
  }
  process.exit(failed ? 1 : 0);
})();
