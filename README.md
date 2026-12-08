# YT Keys for Streaming

YouTube-style keyboard shortcuts for Netflix and Prime Video in Firefox.

Press `j` to go back 10 seconds on Netflix, the way you already do on YouTube. Same muscle memory, both services.

## Shortcuts

| Key | Action |
| --- | --- |
| `k` or `Space` | Play / pause |
| `j` | Back 10 seconds |
| `l` | Forward 10 seconds |
| `Left arrow` | Back 5 seconds |
| `Right arrow` | Forward 5 seconds |
| `Up arrow` | Volume up |
| `Down arrow` | Volume down |
| `f` | Fullscreen on / off |
| `m` | Mute on / off |
| `c` | Captions on / off (best effort - see Notes) |
| `0` to `9` | Seek to 0% to 90% |
| `Home` | Seek to start |
| `End` | Seek to near the end |
| `,` / `.` | Frame step back / forward while paused |
| `<` / `>` (Shift + , / .) | Playback speed down / up |
| `?` (Shift + /) | Show / hide the shortcuts help overlay |
| `t` | Run the self-test on this page (Layer 3 below) |

A small on-screen toast confirms each action, like YouTube does.

Shortcuts are ignored while you are typing in a search box or form field, and browser shortcuts with Ctrl, Cmd, or Alt are never touched.

## Install in Firefox (temporary, for testing)

1. Open Firefox and go to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on**
3. Select the `manifest.json` file in this folder
4. Open a Netflix or Prime Video title, start playback, and try `j`, `l`, `k`, `f`

A temporary add-on stays installed until Firefox restarts. That is normal for this stage.

## Install permanently

Packaging and signing through Mozilla Add-ons (AMO) is the permanent route. Until then, you can also:

1. Run `bash package.sh` to build `dist/yt-keys-for-streaming.zip`
2. Submit that zip for signing at addons.mozilla.org, or keep using the temporary load above

## Testing - three layers

No single test setup can prove everything about a streaming extension, so the suite is layered. `./run_tests.sh` runs the offline layers; `./run_tests.sh --all` adds the Firefox layer.

**Layer 1 - unit tests** (`tests/unit/`, plain Node, no dependencies): the real extension scripts load into a mocked Document Object Model (DOM). The Prime path is driven against a mock video element; the Netflix bridge is driven against a mock of the Netflix player API (Application Programming Interface) that records every call; the Netflix adapter is driven against a simulated bridge. 45 tests cover every control, the typing and modifier guards, the `f`/`m` native passthrough, and an F7375 regression test proving the Netflix code paths never write to the video element.

**Layer 2 - Firefox integration tests** (`tests/integration/`): a real headless Firefox, driven by geckodriver over the WebDriver protocol, loads a test build of the extension (identical code, matches rewritten to `127.0.0.1` - match patterns cannot contain a port, so the port is omitted) against two local fixture pages. The Prime fixture uses a real video generated in-page with MediaRecorder, because Firefox content scripts see page elements through Xray vision and page-defined property shadowing is invisible to them. The Netflix fixture mocks the player API in the page world, mirroring state onto the video element the way the real Cadmium player does, so the real bridge code runs end to end. Needs Firefox and geckodriver (`brew install geckodriver` on macOS; `FIREFOX_BINARY` and `GECKODRIVER` env vars override discovery). 14 tests.

**Layer 3 - live self-test** (built into the extension): press `t` on a real Netflix or Prime watch page (or the button in the `?` help overlay). It presses the extension's own keys, watches the video element, reports PASS / FAIL / SKIP per control, and restores your position, volume, speed, and play state, spacing Netflix steps 700ms apart to stay clear of its anti-skip protection. Fullscreen and Netflix mute are reported as manual checks - browsers require a real user gesture for fullscreen, and Netflix's mute is a native key a script cannot send. This is the only layer that proves anything against the real, logged-in Netflix player.

What no layer can do: automated playback against live netflix.com. Widevine DRM (Digital Rights Management), the login requirement, and Netflix's automation detection make that unreliable by design - Layer 3 exists precisely to cover that last mile manually-but-systematically.

## v0.3.0 - automated testing (all three layers)

Adds the three-layer test suite described above, the in-extension self-test (`t`), and two fixes the tests surfaced: the self-test seek check now scales to short clips instead of demanding a full 3-second advance, and the integration fixtures document the Xray and match-pattern-port gotchas. No behavior change to the shortcuts themselves since v0.2.1 - which still awaits a live retest of `f`, `c`, and `?` on Netflix.

## v0.2.1 - Netflix fullscreen, captions, and help fixes

Three fixes from live Netflix testing:
- Fullscreen `f`: v0.2 intercepted the key and hunted for a control-bar button that is often not rendered yet, so it failed. But `f` is a native Netflix shortcut, as is `m` for mute. The extension now never intercepts `f` or `m` on Netflix - Netflix handles them itself, reliably.
- Captions `c`: now toggled through the Netflix player API in the bridge (timed-text track get/set, remembering the last track to restore it), with a fallback that wakes the control bar, polls for the subtitle button, opens its menu, and clicks the opposite of the current selection.
- Help `?`: this was listed in no shipped code - pressing `?` (Shift + /) now opens an overlay listing every shortcut, on both Netflix and Prime Video. `?` again, Esc, or a click closes it.

## v0.2.0 - Netflix F7375 fix

v0.1 set `video.currentTime` directly for seeks. On Netflix that crashes playback with error F7375 (the Firefox form of Netflix error M7375): its Cadmium player treats external manipulation of the video element as corruption, and Netflix also blocks rapid external time skips as an anti-scraping protection. It also broke Netflix's own arrow keys, because v0.1 blocked them and replaced them with the crashing seek.

v0.2 routes every Netflix action through Netflix's own player API (`netflix.appContext...videoPlayer`, times in milliseconds, `player.seek()` and friends). A small bridge script (`src/netflix-bridge.js`) runs in the page world where that API lives, and the content script talks to it with `postMessage`. Fullscreen and captions click Netflix's own buttons. If the bridge is not ready, the arrow keys are left completely alone so Netflix handles them natively. Prime Video keeps the direct video element approach, which its player tolerates.

## Notes and limitations

- Glossary: AMO - Add-ons Mozilla.org, Mozilla's extension store and signing service. SPA - Single Page Application.
- Netflix and Prime Video change their player markup from time to time. Seeking, play/pause, volume, mute, speed, and fullscreen work directly on the video element and are stable. Captions are best effort: the extension first tries the video element text tracks, then tries to open the player's subtitle menu. If a service changes its control bar, `c` may show a "no control found" toast - the other keys are unaffected.
- Netflix activation is limited to `/watch/` pages so hover previews on browse pages do not trigger shortcuts.
- No data is collected, no network calls are made, and permissions are limited to Netflix, Prime Video, and Amazon video pages listed in `manifest.json`.

## Project layout

```
manifest.json         Firefox WebExtension manifest (MV3)
src/shared.js         Core: video finder, keyboard handler, toast, generic actions, help, self-test
src/netflix.js        Netflix adapter: bridge link, native f/m passthrough, captions fallback
src/netflix-bridge.js Page-world bridge to the Netflix player API (seek, volume, speed, captions)
src/prime.js          Prime Video adapter: player container, captions, watch-page check
icons/                Extension icons
tests/smoke.js        Node smoke test: syntax, manifest, and code-shape sanity
tests/unit/           Layer 1: behavioral unit tests (mocked DOM and player)
tests/integration/    Layer 2: real Firefox + geckodriver against fixture pages
run_tests.sh          Runs smoke + Layer 1; --all adds Layer 2
package.sh            Builds dist/yt-keys-FIREFOX-LOAD-THIS.zip
```

## Development

Run the offline tests (smoke + Layer 1 unit tests):

```
./run_tests.sh
```

Add `--all` to include the Layer 2 Firefox integration tests. Layer 3 is the self-test inside the extension - press `t` on a watch page.

Debug in the console on a watch page: `YTKeys.findVideo()` returns the active video element, `YTKeys.toast("hi")` tests the overlay, and `YTKeys.runSelfTest()` starts the self-test.

## License

MIT - see LICENSE.
