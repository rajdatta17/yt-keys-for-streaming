/*
 * YT Keys for Streaming - Netflix adapter (content script, isolated world)
 *
 * v0.2 fix for error F7375: never touch video.currentTime, volume,
 * muted, or playbackRate on Netflix. Its Cadmium player treats direct
 * manipulation as corruption and kills playback (the Firefox variant
 * of Netflix error M7375, which Netflix triggers against rapid or
 * external time skips).
 *
 * Instead this adapter:
 * - Injects src/netflix-bridge.js into the page (MAIN world), where
 *   Netflix's own player API lives, and sends it commands with
 *   window.postMessage. Toast text comes back in the result message.
 * - Declines keys Netflix handles natively and well: F (fullscreen)
 *   and M (mute) are never intercepted, and the arrow keys are
 *   declined when the bridge is not ready, so Netflix's own handling
 *   (seek and volume) still works instead of being blocked and
 *   replaced by a crashing substitute.
 * - Captions (no Netflix native shortcut): toggled through the
 *   bridge's timed-text API, with Netflix's own subtitle menu as a
 *   polling fallback.
 */
(function () {
  "use strict";
  if (!window.YTKeys) return;

  // ---------------------------------------------------------- bridge link

  let bridgeReady = false;
  let bridgePlayerOk = false;
  let seq = 0;
  const pending = new Map();

  try {
    // Firefox exposes the promise-based `browser` namespace, Chrome only
    // `chrome`. This is the one extension-API call in the codebase.
    const extApi = typeof browser !== "undefined" ? browser
      : (typeof chrome !== "undefined" ? chrome : null);
    const s = document.createElement("script");
    s.src = extApi.runtime.getURL("src/netflix-bridge.js");
    s.onload = () => s.remove();
    (document.head || document.documentElement).appendChild(s);
  } catch (_) {
    // Bridge failed to inject. Adapter stays in native-passthrough mode
    // for arrows and reports not-ready for the rest.
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.source !== "ytkeys-bridge") return;
    if (d.type === "ready") {
      bridgeReady = true;
      bridgePlayerOk = !!d.ok;
      return;
    }
    if (d.type === "result" && pending.has(d.id)) {
      const { resolve } = pending.get(d.id);
      pending.delete(d.id);
      resolve(d);
    }
  });

  function ping() {
    window.postMessage({ source: "ytkeys-content", type: "ping" }, window.location.origin);
  }
  ping();
  setInterval(ping, 2000);

  function sendCommand(action, args) {
    return new Promise((resolve) => {
      const id = ++seq;
      pending.set(id, { resolve });
      window.postMessage(
        { source: "ytkeys-content", type: "command", id, action, args },
        window.location.origin
      );
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          resolve({ ok: false, text: "Netflix player not ready - try again in a second" });
        }
      }, 700);
    });
  }

  function viaBridge(action, args, helpers, video) {
    const fullArgs = Object.assign(
      {
        paused: video ? video.paused : false,
        currentRate: video ? video.playbackRate : 1,
        // Reading these is safe. Only setting them crashes Netflix.
        fallbackCurrentMs: video ? Math.round(video.currentTime * 1000) : 0,
        durationMs: video && isFinite(video.duration) ? Math.round(video.duration * 1000) : 0,
      },
      args || {}
    );
    sendCommand(action, fullArgs).then((res) => {
      if (res && res.text) helpers.toast(res.text);
    });
    return true; // taken over - the core must not apply its default
  }

  // ------------------------------------------------------------- DOM help

  function getContainer(video) {
    return (
      document.querySelector(".watch-video") ||
      document.querySelector(".nfp-player-container") ||
      document.querySelector('[data-uia="player"]') ||
      (video && video.closest("div")) ||
      video
    );
  }

  function wakeControls(video) {
    try {
      const target = getContainer(video) || document.body;
      target.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 10, clientY: 10 }));
      document.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 11, clientY: 11 }));
    } catch (_) {}
  }

  // --------------------------------------------------------------- adapter

  window.YTKeys.registerAdapter({
    name: "netflix",

    isWatchPage: () => /\/watch\//.test(location.pathname),

    // Netflix natively handles arrows, F (fullscreen) and M (mute).
    // For arrows our bridge gives the YouTube 5-second step, so we only
    // intercept when the bridge is ready, and pass through otherwise.
    // For F and M the native action is exactly the YouTube action, and
    // Netflix's own fullscreen/mute handling is more reliable than any
    // button hunting - so we never intercept those keys at all.
    // Intercepting them in v0.2 (and clicking a hidden control-bar
    // button that often was not in the DOM yet) is why F failed.
    shouldIntercept: (key) => {
      if (key === "f" || key === "F" || key === "m" || key === "M") return false;
      if (key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown") {
        return bridgeReady && bridgePlayerOk;
      }
      return true;
    },

    getContainer,

    seekBy: (video, delta, helpers) => viaBridge("seekBy", { deltaMs: delta * 1000 }, helpers, video),
    seekToFraction: (video, frac, helpers) => viaBridge("seekToFraction", { fraction: frac }, helpers, video),
    togglePlay: (video, helpers) => viaBridge("togglePlay", {}, helpers, video),
    changeVolume: (video, delta, helpers) => viaBridge("changeVolume", { delta }, helpers, video),
    stepSpeed: (video, dir, helpers) => viaBridge("stepSpeed", { dir }, helpers, video),
    frameStep: (video, dir, helpers) => viaBridge("frameStep", { dir }, helpers, video),

    // Captions: player API first (bridge). If this Netflix build does
    // not expose the timed-text API, fall back to its own subtitle menu
    // with polling - the v0.2 version queried for the button once,
    // immediately, while the control bar was usually not rendered yet.
    toggleCaptions: (video, helpers) => {
      sendCommand("toggleCaptions", {}).then((res) => {
        if (res && res.ok) {
          helpers.toast(res.text);
        } else {
          uiCaptionsFallback(video, helpers);
        }
      });
      return true;
    },
  });

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function pollFor(selectors, timeoutMs, video) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) return el;
      }
      wakeControls(video);
      await sleep(150);
    }
    return null;
  }

  async function uiCaptionsFallback(video, helpers) {
    const btn = await pollFor(
      [
        '[data-uia="control-subtitles"]',
        'button[aria-label*="Subtitle" i]',
        'button[aria-label*="Caption" i]',
        'button[aria-label*="Audio & Subtitles" i]',
        ".button-nfplayerSubtitles",
      ],
      2000,
      video
    );
    if (!btn) {
      helpers.toast("Captions: Netflix subtitle control not found");
      return;
    }
    btn.click();
    // The menu opens asynchronously. Look for its track items and click
    // the opposite of the current selection (Off <-> first language).
    await sleep(350);
    const menuRoots = document.querySelectorAll(
      '[role="menu"], [role="listbox"], [class*="track-list"], [class*="subtitle"], [data-uia*="subtitles"]'
    );
    let items = [];
    menuRoots.forEach((root) => {
      root.querySelectorAll('li, button, [role="menuitemradio"], [role="option"]').forEach((el) => {
        if (el !== btn && el.textContent && el.textContent.trim()) items.push(el);
      });
    });
    if (!items.length) {
      helpers.toast("Captions menu open - pick a track");
      return;
    }
    const isSelected = (el) =>
      el.getAttribute("aria-checked") === "true" ||
      el.getAttribute("aria-selected") === "true" ||
      /selected|current/i.test(String(el.className || ""));
    const isOffItem = (el) => /^\s*off\s*$/i.test(el.textContent || "");
    const selected = items.find(isSelected);
    if (selected && !isOffItem(selected)) {
      const off = items.find(isOffItem);
      if (off) { off.click(); helpers.toast("Captions off"); return; }
    }
    if (selected && isOffItem(selected)) {
      const first = items.find((el) => !isOffItem(el));
      if (first) { first.click(); helpers.toast(`Captions on - ${first.textContent.trim()}`); return; }
    }
    helpers.toast("Captions menu open - pick a track");
  }
})();
