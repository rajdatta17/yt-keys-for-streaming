/*
 * YT Keys for Streaming - Prime Video adapter
 *
 * Prime Video specifics:
 * - Watch URLs live on primevideo.com and on amazon.* /gp/video and
 *   /detail paths. isWatchPage() limits us to playback pages.
 * - The player container is the web player wrapper (fallback chain below).
 * - Captions: same two-step strategy as Netflix (textTracks first,
 *   then the subtitles button in the Prime control bar).
 */
(function () {
  "use strict";
  if (!window.YTKeys) return;

  function getContainer(video) {
    return (
      document.querySelector(".webPlayerContainer") ||
      document.querySelector("#dv-web-player") ||
      document.querySelector(".rendererContainer") ||
      document.querySelector('[class*="webPlayer"]') ||
      (video && video.closest("div")) ||
      video
    );
  }

  function toggleCaptions(video) {
    try {
      const tracks = video && video.textTracks ? Array.from(video.textTracks) : [];
      const showing = tracks.find((t) => t.mode === "showing");
      if (showing) {
        showing.mode = "hidden";
        window.YTKeys.toast("Captions off");
        return true;
      }
      const captionTrack = tracks.find(
        (t) => t.kind === "subtitles" || t.kind === "captions"
      );
      if (captionTrack) {
        captionTrack.mode = "showing";
        window.YTKeys.toast(`Captions on${captionTrack.label ? ` - ${captionTrack.label}` : ""}`);
        return true;
      }
    } catch (_) {
      // Fall through to the button route.
    }

    const selectors = [
      'button[aria-label*="Subtitle" i]',
      'button[aria-label*="Caption" i]',
      'button[aria-label*="Subtitles" i]',
      '[class*="subtitlesButton"]',
      '[class*="captionsButton"]',
    ];
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn) {
        btn.click();
        window.YTKeys.toast("Captions menu - pick a track");
        return true;
      }
    }
    return false;
  }

  function isWatchPage() {
    const p = location.pathname || "";
    const h = location.hostname || "";
    if (h.includes("primevideo.com")) {
      return /\/(detail|watch|player)/i.test(p) || !!document.querySelector("video");
    }
    // amazon.* video playback paths
    return /\/gp\/video\/(detail|playback)/i.test(p) || /\/video\/detail\//i.test(p);
  }

  window.YTKeys.registerAdapter({
    name: "primevideo",
    getContainer,
    toggleCaptions,
    isWatchPage,
  });
})();
