"use strict";
/*
 * Layer 1 - behavioral tests for the Netflix page-world bridge
 * (src/netflix-bridge.js) against a mocked Netflix player API
 * (Application Programming Interface). The mock records every call, so
 * the tests prove the bridge drives the player with the real action
 * names the bridge implements - and never touches the <video> element's
 * playback state, which is what crashed Netflix with error F7375.
 *
 * Real bridge contract (from src/netflix-bridge.js):
 *   in:  { source: "ytkeys-content", type: "ping" }
 *        { source: "ytkeys-content", type: "command", id, action, args }
 *   out: { source: "ytkeys-bridge", type: "ready", ok }
 *        { source: "ytkeys-bridge", type: "result", id, ok, text }
 *   actions: togglePlay, seekBy {deltaMs}, seekToFraction {fraction},
 *            changeVolume {delta}, toggleMute, stepSpeed {dir},
 *            frameStep {dir}, toggleCaptions
 */
const assert = require("assert");
const { makeEnv, approx } = require("./harness");

function mockNetflix() {
  const calls = [];
  const offTrack = { id: "none", label: "Off", isNone: true };
  const enTrack = { id: "en", label: "English" };
  const state = {
    time: 100000, // ms
    duration: 600000,
    paused: true,
    muted: false,
    volume: 0.5,
    rate: 1,
    track: offTrack,
  };
  const player = {
    seek(t) { calls.push(["seek", t]); state.time = t; },
    play() { calls.push(["play"]); state.paused = false; },
    pause() { calls.push(["pause"]); state.paused = true; },
    isPaused() { return state.paused; },
    isMuted() { return state.muted; },
    setMuted(m) { calls.push(["setMuted", m]); state.muted = m; },
    getVolume() { return state.volume; },
    setVolume(v) { calls.push(["setVolume", v]); state.volume = v; },
    getPlaybackRate() { return state.rate; },
    setPlaybackRate(r) { calls.push(["setPlaybackRate", r]); state.rate = r; },
    getDuration() { return state.duration; },
    getCurrentTime() { return state.time; },
    getTimedTextTrack() { return state.track; },
    getTimedTextTrackList() { return [offTrack, enTrack]; },
    setTimedTextTrack(track) { calls.push(["setTimedTextTrack", track && track.id]); state.track = track; },
  };
  const netflix = {
    appContext: {
      state: {
        playerApp: {
          getAPI() {
            return {
              videoPlayer: {
                getAllPlayerSessionIds() { return ["session-1"]; },
                getVideoPlayerBySessionId() { return player; },
              },
            };
          },
        },
      },
    },
  };
  return { calls: calls, state: state, player: player, netflix: netflix };
}

module.exports = async function (t) {
  function freshEnv() {
    const mock = mockNetflix();
    const env = makeEnv({
      url: "https://www.netflix.com/watch/80000001",
      netflix: mock.netflix,
      videoProps: { currentTime: 42, volume: 0.33 },
    });
    env.load("src/netflix-bridge.js");
    return { env: env, mock: mock };
  }

  function command(env, action, args) {
    const before = env.posted.length;
    env.message({ source: "ytkeys-content", type: "command", id: 99, action: action, args: args || {} });
    const results = env.posted.slice(before)
      .map((p) => p.data)
      .filter((d) => d && d.source === "ytkeys-bridge" && d.type === "result");
    return results[results.length - 1];
  }

  await t.test("bridge announces ready with ok=true when a player exists", () => {
    const { env } = freshEnv();
    const ready = env.posted.map((p) => p.data).filter((d) => d && d.type === "ready");
    assert.ok(ready.length >= 1, "a ready message was posted");
    assert.strictEqual(ready[0].ok, true);
  });

  await t.test("ping is answered with ready", () => {
    const { env } = freshEnv();
    const before = env.posted.length;
    env.message({ source: "ytkeys-content", type: "ping" });
    const replies = env.posted.slice(before).map((p) => p.data).filter((d) => d && d.type === "ready");
    assert.ok(replies.length >= 1);
    assert.strictEqual(replies[0].ok, true);
  });

  await t.test("togglePlay flips the player state via isPaused/play/pause", () => {
    const { env, mock } = freshEnv();
    const r = command(env, "togglePlay", { paused: true });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(mock.state.paused, false);
    command(env, "togglePlay", { paused: false });
    assert.strictEqual(mock.state.paused, true);
  });

  await t.test("seekBy moves relative to the player time, in ms", () => {
    const { env, mock } = freshEnv();
    const r = command(env, "seekBy", { deltaMs: -10000 });
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(mock.calls.filter((c) => c[0] === "seek"), [["seek", 90000]]);
    command(env, "seekBy", { deltaMs: 5000 });
    assert.strictEqual(mock.state.time, 95000);
  });

  await t.test("seekBy clamps at zero", () => {
    const { env, mock } = freshEnv();
    command(env, "seekBy", { deltaMs: -999999999 });
    assert.strictEqual(mock.state.time, 0);
  });

  await t.test("seekToFraction seeks to a fraction of the duration", () => {
    const { env, mock } = freshEnv();
    const r = command(env, "seekToFraction", { fraction: 0.5 });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(mock.state.time, 300000);
    command(env, "seekToFraction", { fraction: 0 });
    assert.strictEqual(mock.state.time, 0);
  });

  await t.test("changeVolume and toggleMute go through the player", () => {
    const { env, mock } = freshEnv();
    command(env, "changeVolume", { delta: 0.05 });
    assert.ok(approx(mock.state.volume, 0.55), "volume 0.55, got " + mock.state.volume);
    command(env, "changeVolume", { delta: -1 });
    assert.strictEqual(mock.state.volume, 0, "volume clamped at 0");
    const r = command(env, "toggleMute");
    assert.strictEqual(r.ok, true);
    assert.strictEqual(mock.state.muted, true);
    command(env, "toggleMute");
    assert.strictEqual(mock.state.muted, false);
  });

  await t.test("stepSpeed walks the speed ladder", () => {
    const { env, mock } = freshEnv();
    command(env, "stepSpeed", { dir: 1 });
    assert.ok(approx(mock.state.rate, 1.25), "rate 1.25, got " + mock.state.rate);
    command(env, "stepSpeed", { dir: 1 });
    assert.ok(approx(mock.state.rate, 1.5));
    command(env, "stepSpeed", { dir: -1 });
    command(env, "stepSpeed", { dir: -1 });
    assert.ok(approx(mock.state.rate, 1));
  });

  await t.test("frameStep seeks 33ms while paused and refuses while playing", () => {
    const { env, mock } = freshEnv();
    const r = command(env, "frameStep", { dir: 1, paused: true });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(mock.state.time, 100033);
    mock.state.paused = false;
    const r2 = command(env, "frameStep", { dir: 1, paused: false });
    assert.strictEqual(r2.ok, false);
    assert.strictEqual(mock.state.time, 100033, "no seek while playing");
  });

  await t.test("captions toggle on to the first language and back off", () => {
    const { env, mock } = freshEnv();
    const r1 = command(env, "toggleCaptions");
    assert.strictEqual(r1.ok, true, "captions on ok: " + JSON.stringify(r1));
    assert.ok(/Captions on/.test(r1.text), "text reports on: " + r1.text);
    assert.strictEqual(mock.state.track.id, "en");
    const r2 = command(env, "toggleCaptions");
    assert.strictEqual(r2.ok, true);
    assert.ok(/Captions off/.test(r2.text), "text reports off: " + r2.text);
    assert.strictEqual(mock.state.track.id, "none");
    // And back on restores the remembered track.
    command(env, "toggleCaptions");
    assert.strictEqual(mock.state.track.id, "en");
  });

  await t.test("unknown actions are rejected, not crashed", () => {
    const { env } = freshEnv();
    const r = command(env, "noSuchAction");
    assert.strictEqual(r.ok, false);
  });

  await t.test("messages from other sources are ignored", () => {
    const { env, mock } = freshEnv();
    const before = env.posted.length;
    env.message({ source: "something-else", type: "command", id: 1, action: "seekBy", args: { deltaMs: 5000 } });
    assert.strictEqual(mock.state.time, 100000, "player untouched");
    const results = env.posted.slice(before).map((p) => p.data).filter((d) => d && d.type === "result");
    assert.strictEqual(results.length, 0, "no result posted");
  });

  await t.test("F7375 regression: the bridge never writes to the video element", () => {
    const { env } = freshEnv();
    command(env, "seekBy", { deltaMs: 10000 });
    command(env, "seekToFraction", { fraction: 0.5 });
    command(env, "changeVolume", { delta: 0.2 });
    command(env, "stepSpeed", { dir: 1 });
    command(env, "togglePlay", { paused: true });
    command(env, "toggleMute");
    assert.strictEqual(env.video.currentTime, 42, "video.currentTime untouched");
    assert.strictEqual(env.video.volume, 0.33, "video.volume untouched");
    assert.strictEqual(env.video.playbackRate, 1, "video.playbackRate untouched");
    assert.strictEqual(env.video.paused, true, "video element play state untouched");
  });
};
