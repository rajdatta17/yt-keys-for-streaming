"use strict";
/*
 * Builds the Layer 2 test variant of the extension: identical code to
 * the shipped extension, but the content-script matches point at the
 * local fixture server (127.0.0.1:8371) instead of netflix.com and
 * primevideo.com. This build is never shipped - it exists so a real
 * Firefox can load the real extension against deterministic pages.
 *
 * Usage: node tests/integration/build-test-extension.js
 * Output: tests/integration/build/ and tests/integration/yt-keys-test.zip
 */
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");
const BUILD = path.join(__dirname, "build");
// Match patterns cannot contain a port: "http://127.0.0.1/gp/*" is
// valid and matches any port; "http://127.0.0.1:8371/gp/*" is invalid
// and Firefox silently skips the content script.
const ORIGIN = "http://127.0.0.1";

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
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

  const zipPath = path.join(__dirname, "yt-keys-test.zip");
  fs.rmSync(zipPath, { force: true });
  execSync("zip -qr " + JSON.stringify(zipPath) + " .", { cwd: BUILD });
  console.log("Test extension built: " + zipPath);
  return zipPath;
}

if (require.main === module) main();
module.exports = { main: main, ORIGIN: ORIGIN };
