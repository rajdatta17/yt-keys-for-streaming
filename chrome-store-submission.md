# Chrome Web Store submission pack - YT Keys for Streaming

Prepared 2026-12-06. Everything below is paste-ready for the Developer
Dashboard at chrome.google.com/webstore/devconsole. Flow: "New item" ->
upload the zip -> Store listing tab -> Privacy practices tab -> Distribution
tab (Public, all regions) -> Submit for review.

## Upload file

`yt-keys-for-streaming-v0.3.2-chrome.zip` (already in Downloads on the Mac;
rebuilt 2026-12-06 from the exact source that passed the automated Chrome
test suite 14/14 and Raj's manual Brave test). Version 0.3.2, same number
as the Firefox build. Note: the Firefox store still serves v0.3.1;
uploading 0.3.2 there remains a separate open decision.

## Store listing tab

Name: YT Keys for Streaming (filled in from the package)

Summary (paste):
YouTube-style keyboard shortcuts (j, k, l, f, m, c, 0-9 and more) for Netflix and Prime Video in Chrome.

Category: Entertainment
Language: English

Detailed description (paste):
Watch Netflix and Prime Video with the keyboard, the way you already do on
YouTube.

If you have ever pressed k on Netflix and expected the video to pause, or hit
j to jump back 10 seconds and found yourself hunting for the mouse instead,
this add-on is for you. YT Keys for Streaming brings the YouTube shortcut set
to Netflix and Prime Video watch pages in Chrome, so your muscle memory
works everywhere.

Shortcuts:
- k or Space: play / pause
- j: back 10 seconds
- l: forward 10 seconds
- Left / Right arrows: back / forward 5 seconds
- Up / Down arrows: volume up / down
- f: fullscreen
- m: mute
- c: captions / subtitles on or off (Netflix)
- 0-9: jump to 0% to 90% of the video
- Home / End: start / end
- , and . (comma and period): frame back / forward while paused
- < and > (Shift+, and Shift+.): slower / faster playback
- ?: show the on-screen shortcut list
- t: run the built-in self-test

How it works on Netflix: every seek and playback action goes through
Netflix's own player API, the same calls the Netflix player itself uses.
That matters, because changing the video element directly makes Netflix's
player fail (error F7375), so this add-on talks to the player instead. On
Prime Video it controls the player directly.

Press ? on any watch page for the full shortcut list. Press t to run a
self-test that checks each control against the live player, reports pass or
fail, and restores your position, volume, speed, and play state when it
finishes.

Privacy: the extension runs only on Netflix and Prime Video watch pages. It
collects no data, makes no network requests, and has no analytics or
tracking of any kind.

Good to know: shortcuts stay out of your way while you type in search boxes
or other text fields, and browser shortcuts with Ctrl, Cmd, or Alt are never
touched. Space keeps its native button behavior when a button has focus. On
Netflix, f and m remain Netflix's own native fullscreen and mute keys.

Screenshots (in chrome-store-assets/, already resized to 1280x800; upload
in this order):
1. screenshot-1-help-overlay.png
2. screenshot-2-seek-toast.png
3. screenshot-3-self-test.png
4. screenshot-4-netflix-help.png

Small promo tile (optional): promo-tile-440x280.png
Store icon: comes from the package (128px icon is in the manifest).

## Privacy practices tab

Single purpose (paste):
YT Keys for Streaming has one purpose: it adds YouTube-style keyboard
shortcuts (play/pause, seek, volume, captions, playback speed, and related
controls) to Netflix and Prime Video watch pages. It does nothing else.

Host permission justification (paste, if/when the dashboard asks):
The extension's content scripts run only on Netflix (netflix.com) and Prime
Video (primevideo.com and the amazon storefront domains where Prime Video
plays) pages, because those are the two services whose video players the
shortcuts control. The scripts activate only on watch pages, read no page
content beyond locating the video player, and send nothing anywhere. No
other sites are accessed.

Remote code: select "No, I am not using remote code." All JavaScript is
inside the submitted package; nothing is fetched or evaluated at runtime.

Data collection: check NONE of the data-type boxes. The extension collects
no user data of any kind - no analytics, no network requests, no storage of
user information. Then tick all three certification statements (not selling
or transferring user data; not using data for purposes unrelated to the
single purpose; not using data for creditworthiness or lending) - all three
are true.

Privacy policy URL: leave blank. It is not required when no user data is
collected. If the dashboard insists on one, tell Muse and a one-page policy
will be hosted and linked.

## Distribution tab

Visibility: Public. Regions: all (default). Pricing: free (the store has
no paid tier).

## After submitting

Review typically takes a few days and can stretch to a few weeks. The most
likely reviewer question is the host-permission one, which the justification
above already answers. If a rejection or clarification email arrives, send
it to Muse before replying - the fix, if any, is usually a wording or
match-pattern tweak, not a rewrite.
