"use strict";
/*
 * Fixture helper: turns a real <video> element into a virtual media
 * element with a 600-second duration and deterministic state, by
 * shadowing the media properties on the element instance. No codecs,
 * no network, no autoplay issues - Layer 2 tests the extension's real
 * loading, injection and key handling in a real Firefox, not media
 * decoding (that part only a live site can prove).
 */
function installVirtualVideo(video, startTime) {
  var state = {
    t: startTime || 0,
    paused: true,
    vol: 0.5,
    muted: false,
    rate: 1,
    dur: 600,
  };
  Object.defineProperties(video, {
    currentTime: {
      configurable: true,
      get: function () { return state.t; },
      set: function (v) { state.t = Math.min(Math.max(0, +v || 0), state.dur); },
    },
    duration: { configurable: true, get: function () { return state.dur; } },
    paused: { configurable: true, get: function () { return state.paused; } },
    ended: { configurable: true, get: function () { return false; } },
    volume: {
      configurable: true,
      get: function () { return state.vol; },
      set: function (v) { state.vol = Math.min(1, Math.max(0, +v)); },
    },
    muted: {
      configurable: true,
      get: function () { return state.muted; },
      set: function (v) { state.muted = !!v; },
    },
    playbackRate: {
      configurable: true,
      get: function () { return state.rate; },
      set: function (v) { state.rate = +v; },
    },
    readyState: { configurable: true, get: function () { return 4; } },
  });
  video.play = function () { state.paused = false; return Promise.resolve(); };
  video.pause = function () { state.paused = true; };
  return state;
}
