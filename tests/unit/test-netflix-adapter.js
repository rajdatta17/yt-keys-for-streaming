"use strict";
/*
 * Layer 1 - behavioral tests for the Netflix content-script adapter
 * (src/netflix.js) loaded on top of the shared core. The bridge is
 * simulated by capturing the adapter's window.postMessage commands and
 * replying with fake bridge messages, so the tests prove:
 *  - the bridge script is injected,
 *  - f and m are never intercepted (Netflix native handling),
 *  - arrows pass through until the bridge reports a ready player,
 *  - every other control becomes the right bridge command.
 */
const assert = require("assert");
const { makeEnv } = require("./harness");

module.exports = async function (t) {
  function freshEnv() {
    const env = makeEnv({
      url: "https://www.netflix.com/watch/80000001",
      browser: { runtime: { getURL(p) { return "moz-extension://unit-test/" + p; } } },
      videoProps: { currentTime: 100, duration: 600, paused: true },
    });
    env.load("src/shared.js");
    env.load("src/netflix.js");
    return env;
  }

  function commands(env) {
    return env.posted
      .map((p) => p.data)
      .filter((d) => d && d.source === "ytkeys-content" && d.type === "command");
  }

  function bridgeReady(env, ok) {
    env.message({ source: "ytkeys-bridge", type: "ready", ok: ok !== false });
  }

  function replyResult(env, cmd, ok, text) {
    env.message({ source: "ytkeys-bridge", type: "result", id: cmd.id, ok: ok, text: text || "OK" });
  }

  await t.test("the bridge script is injected into the page", () => {
    const env = freshEnv();
    const scripts = env.document.head.children.filter((el) => el.tagName === "SCRIPT");
    assert.strictEqual(scripts.length, 1);
    assert.ok(/netflix-bridge\.js$/.test(scripts[0].src), "bridge src, got " + scripts[0].src);
  });

  await t.test("f and m are never intercepted (Netflix native keys)", () => {
    const env = freshEnv();
    bridgeReady(env);
    for (const k of ["f", "F", "m", "M"]) {
      const ev = env.key(k);
      assert.strictEqual(ev.defaultPrevented, false, k + " passes through");
    }
    assert.strictEqual(commands(env).length, 0, "no bridge commands sent");
    assert.strictEqual(env.video.paused, true, "video element untouched");
  });

  await t.test("arrows pass through before the bridge is ready", () => {
    const env = freshEnv();
    for (const k of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) {
      const ev = env.key(k);
      assert.strictEqual(ev.defaultPrevented, false, k + " passes through");
    }
    assert.strictEqual(commands(env).length, 0);
  });

  await t.test("arrows become bridge commands once the player is ready", () => {
    const env = freshEnv();
    bridgeReady(env);
    const ev = env.key("ArrowRight");
    assert.strictEqual(ev.defaultPrevented, true);
    let cmds = commands(env);
    assert.strictEqual(cmds.length, 1);
    assert.strictEqual(cmds[0].action, "seekBy");
    assert.strictEqual(cmds[0].args.deltaMs, 5000);
    env.key("ArrowUp");
    cmds = commands(env);
    assert.strictEqual(cmds[1].action, "changeVolume");
    assert.ok(Math.abs(cmds[1].args.delta - 0.05) < 1e-9, "volume delta 0.05, got " + cmds[1].args.delta);
  });

  await t.test("arrows still pass through if the bridge has no player", () => {
    const env = freshEnv();
    bridgeReady(env, false); // bridge loaded, player not ready
    const ev = env.key("ArrowRight");
    assert.strictEqual(ev.defaultPrevented, false);
    assert.strictEqual(commands(env).length, 0);
  });

  await t.test("k sends togglePlay with state hints for the bridge", () => {
    const env = freshEnv();
    const ev = env.key("k");
    assert.strictEqual(ev.defaultPrevented, true);
    const cmds = commands(env);
    assert.strictEqual(cmds.length, 1);
    assert.strictEqual(cmds[0].action, "togglePlay");
    assert.strictEqual(cmds[0].args.paused, true, "paused hint from the video element");
    assert.strictEqual(cmds[0].args.fallbackCurrentMs, 100000);
    assert.strictEqual(cmds[0].args.durationMs, 600000);
  });

  await t.test("j and l send seekBy in milliseconds", () => {
    const env = freshEnv();
    env.key("j");
    env.key("l");
    const cmds = commands(env);
    assert.deepStrictEqual(
      cmds.map((c) => [c.action, c.args.deltaMs]),
      [["seekBy", -10000], ["seekBy", 10000]]
    );
  });

  await t.test("digit keys send seekToFraction", () => {
    const env = freshEnv();
    env.key("5");
    const cmds = commands(env);
    assert.strictEqual(cmds.length, 1);
    assert.strictEqual(cmds[0].action, "seekToFraction");
    assert.strictEqual(cmds[0].args.fraction, 0.5);
  });

  await t.test("speed and frame keys send their bridge actions", () => {
    const env = freshEnv();
    env.key(">", { code: "Period", shiftKey: true });
    env.key(".", {});
    const cmds = commands(env);
    assert.strictEqual(cmds[0].action, "stepSpeed");
    assert.strictEqual(cmds[0].args.dir, 1);
    assert.strictEqual(cmds[1].action, "frameStep");
    assert.strictEqual(cmds[1].args.dir, 1);
  });

  await t.test("c sends toggleCaptions and toasts the bridge reply", async () => {
    const env = freshEnv();
    env.key("c");
    const cmds = commands(env);
    assert.strictEqual(cmds.length, 1);
    assert.strictEqual(cmds[0].action, "toggleCaptions");
    replyResult(env, cmds[0], true, "Captions on - English");
    // Let the promise chain in the adapter run.
    await new Promise((r) => setTimeout(r, 10));
    const texts = env.document.body.children.map((c) => c.textContent || "");
    assert.ok(texts.some((x) => x.indexOf("Captions on") !== -1), "toast shows the reply, got " + JSON.stringify(texts));
  });

  await t.test("the video element is never written on Netflix either", () => {
    const env = freshEnv();
    bridgeReady(env);
    env.key("k");
    env.key("l");
    env.key("ArrowRight");
    env.key("5");
    assert.strictEqual(env.video.currentTime, 100, "currentTime untouched (reads only)");
    assert.strictEqual(env.video.volume, 0.5, "volume untouched");
    assert.strictEqual(env.video.paused, true, "play state untouched");
  });

  await t.test("? opens the help overlay on Netflix too", () => {
    const env = freshEnv();
    env.key("?", { code: "Slash", shiftKey: true });
    assert.strictEqual(env.window.YTKeys.helpIsOpen(), true);
  });
};
