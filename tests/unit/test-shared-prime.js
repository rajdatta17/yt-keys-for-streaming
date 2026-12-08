"use strict";
/*
 * Layer 1 - behavioral tests for the shared core via the Prime Video
 * adapter, which manipulates the <video> element directly, so every
 * control's effect is directly observable on the fake video.
 */
const assert = require("assert");
const { makeEnv, approx } = require("./harness");

module.exports = async function (t) {
  function freshEnv(videoProps) {
    const env = makeEnv({
      url: "https://www.primevideo.com/detail/0TEST",
      videoProps: videoProps || {},
    });
    env.load("src/shared.js");
    env.load("src/prime.js");
    return env;
  }

  await t.test("k toggles play and pause", () => {
    const env = freshEnv();
    assert.strictEqual(env.video.paused, true);
    env.key("k");
    assert.strictEqual(env.video.paused, false);
    env.key("k");
    assert.strictEqual(env.video.paused, true);
  });

  await t.test("space toggles play and pause", () => {
    const env = freshEnv();
    env.key(" ", { code: "Space" });
    assert.strictEqual(env.video.paused, false);
  });

  await t.test("j and l seek by 10 seconds", () => {
    const env = freshEnv({ currentTime: 100 });
    env.key("j");
    assert.strictEqual(env.video.currentTime, 90);
    env.key("l");
    env.key("l");
    assert.strictEqual(env.video.currentTime, 110);
  });

  await t.test("arrow keys seek by 5 seconds", () => {
    const env = freshEnv({ currentTime: 100 });
    env.key("ArrowRight");
    assert.strictEqual(env.video.currentTime, 105);
    env.key("ArrowLeft");
    env.key("ArrowLeft");
    assert.strictEqual(env.video.currentTime, 95);
  });

  await t.test("seek clamps at the start of the video", () => {
    const env = freshEnv({ currentTime: 4 });
    env.key("j");
    assert.strictEqual(env.video.currentTime, 0);
  });

  await t.test("arrow keys change volume in 0.05 steps and clamp", () => {
    const env = freshEnv({ volume: 0.5 });
    env.key("ArrowUp");
    assert.ok(approx(env.video.volume, 0.55), "volume 0.55, got " + env.video.volume);
    env.key("ArrowDown");
    env.key("ArrowDown");
    assert.ok(approx(env.video.volume, 0.45), "volume 0.45, got " + env.video.volume);
    env.video.volume = 0.95;
    env.key("ArrowUp");
    assert.ok(env.video.volume <= 1, "volume clamped at 1, got " + env.video.volume);
  });

  await t.test("m toggles mute", () => {
    const env = freshEnv();
    env.key("m");
    assert.strictEqual(env.video.muted, true);
    env.key("m");
    assert.strictEqual(env.video.muted, false);
  });

  await t.test("shift+, and shift+. change playback speed", () => {
    const env = freshEnv();
    env.key(">", { code: "Period", shiftKey: true });
    assert.ok(approx(env.video.playbackRate, 1.25), "rate 1.25, got " + env.video.playbackRate);
    env.key("<", { code: "Comma", shiftKey: true });
    env.key("<", { code: "Comma", shiftKey: true });
    assert.ok(approx(env.video.playbackRate, 0.75), "rate 0.75, got " + env.video.playbackRate);
  });

  await t.test("digit keys seek to a fraction of the duration", () => {
    const env = freshEnv(); // duration 600
    env.key("5");
    assert.strictEqual(env.video.currentTime, 300);
    env.key("0");
    assert.strictEqual(env.video.currentTime, 0);
    env.key("9");
    assert.strictEqual(env.video.currentTime, 540);
  });

  await t.test("Home and End seek to the bounds", () => {
    const env = freshEnv({ currentTime: 100 });
    env.key("End");
    assert.ok(env.video.currentTime > 590, "near the end, got " + env.video.currentTime);
    env.key("Home");
    assert.strictEqual(env.video.currentTime, 0);
  });

  await t.test("frame step moves one frame while paused only", () => {
    const env = freshEnv({ currentTime: 100, paused: true });
    env.key(".");
    assert.ok(approx(env.video.currentTime, 100 + 1 / 30, 0.01), "one frame fwd, got " + env.video.currentTime);
    env.key(",");
    assert.ok(approx(env.video.currentTime, 100, 0.01), "one frame back, got " + env.video.currentTime);
    env.video.paused = false;
    const before = env.video.currentTime;
    env.key(".");
    assert.strictEqual(env.video.currentTime, before, "no frame step while playing");
  });

  await t.test("c toggles captions via textTracks on Prime", () => {
    const track = { kind: "subtitles", label: "English", mode: "hidden" };
    const env = freshEnv({ textTracks: [track] });
    env.key("c");
    assert.strictEqual(track.mode, "showing");
    env.key("c");
    assert.strictEqual(track.mode, "hidden");
  });

  await t.test("keys are ignored while typing in a field", () => {
    const env = freshEnv();
    const input = env.document.createElement("input");
    input._closestResult = input; // matches the typing-field selector
    const ev = env.key("k", { target: input });
    assert.strictEqual(env.video.paused, true, "video untouched");
    assert.strictEqual(ev.defaultPrevented, false, "key not intercepted");
  });

  await t.test("browser shortcuts with Ctrl/Cmd/Alt are not intercepted", () => {
    const env = freshEnv();
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const ev = env.key("k", init);
      assert.strictEqual(ev.defaultPrevented, false);
    }
    assert.strictEqual(env.video.paused, true);
  });

  await t.test("unmapped keys pass through untouched", () => {
    const env = freshEnv();
    const ev = env.key("x");
    assert.strictEqual(ev.defaultPrevented, false);
    assert.strictEqual(env.video.paused, true);
  });

  await t.test("? toggles the help overlay, Esc closes it", () => {
    const env = freshEnv();
    assert.strictEqual(env.window.YTKeys.helpIsOpen(), false);
    env.key("?", { code: "Slash", shiftKey: true });
    assert.strictEqual(env.window.YTKeys.helpIsOpen(), true);
    env.key("?", { code: "Slash", shiftKey: true });
    assert.strictEqual(env.window.YTKeys.helpIsOpen(), false);
    env.key("?", { code: "Slash", shiftKey: true });
    const esc = env.key("Escape");
    assert.strictEqual(env.window.YTKeys.helpIsOpen(), false);
    assert.strictEqual(esc.defaultPrevented, true, "Esc intercepted while help is open");
  });

  await t.test("Esc passes through when help is closed", () => {
    const env = freshEnv();
    const ev = env.key("Escape");
    assert.strictEqual(ev.defaultPrevented, false);
  });

  await t.test("help overlay offers the self-test", () => {
    const env = freshEnv();
    env.key("?", { code: "Slash", shiftKey: true });
    const texts = [];
    (function walk(el) {
      if (el.textContent) texts.push(el.textContent);
      (el.children || []).forEach(walk);
    })(env.document.body);
    assert.ok(texts.some((x) => x.indexOf("Run self-test on this page") !== -1), "button present");
    assert.ok(texts.some((x) => x.indexOf("Run the self-test") !== -1), "t shortcut listed");
  });

  await t.test("t runs the live self-test and restores state (Layer 3)", async () => {
    const env = freshEnv({ currentTime: 100, paused: true, volume: 0.5 });
    env.key("t");
    assert.strictEqual(env.window.YTKeys.selfTestIsOpen(), true, "self-test panel opened");
    // Steps take ~4s on the Prime timing (450ms spacing).
    const deadline = Date.now() + 15000;
    let summaryText = "";
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 250));
      const texts = [];
      (function walk(el) {
        if (el.textContent) texts.push(el.textContent);
        (el.children || []).forEach(walk);
      })(env.document.body);
      summaryText = texts.find((x) => x.indexOf("Done:") === 0) || "";
      if (summaryText) break;
    }
    assert.ok(summaryText.indexOf("0 failed") !== -1, "self-test reports no failures, got: " + summaryText);
    assert.strictEqual(env.video.paused, true, "play state restored");
    assert.ok(Math.abs(env.video.currentTime - 100) <= 2, "position restored, got " + env.video.currentTime);
    assert.ok(approx(env.video.volume, 0.5), "volume restored, got " + env.video.volume);
    assert.ok(approx(env.video.playbackRate, 1), "speed restored, got " + env.video.playbackRate);
    assert.strictEqual(env.video.muted, false, "mute restored");
    const esc = env.key("Escape");
    assert.strictEqual(esc.defaultPrevented, true, "Esc intercepted to close the panel");
    assert.strictEqual(env.window.YTKeys.selfTestIsOpen(), false, "panel closed");
  });

  await t.test("a toast reports the action", () => {
    const env = freshEnv({ currentTime: 100 });
    env.key("l");
    const texts = env.document.body.children.map((c) => c.textContent || "");
    assert.ok(texts.some((x) => x.indexOf("1:50") !== -1), "toast shows new time, got " + JSON.stringify(texts));
  });
};
