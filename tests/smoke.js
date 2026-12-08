/*
 * Smoke test - run with: node tests/smoke.js
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
let failures = 0;
function check(label, ok) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
check("manifest_version is 3", manifest.manifest_version === 3);
check("version is 0.3.2", manifest.version === "0.3.2");
check("name present", typeof manifest.name === "string" && manifest.name.length > 0);
check("gecko id present", !!(manifest.browser_specific_settings || {}).gecko?.id);
check("2 content script entries", Array.isArray(manifest.content_scripts) && manifest.content_scripts.length === 2);
check(
  "bridge is web accessible",
  JSON.stringify(manifest.web_accessible_resources || []).includes("src/netflix-bridge.js")
);

for (const cs of manifest.content_scripts) {
  for (const js of cs.js) check(`exists: ${js}`, fs.existsSync(path.join(root, js)));
}
check("bridge exists", fs.existsSync(path.join(root, "src/netflix-bridge.js")));
check("icon 48 exists", fs.existsSync(path.join(root, "icons/icon-48.png")));
check("icon 96 exists", fs.existsSync(path.join(root, "icons/icon-96.png")));

const shared = fs.readFileSync(path.join(root, "src/shared.js"), "utf8");
for (const needle of ['"j"', '"l"', '"k"', '"f"', '"m"', '"c"', "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "seekToFraction", "toggleFullscreen", "stepSpeed", "shouldIntercept", "adapter.seekBy", "adapter.togglePlay"]) {
  check(`shared.js handles ${needle}`, shared.includes(needle));
}

const netflix = fs.readFileSync(path.join(root, "src/netflix.js"), "utf8");
check("netflix adapter registers", netflix.includes('name: "netflix"'));
check("netflix injects bridge", netflix.includes("netflix-bridge.js"));
check("netflix uses postMessage bridge", netflix.includes("ytkeys-content"));

const bridge = fs.readFileSync(path.join(root, "src/netflix-bridge.js"), "utf8");
check("bridge uses Netflix player API", bridge.includes("getVideoPlayerBySessionId"));
check("bridge seeks via player.seek", bridge.includes("player.seek"));
check("bridge never assigns video.currentTime", !/\.currentTime\s*=/.test(bridge));
check("bridge never assigns video.volume", !/\.volume\s*=/.test(bridge));
check("bridge never assigns video.playbackRate", !/\.playbackRate\s*=/.test(bridge));
// The crash vector was direct currentTime assignment in the Netflix path.
// netflix.js (content script) must not contain it either.
check("netflix.js never assigns currentTime", !/\.currentTime\s*=/.test(netflix));

check("shared.js has help overlay", shared.includes("toggleHelp") && shared.includes('"?"'));
check("netflix passes F and M through natively", netflix.includes('"f"') && netflix.includes('"m"'));
check("netflix has no fullscreen override", !netflix.includes("toggleFullscreen:"));
check("bridge has captions API toggle", bridge.includes("toggleCaptionsViaApi") && bridge.includes("setTimedTextTrack"));
check("netflix captions falls back to UI menu", netflix.includes("uiCaptionsFallback"));


check("shared.js has the live self-test", shared.includes("runSelfTest") && shared.includes("Run self-test on this page"));
check("self-test is bound to the t key", shared.includes('"t"') && shared.includes("selfTestIsOpen"));
check("unit test runner exists", fs.existsSync(path.join(root, "tests/unit/run.js")));
check("unit harness exists", fs.existsSync(path.join(root, "tests/unit/harness.js")));
check("integration runner exists", fs.existsSync(path.join(root, "tests/integration/run.js")));
check("integration fixtures exist", fs.existsSync(path.join(root, "tests/integration/fixtures/netflix.html")) && fs.existsSync(path.join(root, "tests/integration/fixtures/prime.html")));
check("test-extension builder exists", fs.existsSync(path.join(root, "tests/integration/build-test-extension.js")));
check("run_tests.sh exists", fs.existsSync(path.join(root, "run_tests.sh")));

const prime = fs.readFileSync(path.join(root, "src/prime.js"), "utf8");
check("prime adapter registers", prime.includes('name: "primevideo"'));

for (const f of ["README.md", "src/shared.js", "src/netflix.js", "src/netflix-bridge.js", "src/prime.js", "manifest.json"]) {
  const text = fs.readFileSync(path.join(root, f), "utf8");
  check(`no em dash in ${f}`, !text.includes("\u2014"));
}

if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log("\nAll smoke checks passed.");
