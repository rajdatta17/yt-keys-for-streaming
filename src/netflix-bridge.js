/*
 * YT Keys for Streaming - Netflix main-world bridge
 *
 * Why this file exists: Netflix (Cadmium player) crashes with error
 * F7375 / M7375 if a script sets video.currentTime directly. Seeks
 * must go through Netflix's own player API:
 *   netflix.appContext.state.playerApp.getAPI().videoPlayer
 *     .getVideoPlayerBySessionId(getAllPlayerSessionIds()[0])
 * That object only exists in the page (MAIN) world. Content scripts
 * run in an isolated world and cannot reach it, so the Netflix
 * content script injects this file into the page and talks to it
 * with window.postMessage.
 *
 * Protocol:
 *   in:  { source: "ytkeys-content", type: "ping" }
 *        { source: "ytkeys-content", type: "command", id, action, args }
 *   out: { source: "ytkeys-bridge", type: "ready" }
 *        { source: "ytkeys-bridge", type: "result", id, ok, text }
 *
 * Player times are in milliseconds in this API.
 * This file never sets video.currentTime, video.volume, or
 * video.playbackRate directly.
 */
(function () {
  "use strict";
  if (window.__ytKeysNetflixBridge) return;
  window.__ytKeysNetflixBridge = true;

  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  let prevVolume = null;
  let lastCaptionTrack = null;
  let captionDiagLogged = false;

  function trackLabel(track) {
    if (!track) return "";
    return String(track.displayName || track.label || track.language || track.bcp47 || track.id || "");
  }

  function trackIsOff(track) {
    if (!track) return true;
    if (track.isNone === true || track.isNoneTrack === true) return true;
    const label = trackLabel(track).trim().toLowerCase();
    return label === "off" || label === "none" || track.id === "none" || track.id === null;
  }

  function getCaptionList(player) {
    const getters = ["getTimedTextTrackList", "getTimedTextTracks", "getTimedTextList", "getTextTrackList"];
    for (const name of getters) {
      try {
        if (typeof player[name] === "function") {
          const list = player[name]();
          if (Array.isArray(list) && list.length) return list;
        }
      } catch (_) {}
    }
    return null;
  }

  function toggleCaptionsViaApi(player) {
    // Log the player's timed-text surface once, so a failure report can
    // name the exact methods this Netflix build actually exposes.
    if (!captionDiagLogged) {
      captionDiagLogged = true;
      try {
        const names = [];
        let obj = player;
        while (obj && obj !== Object.prototype) {
          for (const n of Object.getOwnPropertyNames(obj)) {
            if (/timed|text|subtitle|caption/i.test(n) && !names.includes(n)) names.push(n);
          }
          obj = Object.getPrototypeOf(obj);
        }
        console.info("[YT Keys] Netflix player timed-text methods:", names.join(", ") || "(none found)");
      } catch (_) {}
    }

    if (typeof player.getTimedTextTrack !== "function" || typeof player.setTimedTextTrack !== "function") {
      return { ok: false, text: "Captions API not exposed by this Netflix player" };
    }

    let current = null;
    try { current = player.getTimedTextTrack(); } catch (_) {}
    const list = getCaptionList(player);

    if (!trackIsOff(current)) {
      // Captions are on: remember the track and turn them off.
      lastCaptionTrack = current;
      const offTrack = list ? list.find((t) => trackIsOff(t)) : null;
      try {
        player.setTimedTextTrack(offTrack || null);
      } catch (_) {
        try { player.setTimedTextTrack("none"); } catch (_) { return { ok: false, text: "Netflix rejected captions off" }; }
      }
      return { ok: true, text: "Captions off" };
    }

    // Captions are off: restore the last track, else the first real track.
    const target =
      lastCaptionTrack ||
      (list ? list.find((t) => !trackIsOff(t)) : null);
    if (!target) return { ok: false, text: "No caption track available for this title" };
    try {
      player.setTimedTextTrack(target);
    } catch (_) {
      return { ok: false, text: "Netflix rejected captions on" };
    }
    const label = trackLabel(target);
    return { ok: true, text: `Captions on${label ? ` - ${label}` : ""}` };
  }

  function getPlayer() {
    try {
      const vp =
        window.netflix &&
        window.netflix.appContext &&
        window.netflix.appContext.state &&
        window.netflix.appContext.state.playerApp &&
        window.netflix.appContext.state.playerApp.getAPI &&
        window.netflix.appContext.state.playerApp.getAPI().videoPlayer;
      if (!vp) return null;
      const ids = vp.getAllPlayerSessionIds && vp.getAllPlayerSessionIds();
      if (!ids || !ids.length) return null;
      return vp.getVideoPlayerBySessionId(ids[0]) || null;
    } catch (_) {
      return null;
    }
  }

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = h ? String(m).padStart(2, "0") : String(m);
    const ss = String(s).padStart(2, "0");
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function currentMs(player, args) {
    try {
      const t = player.getCurrentTime();
      if (typeof t === "number" && isFinite(t)) return t;
    } catch (_) {}
    return (args && args.fallbackCurrentMs) || 0;
  }

  function durationMs(player, args) {
    try {
      const d = player.getDuration && player.getDuration();
      if (typeof d === "number" && isFinite(d) && d > 0) return d;
    } catch (_) {}
    return (args && args.durationMs) || 0;
  }

  function run(action, args) {
    const player = getPlayer();
    if (!player) return { ok: false, text: "Netflix player not ready - try again in a second" };
    args = args || {};

    switch (action) {
      case "togglePlay": {
        const paused =
          typeof player.isPaused === "function" ? player.isPaused()
          : typeof args.paused === "boolean" ? args.paused
          : false;
        if (paused) { player.play(); return { ok: true, text: "Play" }; }
        if (typeof player.pause === "function") player.pause();
        return { ok: true, text: "Pause" };
      }
      case "seekBy": {
        const target = Math.max(0, currentMs(player, args) + (args.deltaMs || 0));
        player.seek(target);
        const sign = args.deltaMs >= 0 ? "+" : "-";
        return { ok: true, text: `${sign}${Math.abs(args.deltaMs / 1000)}s  -  ${fmt(target / 1000)}` };
      }
      case "seekToFraction": {
        const dur = durationMs(player, args);
        if (!dur) return { ok: false, text: "Seek unavailable until duration is known" };
        const target = Math.floor(dur * (args.fraction || 0));
        player.seek(target);
        return { ok: true, text: `${Math.round((args.fraction || 0) * 100)}%  -  ${fmt(target / 1000)}` };
      }
      case "changeVolume": {
        if (typeof player.getVolume !== "function" || typeof player.setVolume !== "function") {
          return { ok: false, text: "Volume control not exposed by Netflix player" };
        }
        const next = Math.min(1, Math.max(0, player.getVolume() + (args.delta || 0)));
        player.setVolume(next);
        return { ok: true, text: `Volume ${Math.round(next * 100)}%` };
      }
      case "toggleMute": {
        if (typeof player.setMuted === "function" && typeof player.isMuted === "function") {
          const next = !player.isMuted();
          player.setMuted(next);
          return { ok: true, text: next ? "Muted" : "Unmuted" };
        }
        if (typeof player.getVolume === "function" && typeof player.setVolume === "function") {
          const cur = player.getVolume();
          if (cur > 0) {
            prevVolume = cur;
            player.setVolume(0);
            return { ok: true, text: "Muted" };
          }
          player.setVolume(prevVolume == null ? 0.5 : prevVolume);
          return { ok: true, text: "Unmuted" };
        }
        return { ok: false, text: "Mute control not exposed by Netflix player" };
      }
      case "stepSpeed": {
        if (typeof player.setPlaybackRate !== "function") {
          return { ok: false, text: "Speed control not exposed by Netflix player - use its playback speed menu" };
        }
        const cur = typeof player.getPlaybackRate === "function" ? player.getPlaybackRate() : args.currentRate || 1;
        let idx = SPEEDS.findIndex((s) => Math.abs(s - cur) < 0.01);
        if (idx === -1) idx = SPEEDS.indexOf(1);
        idx = Math.min(SPEEDS.length - 1, Math.max(0, idx + (args.dir || 0)));
        player.setPlaybackRate(SPEEDS[idx]);
        return { ok: true, text: `Speed ${SPEEDS[idx]}x` };
      }
      case "toggleCaptions": {
        return toggleCaptionsViaApi(player);
      }
      case "frameStep": {
        const paused =
          typeof player.isPaused === "function" ? player.isPaused()
          : typeof args.paused === "boolean" ? args.paused
          : false;
        if (!paused) return { ok: false, text: "Pause first for frame step" };
        const target = Math.max(0, currentMs(player, args) + (args.dir || 0) * 33);
        player.seek(target);
        return { ok: true, text: args.dir >= 0 ? "Frame +1" : "Frame -1" };
      }
      default:
        return { ok: false, text: `Unknown action ${action}` };
    }
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.source !== "ytkeys-content") return;
    if (d.type === "ping") {
      window.postMessage({ source: "ytkeys-bridge", type: "ready", ok: !!getPlayer() }, window.location.origin);
      return;
    }
    if (d.type === "command") {
      let result;
      try {
        result = run(d.action, d.args);
      } catch (err) {
        result = { ok: false, text: "Netflix player rejected that action" };
      }
      window.postMessage(
        { source: "ytkeys-bridge", type: "result", id: d.id, ok: result.ok, text: result.text },
        window.location.origin
      );
    }
  });

  window.postMessage({ source: "ytkeys-bridge", type: "ready", ok: !!getPlayer() }, window.location.origin);
})();
