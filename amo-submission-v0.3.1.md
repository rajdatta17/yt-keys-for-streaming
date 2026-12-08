# AMO submission pack - YT Keys for Streaming v0.3.1

Prepared 2026-11-19. The extension source lives in this folder; the submission
zip is `dist/yt-keys-for-streaming-v0.3.1-amo.zip` (built from this folder with
`bash package.sh`, then copied under the v0.3.1 name).

## What changed for v0.3.1 (AMO readiness only, no shortcut behavior change)

- `manifest.json`: version 0.3.0 to 0.3.1.
- Added `browser_specific_settings.gecko.data_collection_permissions` with
  `"required": ["none"]`. This is required for every new AMO submission since
  November 3, 2025, and it is the honest declaration: the extension collects
  and transmits nothing. Verified by grep: no `fetch(`, `XMLHttpRequest`,
  `WebSocket`, or `sendBeacon` anywhere in `src/`.
- Raised `strict_min_version` from 109.0 to 140, because the
  `data_collection_permissions` key is only supported from Firefox 140 onward.
  Current Firefox is 160, so this costs nothing in practice.
- `tests/smoke.js`: the hardcoded version check updated from 0.3.0 to 0.3.1.
- Verification after the change: `./run_tests.sh` passes clean - smoke plus
  Layer 1 unit tests 45 passed, 0 failed. Layer 2 needs geckodriver on the
  Mac (`brew install geckodriver`), still not installed; Layer 3 is the live
  self-test (`t` key) on a real watch page.

## What to do on addons.mozilla.org (Raj's part - account sign-in)

1. Create a Mozilla account (or sign in) at addons.mozilla.org and set a
   display name on the developer profile.
2. Add-ons Developer Hub - Submit a New Add-on.
3. Choose "On this site" (the public, listed route).
4. Upload `dist/yt-keys-for-streaming-v0.3.1-amo.zip`.
5. Select compatible platforms: Firefox desktop.
6. Source code question: answer No. The code is plain, readable JavaScript,
   not minified or bundled, so the reviewer reads exactly what ships.
7. Describe Add-on page: use the listing text below. License: MIT (already
   in the package). No privacy policy is needed, since the extension sends no
   data anywhere - that matches the `["none"]` declaration.
8. Paste the reviewer notes below.
9. Submit Version. Signing is often done within about a day, longer if a
   manual review is triggered. Future releases upload from the same add-on
   page with a higher version number, never as a new submission.

Cautions: the store name and URL slug are first come, first served, so
"YT Keys for Streaming" may need a variant if someone has it. Never change
the add-on ID (`yt-keys-for-streaming@rajdatta17`) - it is the extension's
identity across all updates.

## Listing text (paste into the Describe Add-on page)

Name: YT Keys for Streaming

Summary: YouTube-style keyboard shortcuts (j, k, l, f, m, c, 0-9 and more)
for Netflix and Prime Video in Firefox.

Description:
Press j to go back 10 seconds on Netflix, the way you already do on YouTube.
Same muscle memory, both services.

Shortcuts:
- k or Space: play / pause
- j / l: back / forward 10 seconds
- Left / Right arrows: back / forward 5 seconds
- Up / Down arrows: volume up / down
- f: fullscreen on / off
- m: mute on / off
- c: captions on / off
- 0 to 9: seek to 0% to 90%
- Home / End: seek to start / near the end
- , / .: frame step back / forward while paused
- < / >: playback speed down / up
- ?: show the shortcuts help overlay
- t: run the built-in self-test on the current watch page

A small on-screen toast confirms each action, like YouTube does. Shortcuts
are ignored while you are typing in a search box or form field, and browser
shortcuts with Ctrl, Cmd, or Alt are never touched.

On Netflix, playback actions go through Netflix's own player API, never by
writing directly to the video element. Press t on any watch page to run the
built-in self-test, which checks each control against the live player and
restores your position, volume, speed, and play state afterward.

Categories: pick up to 2, for example "Photos, Music and Videos" and
"Appearance" (or the closest current equivalents AMO offers).

License: MIT. Support: use the email or site Raj puts on the developer
profile.

## Reviewer notes (paste into the reviewer-notes field)

Content scripts run only on Netflix and Prime Video watch pages. On Netflix
all playback actions go through Netflix's own player API via a page-world
bridge (src/netflix-bridge.js); the extension never assigns video.currentTime,
video.volume, or video.playbackRate on Netflix. No network calls, no data
collection, no remote code: the manifest declares
data_collection_permissions required ["none"], and the code is plain,
readable JavaScript with no build step. A built-in self-test (press t on a
watch page) exercises each control against the live player.
