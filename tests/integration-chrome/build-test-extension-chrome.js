"use strict";
/*
 * Builds the Chrome test variant of the extension: identical code to
 * the shipped Chrome package, but the content-script matches point at
 * the local fixture server (127.0.0.1) instead of netflix.com and
 * primevideo.com, and the manifest carries the same Chrome transform
 * package-chrome.sh applies (no browser_specific_settings, Chrome
 * description, 128px icon). Never shipped - it exists so a real
 * Chrome can load the real extension against deterministic pages.
 *
 * Usage: node tests/integration-chrome/build-test-extension-chrome.js
 * Output: tests/integration-chrome/build/ (unpacked, for --load-extension)
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const BUILD = path.join(__dirname, "build");
const ORIGIN = "http://127.0.0.1";

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  // Chrome transform, mirroring package-chrome.sh.
  delete manifest.browser_specific_settings;
  manifest.description =
    "YouTube-style keyboard shortcuts (j, k, l, f, m, c, 0-9 and more) " +
    "for Netflix and Prime Video in Chrome.";
  manifest.icons = manifest.icons || {};
  manifest.icons["128"] = "icons/icon-128.png";
  manifest.action = manifest.action || {};
  manifest.action.default_icon = manifest.action.default_icon || {};
  manifest.action.default_icon["128"] = "icons/icon-128.png";
  // Test-only rewrites.
  manifest.name = (manifest.name || "YT Keys") + " (Test)";
  manifest.content_scripts = [
    {
      matches: [ORIGIN + "/netflix/*"],
      js: ["src/shared.js", "src/netflix.js"],
      run_at: "document_idle",
    },
    {
      matches: [ORIGIN + "/gp/*"],
      js: ["src/shared.js", "src/prime.js"],
      run_at: "document_idle",
    },
  ];
  if (Array.isArray(manifest.web_accessible_resources)) {
    for (const entry of manifest.web_accessible_resources) {
      entry.matches = [ORIGIN + "/*"];
    }
  }

  fs.rmSync(BUILD, { recursive: true, force: true });
  fs.mkdirSync(BUILD, { recursive: true });
  fs.cpSync(path.join(ROOT, "src"), path.join(BUILD, "src"), { recursive: true });
  if (fs.existsSync(path.join(ROOT, "icons"))) {
    fs.cpSync(path.join(ROOT, "icons"), path.join(BUILD, "icons"), { recursive: true });
  }
  fs.writeFileSync(path.join(BUILD, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log("Chrome test extension built: " + BUILD);
  return BUILD;
}

if (require.main === module) main();
module.exports = { main: main, ORIGIN: ORIGIN };
