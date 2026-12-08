/*
 * YT Keys for Streaming - shared core
 *
 * Loaded before a site adapter (netflix.js or prime.js) on watch pages.
 * The adapter registers itself with YTKeys.registerAdapter().
 * This file owns: finding the video element, the keyboard listener,
 * the default (direct video element) actions, and the toast feedback.
 *
 * An adapter may override any action (seekBy, seekToFraction,
 * togglePlay, changeVolume, toggleMute, stepSpeed, frameStep,
 * toggleFullscreen, toggleCaptions). An override returns true when it
 * has taken the action over - the core then does nothing more.
 * An adapter may also provide shouldIntercept(key, video): returning
 * false means the core leaves the key alone entirely, so the site
 * player handles it natively. Netflix uses this for its arrow keys
 * when its player bridge is not ready.
 *
 * No data is collected. No network calls are made.
 */
(function () {
  "use strict";

  if (window.__ytKeysLoaded) return;
  window.__ytKeysLoaded = true;

  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const FRAME_SECONDS = 1 / 30;

  let adapter = {
    name: "generic",
    getContainer: (video) => video && (video.parentElement || video),
    toggleCaptions: () => false,
    isWatchPage: () => true,
  };

  const helpers = { toast, fmtTime, SPEEDS, FRAME_SECONDS };

  const SHORTCUTS = [
    ["k or Space", "Play / pause"],
    ["j / l", "Back / forward 10 seconds"],
    ["Left / Right arrow", "Back / forward 5 seconds (Netflix native: 10 seconds)"],
    ["Up / Down arrow", "Volume up / down"],
    ["f", "Fullscreen on / off"],
    ["m", "Mute on / off"],
    ["c", "Captions on / off"],
    ["0 to 9", "Seek to 0% to 90%"],
    ["Home / End", "Seek to start / near the end"],
    [", / .", "Frame step back / forward while paused"],
    ["< / >", "Playback speed down / up (Shift + , / .)"],
    ["?", "Show / hide this help"],
    ["t", "Run the self-test on this page"],
    ["Esc", "Close this help (otherwise the player's own Esc)"],
  ];

  let helpEl = null;

  function toggleHelp() {
    if (helpEl && helpEl.isConnected) {
      helpEl.remove();
      helpEl = null;
      return;
    }
    helpEl = document.createElement("div");
    helpEl.style.cssText = [
      "position:fixed", "inset:0", "z-index:2147483647",
      "background:rgba(0,0,0,0.6)", "display:flex",
      "align-items:center", "justify-content:center",
    ].join(";");
    const panel = document.createElement("div");
    panel.style.cssText = [
      "background:#141414", "color:#fff", "border-radius:10px",
      "padding:20px 24px", "max-width:520px", "width:90%",
      "max-height:80vh", "overflow:auto",
      "font:400 14px/1.5 system-ui,sans-serif",
      "box-shadow:0 8px 40px rgba(0,0,0,0.6)",
    ].join(";");
    const title = document.createElement("div");
    title.textContent = "YT Keys for Streaming - keyboard shortcuts";
    title.style.cssText = "font-size:17px;font-weight:600;margin-bottom:12px;";
    panel.appendChild(title);
    const table = document.createElement("table");
    table.style.cssText = "border-collapse:collapse;width:100%;";
    for (const [key, action] of SHORTCUTS) {
      const tr = document.createElement("tr");
      const tdKey = document.createElement("td");
      tdKey.textContent = key;
      tdKey.style.cssText = "padding:4px 14px 4px 0;font-weight:600;white-space:nowrap;vertical-align:top;";
      const tdAction = document.createElement("td");
      tdAction.textContent = action;
      tdAction.style.cssText = "padding:4px 0;";
      tr.appendChild(tdKey);
      tr.appendChild(tdAction);
      table.appendChild(tr);
    }
    panel.appendChild(table);
    const footer = document.createElement("div");
    footer.textContent = "Press ? or Esc to close. On Netflix, f and m use Netflix's own built-in handling.";
    footer.style.cssText = "margin-top:12px;color:#bbb;font-size:12px;";
    panel.appendChild(footer);
    const testBtn = document.createElement("button");
    testBtn.textContent = "Run self-test on this page";
    testBtn.style.cssText = [
      "margin-top:14px", "background:#e50914", "color:#fff", "border:0",
      "border-radius:6px", "padding:8px 16px", "font:600 13px system-ui,sans-serif",
      "cursor:pointer",
    ].join(";");
    testBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      runSelfTest();
    });
    panel.appendChild(testBtn);
    helpEl.appendChild(panel);
    helpEl.addEventListener("click", () => toggleHelp());
    (document.body || document.documentElement).appendChild(helpEl);
  }

  function helpIsOpen() {
    return !!(helpEl && helpEl.isConnected);
  }

  // ------------------------------------------------------------ self-test
  // Layer 3: a live self-test that runs on the real watch page. It
  // presses the extension's own keys (synthetic keydown events, which
  // our handler processes like real ones), watches the video element,
  // and restores position, volume, speed and play state afterwards.
  // Steps whose effect cannot be observed or cannot be triggered
  // synthetically (fullscreen needs a real user gesture; Netflix mute
  // is a native key a script cannot send) are reported as manual
  // checks instead of being faked.

  let selfTestEl = null;
  let selfTestRunning = false;

  function selfTestIsOpen() {
    return !!(selfTestEl && selfTestEl.isConnected);
  }

  function closeSelfTest() {
    if (selfTestEl) selfTestEl.remove();
    selfTestEl = null;
  }

  function sleepMs(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function pressKey(keyVal, code) {
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: keyVal,
        code: code || "",
        bubbles: true,
        cancelable: true,
      })
    );
  }

  async function runSelfTest() {
    if (selfTestRunning) return;
    const video = findVideo();
    if (!video) {
      toast("Self-test: no video found on this page");
      return;
    }
    if (helpIsOpen()) toggleHelp();
    closeSelfTest();
    selfTestRunning = true;

    const isNetflix = adapter && adapter.name === "netflix";
    const STEP = isNetflix ? 700 : 450; // Netflix: space steps out (anti-skip)
    const snap = {
      t: video.currentTime || 0,
      paused: !!video.paused,
      vol: video.volume,
      muted: !!video.muted,
      rate: video.playbackRate || 1,
    };

    selfTestEl = document.createElement("div");
    selfTestEl.style.cssText = [
      "position:fixed", "inset:0", "z-index:2147483647",
      "background:rgba(0,0,0,0.6)", "display:flex",
      "align-items:center", "justify-content:center",
    ].join(";");
    const panel = document.createElement("div");
    panel.style.cssText = [
      "background:#141414", "color:#fff", "border-radius:10px",
      "padding:20px 24px", "max-width:520px", "width:90%",
      "max-height:80vh", "overflow:auto",
      "font:400 14px/1.6 system-ui,sans-serif",
      "box-shadow:0 8px 40px rgba(0,0,0,0.6)",
    ].join(";");
    const title = document.createElement("div");
    title.textContent = "YT Keys self-test - " + (adapter ? adapter.name : "generic");
    title.style.cssText = "font-size:17px;font-weight:600;margin-bottom:4px;";
    panel.appendChild(title);
    const note = document.createElement("div");
    note.textContent = "Do not press keys while it runs. Your place, volume and speed are restored at the end.";
    note.style.cssText = "color:#bbb;font-size:12px;margin-bottom:12px;";
    panel.appendChild(note);
    const listEl = document.createElement("div");
    panel.appendChild(listEl);
    const summary = document.createElement("div");
    summary.style.cssText = "margin-top:12px;font-weight:600;";
    panel.appendChild(summary);
    selfTestEl.appendChild(panel);
    selfTestEl.addEventListener("click", () => { if (!selfTestRunning) closeSelfTest(); });
    (document.body || document.documentElement).appendChild(selfTestEl);

    const counts = { pass: 0, fail: 0, skip: 0 };
    function addRow(name) {
      const row = document.createElement("div");
      row.textContent = "... " + name;
      listEl.appendChild(row);
      return {
        done(status, detail) {
          counts[status] += 1;
          const mark = status === "pass" ? "PASS" : status === "fail" ? "FAIL" : "SKIP";
          row.textContent = mark + " - " + name + (detail ? " (" + detail + ")" : "");
          row.style.color = status === "pass" ? "#7dd87d" : status === "fail" ? "#ff7d7d" : "#cccccc";
        },
      };
    }
    async function step(name, fn) {
      const row = addRow(name);
      try {
        const res = await fn();
        row.done(res.status, res.detail);
      } catch (err) {
        row.done("fail", String((err && err.message) || err));
      }
    }

    try {
      await step("Video found", async () => ({
        status: "pass",
        detail: isFinite(video.duration) && video.duration ? "duration " + fmtTime(video.duration) : "live stream, no duration",
      }));

      await step("Play / pause (k)", async () => {
        const before = !!video.paused;
        pressKey("k");
        await sleepMs(STEP);
        const flipped = !!video.paused !== before;
        pressKey("k");
        await sleepMs(STEP);
        const restored = !!video.paused === before;
        if (flipped && restored) return { status: "pass" };
        if (flipped) return { status: "fail", detail: "toggled but did not toggle back" };
        return { status: "fail", detail: "play state did not change" };
      });

      await step("Seek forward 10s (l), then restore", async () => {
        const t0 = video.currentTime || 0;
        const dur = isFinite(video.duration) && video.duration ? video.duration : Infinity;
        const expected = Math.max(0, Math.min(10, dur - t0));
        if (expected < 0.5) return { status: "skip", detail: "too close to the end to verify a seek" };
        pressKey("l");
        await sleepMs(STEP);
        const t1 = video.currentTime || 0;
        const advanced = t1 - t0;
        seekBy(video, snap.t - t1);
        await sleepMs(STEP);
        const need = Math.min(3, expected * 0.8);
        if (advanced >= need) return { status: "pass", detail: "+" + advanced.toFixed(1) + "s" };
        return { status: "fail", detail: "playhead moved " + advanced.toFixed(1) + "s" };
      });

      await step("Volume up (ArrowUp), then restore", async () => {
        let v0 = video.volume;
        if (v0 >= 0.999) {
          // Already at maximum: step down first so the up step has room
          // to move. The final restore puts the original volume back.
          pressKey("ArrowDown");
          await sleepMs(250);
          v0 = video.volume;
        }
        pressKey("ArrowUp");
        await sleepMs(350);
        const v1 = video.volume;
        pressKey("ArrowDown");
        await sleepMs(200);
        if (Math.abs(v1 - v0) > 0.001) return { status: "pass", detail: Math.round(v0 * 100) + "% to " + Math.round(v1 * 100) + "%" };
        if (isNetflix) return { status: "skip", detail: "Netflix volume is not readable on the video element - judge by the toast" };
        return { status: "fail", detail: "volume did not change" };
      });

      await step("Speed up (>), then restore", async () => {
        const r0 = video.playbackRate || 1;
        pressKey(">", "Period");
        await sleepMs(350);
        const r1 = video.playbackRate || 1;
        pressKey("<", "Comma");
        await sleepMs(200);
        if (Math.abs(r1 - r0) > 0.01) return { status: "pass", detail: r0 + "x to " + r1 + "x" };
        if (isNetflix) return { status: "skip", detail: "Netflix speed is not readable on the video element - judge by the toast" };
        return { status: "fail", detail: "speed did not change" };
      });

      await step("Mute (m)", async () => {
        if (isNetflix) return { status: "skip", detail: "native Netflix key - a script cannot send it; press m yourself" };
        const m0 = !!video.muted;
        pressKey("m");
        await sleepMs(300);
        const flipped = !!video.muted !== m0;
        pressKey("m");
        await sleepMs(200);
        return flipped ? { status: "pass" } : { status: "fail", detail: "mute state did not change" };
      });

      await step("Fullscreen (f)", async () => ({
        status: "skip",
        detail: isNetflix
          ? "native Netflix key - press f yourself"
          : "browsers require a real key press for fullscreen - press f yourself",
      }));

      await step("Captions (c)", async () => ({
        status: "skip",
        detail: "not observable without disturbing your setting - press c yourself and watch for the toast",
      }));
    } finally {
      // Best-effort restore of anything a step left changed.
      try {
        if (!isNetflix) {
          if (Math.abs((video.playbackRate || 1) - snap.rate) > 0.01) video.playbackRate = snap.rate;
          if (Math.abs(video.volume - snap.vol) > 0.001) video.volume = snap.vol;
          if (!!video.muted !== snap.muted) video.muted = snap.muted;
        }
        const drift = (video.currentTime || 0) - snap.t;
        if (Math.abs(drift) > 2) {
          seekBy(video, -drift);
          await sleepMs(STEP);
        }
        if (!!video.paused !== snap.paused) {
          pressKey("k");
          await sleepMs(300);
        }
      } catch (_) {}
      selfTestRunning = false;
      summary.textContent =
        "Done: " + counts.pass + " passed, " + counts.fail + " failed, " + counts.skip + " manual/skipped. Click or press Esc to close.";
    }
  }

  function findVideo() {
    const videos = Array.from(document.querySelectorAll("video"));
    if (!videos.length) return null;
    const scored = videos
      .map((v) => {
        const r = v.getBoundingClientRect();
        const area = Math.max(0, r.width) * Math.max(0, r.height);
        let score = area;
        if (!v.paused) score += 1e9;
        if (v.readyState >= 2) score += 1e6;
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);
    return scored[0].v;
  }

  let toastEl = null;
  let toastTimer = null;

  function toast(text) {
    try {
      if (!toastEl || !toastEl.isConnected) {
        toastEl = document.createElement("div");
        toastEl.setAttribute("aria-hidden", "true");
        toastEl.style.cssText = [
          "position:fixed",
          "top:12%",
          "left:50%",
          "transform:translateX(-50%)",
          "z-index:2147483647",
          "background:rgba(0,0,0,0.78)",
          "color:#fff",
          "font:500 20px/1.3 system-ui,sans-serif",
          "padding:10px 18px",
          "border-radius:8px",
          "pointer-events:none",
          "opacity:0",
          "transition:opacity 120ms ease",
        ].join(";");
        (document.body || document.documentElement).appendChild(toastEl);
      }
      toastEl.textContent = text;
      toastEl.style.opacity = "1";
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (toastEl) toastEl.style.opacity = "0";
      }, 900);
    } catch (_) {}
  }

  function isTypingTarget(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    const tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select";
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = h ? String(m).padStart(2, "0") : String(m);
    const ss = String(s).padStart(2, "0");
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  // Default actions - direct video element manipulation.
  // Safe on Prime Video. NOT safe on Netflix, whose adapter overrides
  // every one of these (direct currentTime sets crash its player).

  function seekBy(video, delta) {
    if (typeof adapter.seekBy === "function" && adapter.seekBy(video, delta, helpers)) return;
    const dur = isFinite(video.duration) ? video.duration : Infinity;
    const next = Math.min(Math.max(0, video.currentTime + delta), dur);
    try { video.currentTime = next; } catch (_) { return; }
    const sign = delta >= 0 ? "+" : "-";
    toast(`${sign}${Math.abs(delta)}s  -  ${fmtTime(next)}`);
  }

  function seekToFraction(video, frac) {
    if (typeof adapter.seekToFraction === "function" && adapter.seekToFraction(video, frac, helpers)) return;
    if (!isFinite(video.duration) || !video.duration) {
      toast("Seek unavailable until duration is known");
      return;
    }
    video.currentTime = video.duration * frac;
    toast(`${Math.round(frac * 100)}%  -  ${fmtTime(video.currentTime)}`);
  }

  function togglePlay(video) {
    if (typeof adapter.togglePlay === "function" && adapter.togglePlay(video, helpers)) return;
    if (video.paused || video.ended) {
      const p = video.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
      toast("Play");
    } else {
      video.pause();
      toast("Pause");
    }
  }

  function changeVolume(video, delta) {
    if (typeof adapter.changeVolume === "function" && adapter.changeVolume(video, delta, helpers)) return;
    video.volume = Math.min(1, Math.max(0, +(video.volume + delta).toFixed(2)));
    if (video.muted && video.volume > 0) video.muted = false;
    toast(`Volume ${Math.round(video.volume * 100)}%`);
  }

  function toggleMute(video) {
    if (typeof adapter.toggleMute === "function" && adapter.toggleMute(video, helpers)) return;
    video.muted = !video.muted;
    toast(video.muted ? "Muted" : "Unmuted");
  }

  function toggleFullscreen(video) {
    if (typeof adapter.toggleFullscreen === "function" && adapter.toggleFullscreen(video, helpers)) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      toast("Exit fullscreen");
      return;
    }
    const container = adapter.getContainer(video) || video;
    const target = container.requestFullscreen ? container : video;
    if (target && target.requestFullscreen) {
      target.requestFullscreen().catch(() => {
        toast("Fullscreen blocked by player - try its own button");
      });
      toast("Fullscreen");
    }
  }

  function stepSpeed(video, dir) {
    if (typeof adapter.stepSpeed === "function" && adapter.stepSpeed(video, dir, helpers)) return;
    const cur = video.playbackRate || 1;
    let idx = SPEEDS.findIndex((s) => Math.abs(s - cur) < 0.01);
    if (idx === -1) idx = SPEEDS.indexOf(1);
    idx = Math.min(SPEEDS.length - 1, Math.max(0, idx + dir));
    video.playbackRate = SPEEDS[idx];
    toast(`Speed ${SPEEDS[idx]}x`);
  }

  function frameStep(video, dir) {
    if (typeof adapter.frameStep === "function" && adapter.frameStep(video, dir, helpers)) return;
    if (!video.paused) { toast("Pause first for frame step"); return; }
    const next = Math.max(0, video.currentTime + dir * FRAME_SECONDS);
    try { video.currentTime = next; } catch (_) { return; }
    toast(dir >= 0 ? "Frame +1" : "Frame -1");
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.isComposing) return;
    if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;

    // Help works even before a video element exists on the page.
    if (e.key === "?") {
      toggleHelp();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key === "Escape" && helpIsOpen()) {
      toggleHelp();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key === "Escape" && selfTestIsOpen() && !selfTestRunning) {
      closeSelfTest();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if ((e.key === "t" || e.key === "T") && !selfTestRunning) {
      const v = findVideo();
      if (v && typeof adapter.isWatchPage === "function" && !adapter.isWatchPage(v)) return;
      runSelfTest();
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    const video = findVideo();
    if (!video) return;
    if (typeof adapter.isWatchPage === "function" && !adapter.isWatchPage(video)) return;

    const key = e.key;

    // Adapter may decline a key entirely (native player handling wins).
    if (typeof adapter.shouldIntercept === "function" && !adapter.shouldIntercept(key, video)) return;

    let handled = true;

    if (key === "<") {
      stepSpeed(video, -1);
    } else if (key === ">") {
      stepSpeed(video, 1);
    } else if (key === ",") {
      frameStep(video, -1);
    } else if (key === ".") {
      frameStep(video, 1);
    } else {
      switch (key) {
        case "k":
        case "K":
          togglePlay(video);
          break;
        case " ":
          if (e.target && /^(button|a)$/i.test(e.target.tagName || "")) {
            handled = false;
          } else {
            togglePlay(video);
          }
          break;
        case "j":
        case "J":
          seekBy(video, -10);
          break;
        case "l":
        case "L":
          seekBy(video, 10);
          break;
        case "ArrowLeft":
          seekBy(video, -5);
          break;
        case "ArrowRight":
          seekBy(video, 5);
          break;
        case "ArrowUp":
          changeVolume(video, 0.05);
          break;
        case "ArrowDown":
          changeVolume(video, -0.05);
          break;
        case "f":
        case "F":
          toggleFullscreen(video);
          break;
        case "m":
        case "M":
          toggleMute(video);
          break;
        case "c":
        case "C": {
          let ok = false;
          try { ok = adapter.toggleCaptions(video, helpers) === true; } catch (_) { ok = false; }
          if (!ok) toast("Captions: no control found on this player");
          break;
        }
        case "Home":
          seekToFraction(video, 0);
          break;
        case "End":
          seekToFraction(video, 0.999);
          break;
        default:
          if (/^[0-9]$/.test(key)) {
            seekToFraction(video, Number(key) / 10);
          } else {
            handled = false;
          }
          break;
      }
    }

    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  window.addEventListener("keydown", onKeyDown, true);

  window.YTKeys = {
    registerAdapter(next) {
      adapter = Object.assign({}, adapter, next || {});
      console.info(`[YT Keys] adapter active: ${adapter.name}`);
    },
    findVideo,
    toast,
    fmtTime,
    toggleHelp,
    helpIsOpen,
    runSelfTest,
    selfTestIsOpen,
    _adapter: () => adapter,
  };
})();
