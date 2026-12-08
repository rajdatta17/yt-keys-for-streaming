"use strict";
/*
 * Layer 2 (Chrome) - real Chrome integration tests.
 *
 * Serves the same two fixture pages as the Firefox suite, builds the
 * Chrome test variant of the extension (same code, Chrome manifest
 * transform, matches rewritten to 127.0.0.1), loads it unpacked into
 * a real headless Chrome for Testing via chromedriver (WebDriver
 * protocol), sends real key events, and asserts the effects. The test
 * bodies are intentionally identical to tests/integration/run.js so
 * both browsers are held to the same behavior.
 *
 * Requirements: Chrome for Testing and chromedriver (matching builds
 * from googlechromelabs.github.io/chrome-for-testing).
 *   Env overrides: CHROME_BINARY, CHROMEDRIVER
 * Usage: node tests/integration-chrome/run-chrome.js
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn, execSync } = require("child_process");
const { main: buildTestExtension } = require("./build-test-extension-chrome");

const FIXTURES = path.join(__dirname, "..", "integration", "fixtures");
const HTTP_PORT = 8371;
const GD_PORT = 9517;
const BASE = "http://127.0.0.1:" + HTTP_PORT;

function firstExisting(candidates) {
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}
function which(cmd) {
  try { return execSync("which " + cmd, { encoding: "utf8" }).trim() || null; } catch (_) { return null; }
}

const HOME = process.env.HOME || "";
const CHROME = process.env.CHROME_BINARY || firstExisting([
  path.join(HOME, "workspace/tools/chrometesting/chrome-linux64/chrome"),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
]) || which("google-chrome") || which("chromium");
const CHROMEDRIVER = process.env.CHROMEDRIVER || firstExisting([
  path.join(HOME, "workspace/tools/chrometesting/chromedriver-linux64/chromedriver"),
  "/opt/homebrew/bin/chromedriver",
  "/usr/local/bin/chromedriver",
]) || which("chromedriver");

// ------------------------------------------------------------ fixture server
function startServer() {
  const server = http.createServer((req, res) => {
    const url = req.url.split("?")[0];
    let file = null;
    if (url === "/virtual-video.js") file = path.join(FIXTURES, "virtual-video.js");
    else if (url.startsWith("/netflix/")) file = path.join(FIXTURES, "netflix.html");
    else if (url.startsWith("/gp/")) file = path.join(FIXTURES, "prime.html");
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "Content-Type": url.endsWith(".js") ? "text/javascript" : "text/html" });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(HTTP_PORT, "127.0.0.1", () => resolve(server)));
}

// ------------------------------------------------------------ webdriver client
let sessionId = null;
async function wd(method, pathName, body) {
  const res = await fetch("http://127.0.0.1:" + GD_PORT + pathName, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error("WebDriver " + method + " " + pathName + " -> " + res.status + ": " + JSON.stringify(data).slice(0, 400));
  }
  return data.value;
}
function execute(script) {
  return wd("POST", "/session/" + sessionId + "/execute/sync", { script: script, args: [] });
}
// WebDriver key actions take a single character or a code point from
// the WebDriver key table - friendly names like "ArrowUp" are rejected.
const KEY_CODES = {
  ArrowLeft: "\uE012",
  ArrowUp: "\uE013",
  ArrowRight: "\uE014",
  ArrowDown: "\uE015",
  Escape: "\uE00C",
};
async function pressKey(value) {
  const v = KEY_CODES[value] || value;
  await wd("POST", "/session/" + sessionId + "/actions", {
    actions: [
      { type: "key", id: "keyboard", actions: [
        { type: "keyDown", value: v },
        { type: "keyUp", value: v },
      ] },
    ],
  });
  await wd("DELETE", "/session/" + sessionId + "/actions");
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function waitFor(script, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { if (await execute(script)) return true; } catch (_) {}
    await sleep(250);
  }
  throw new Error("Timed out waiting for: " + label);
}
const videoState = () =>
  execute("var v = document.querySelector('video'); return v ? { t: v.currentTime, paused: v.paused, vol: v.volume, muted: v.muted, rate: v.playbackRate } : null;");
const helpOpen = () =>
  execute("return document.body && document.body.innerText.indexOf('keyboard shortcuts') !== -1;");

// ------------------------------------------------------------ test bookkeeping
let passed = 0, failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log("  ok - " + name);
  } catch (err) {
    failed += 1;
    console.log("  FAIL - " + name);
    console.log("        " + (err && err.message ? err.message : String(err)));
  }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }
function approx(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 0.01 : eps); }

// ------------------------------------------------------------ main
(async () => {
  if (!CHROME) { console.error("Chrome not found. Set CHROME_BINARY."); process.exit(2); }
  if (!CHROMEDRIVER) { console.error("chromedriver not found. Set CHROMEDRIVER."); process.exit(2); }
  console.log("Chrome:       " + CHROME);
  console.log("chromedriver: " + CHROMEDRIVER);

  const extDir = buildTestExtension();
  const server = await startServer();
  const gd = spawn(CHROMEDRIVER, ["--port=" + GD_PORT], { stdio: "ignore" });
  let exitCode = 1;
  try {
    // Wait for chromedriver to accept connections.
    const start = Date.now();
    for (;;) {
      try { const r = await fetch("http://127.0.0.1:" + GD_PORT + "/status"); if (r.ok) break; } catch (_) {}
      if (Date.now() - start > 15000) throw new Error("chromedriver did not start");
      await sleep(250);
    }

    sessionId = (await wd("POST", "/session", {
      capabilities: { alwaysMatch: { browserName: "chrome", "goog:chromeOptions": {
        binary: CHROME,
        args: [
          "--headless=new",
          "--disable-gpu",
          "--no-sandbox",
          "--autoplay-policy=no-user-gesture-required",
          "--disable-extensions-except=" + extDir,
          "--load-extension=" + extDir,
        ],
      } } },
    })).sessionId;

    // ------------------------------------------------ Prime-like fixture
    console.log("\n# Prime-like fixture (real generated video, direct control)");
    await wd("POST", "/session/" + sessionId + "/url", { url: BASE + "/gp/video/detail/0TEST" });
    await waitFor("return !!window.__fixtureReady;", 20000, "prime fixture ready (video generated)");
    // Content scripts live in an isolated world, so window.YTKeys is not
    // visible from the page. Injection is proven by the key tests below.
    await sleep(1000);
    // A real click grants user activation for play() and keyboard focus.
    const el = await wd("POST", "/session/" + sessionId + "/element", { using: "css selector", value: "video" });
    const elId = el["element-6066-11e4-a52e-4f735466cecf"];
    await wd("POST", "/session/" + sessionId + "/element/" + elId + "/click", {});
    const dur = await execute("return document.querySelector('video').duration;");
    console.log("  (fixture duration: " + dur + "s)");
    await execute("var v = document.querySelector('video'); v.pause(); v.volume = 0.5; v.currentTime = v.duration * 0.2; return true;");

    await test("k plays, k pauses", async () => {
      await pressKey("k");
      let s = await videoState();
      expect(s.paused === false, "playing after k, got " + JSON.stringify(s));
      await pressKey("k");
      s = await videoState();
      expect(s.paused === true, "paused after second k");
    });

    await test("l seeks forward (clamps at the end), j seeks back", async () => {
      await execute("var v = document.querySelector('video'); v.currentTime = v.duration * 0.2; return true;");
      await pressKey("l");
      let s = await videoState();
      expect(s.t > dur * 0.9, "t near the end after l (+10s on a short clip), got " + s.t + " of " + dur);
      await pressKey("j");
      s = await videoState();
      expect(s.t < dur * 0.5, "t back near the start after j, got " + s.t);
    });

    await test("digit 5 seeks to 50 percent", async () => {
      await pressKey("5");
      const s = await videoState();
      expect(approx(s.t, dur * 0.5, 0.5), "t=" + (dur * 0.5).toFixed(2) + ", got " + s.t);
      await pressKey("0");
    });

    await test("ArrowUp raises volume by 0.05", async () => {
      await pressKey("ArrowUp");
      const s = await videoState();
      expect(approx(s.vol, 0.55), "vol=0.55, got " + s.vol);
    });

    await test("m toggles mute", async () => {
      await pressKey("m");
      let s = await videoState();
      expect(s.muted === true, "muted after m");
      await pressKey("m");
      s = await videoState();
      expect(s.muted === false, "unmuted after second m");
    });

    await test("> raises playback speed", async () => {
      await pressKey(">");
      const s = await videoState();
      expect(approx(s.rate, 1.25), "rate=1.25, got " + s.rate);
      await execute("document.querySelector('video').playbackRate = 1; return true;");
    });

    await test("? opens the help overlay, Esc closes it", async () => {
      await pressKey("?");
      expect(await helpOpen(), "help overlay visible");
      await pressKey("Escape");
      await sleep(200);
      expect(!(await helpOpen()), "help overlay closed after Esc");
    });

    await test("t runs the live self-test and restores state", async () => {
      await execute("var v = document.querySelector('video'); v.currentTime = v.duration * 0.2; v.pause(); return true;");
      await pressKey("t");
      await waitFor("return document.body.innerText.indexOf('YT Keys self-test') !== -1;", 5000, "self-test panel");
      await waitFor("return document.body.innerText.indexOf('Done:') !== -1;", 20000, "self-test completion");
      const text = await execute("return document.body.innerText;");
      expect(/0 failed/.test(text), "self-test reports 0 failed, got: " + (text.match(/Done:[^\n]*/) || ["(no summary)"])[0]);
      const s = await videoState();
      expect(s.paused === true, "paused restored");
      expect(approx(s.t, dur * 0.2, 0.8), "position restored near start point, got " + s.t);
      await pressKey("Escape");
    });

    // ------------------------------------------------ Netflix-like fixture
    console.log("\n# Netflix-like fixture (bridge + mocked player API)");
    await wd("POST", "/session/" + sessionId + "/url", { url: BASE + "/netflix/watch/80000001" });
    await waitFor("return !!window.__fixtureReady;", 10000, "netflix fixture ready");
    await sleep(1500);
    // The bridge pings every 2s; give it time to find the mocked player.
    await sleep(2500);
    await execute("document.querySelector('video').focus(); document.body.focus();");

    const nfCalls = () => execute("return window.__nf ? window.__nf.calls : null;");

    await test("k drives the mocked Netflix player (not the video element)", async () => {
      await pressKey("k");
      await sleep(400);
      let s = await videoState();
      expect(s.paused === false, "player playing after k, got " + JSON.stringify(s));
      const calls = await nfCalls();
      expect(calls.some((c) => c[0] === "play"), "player.play() was called: " + JSON.stringify(calls));
      await pressKey("k");
      await sleep(400);
      s = await videoState();
      expect(s.paused === true, "player paused after second k");
    });

    await test("l seeks through player.seek in milliseconds", async () => {
      await pressKey("l");
      await sleep(400);
      const calls = await nfCalls();
      const seeks = calls.filter((c) => c[0] === "seek");
      expect(seeks.length >= 1, "player.seek called");
      expect(seeks[seeks.length - 1][1] === 110000, "seek to 110000ms, got " + JSON.stringify(seeks[seeks.length - 1]));
      const s = await videoState();
      expect(approx(s.t, 110, 0.6), "playhead at 110, got " + s.t);
    });

    await test("arrows use the bridge once ready (5 second step)", async () => {
      await pressKey("ArrowRight");
      await sleep(400);
      const s = await videoState();
      expect(approx(s.t, 115, 0.6), "playhead at 115, got " + s.t);
    });

    await test("f and m send no bridge commands (native passthrough)", async () => {
      const before = (await nfCalls()).length;
      await pressKey("f");
      await pressKey("m");
      await sleep(400);
      const after = await nfCalls();
      expect(after.length === before, "no new player calls, got " + JSON.stringify(after.slice(before)));
    });

    await test("c toggles captions through the timed-text API", async () => {
      await pressKey("c");
      await sleep(600);
      let track = await execute("return window.__nf.track.id;");
      expect(track === "en", "captions on (en), got " + track);
      await pressKey("c");
      await sleep(600);
      track = await execute("return window.__nf.track.id;");
      expect(track === "none", "captions off, got " + track);
    });

    await test("? opens the help overlay on the Netflix fixture", async () => {
      await pressKey("?");
      expect(await helpOpen(), "help overlay visible");
      await pressKey("Escape");
    });

    exitCode = failed ? 1 : 0;
  } catch (err) {
    console.error("\nIntegration run error: " + (err && err.message ? err.message : err));
    exitCode = 1;
  } finally {
    if (sessionId) { try { await wd("DELETE", "/session/" + sessionId); } catch (_) {} }
    gd.kill();
    server.close();
  }
  console.log("\nChrome integration tests: " + passed + " passed, " + failed + " failed");
  process.exit(exitCode);
})();
