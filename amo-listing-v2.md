# AMO listing v2 - enhanced description and screenshots

Prepared 2026-12-04, at Raj's go. Replaces the v0.3.1 listing description and
adds the four screenshots in `amo-assets/`. No version change: this is a
listing-only edit on the live v0.3.1.

## Description (paste into the Describe Add-on page, replacing the old text)

Watch Netflix and Prime Video with the keyboard, the way you already do on
YouTube.

If you have ever pressed k on Netflix and expected the video to pause, or hit
j to jump back 10 seconds and found yourself hunting for the mouse instead,
this add-on is for you. YT Keys for Streaming brings the YouTube shortcut set
to Netflix and Prime Video watch pages in Firefox, so your muscle memory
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

Privacy: the add-on runs only on Netflix and Prime Video watch pages. It
collects no data, makes no network requests, and has no analytics or
tracking of any kind.

Good to know: shortcuts stay out of your way while you type in search boxes
or other text fields, and browser shortcuts with Ctrl, Cmd, or Alt are never
touched. Space keeps its native button behavior when a button has focus. On
Netflix, f and m remain Netflix's own native fullscreen and mute keys.

## Screenshots (upload in this order, with these captions)

1. `amo-assets/screenshot-1-help-overlay.png`
   Caption: Press ? on any watch page for the full shortcut list
2. `amo-assets/screenshot-2-seek-toast.png`
   Caption: Every action gets on-screen feedback - here, l skips forward 10 seconds
3. `amo-assets/screenshot-3-self-test.png`
   Caption: Press t to run the built-in self-test against the live player
4. `amo-assets/screenshot-4-netflix-help.png`
   Caption: The same shortcuts on Netflix, driven through Netflix's own player API

Screenshot honesty note: captures were taken with the extension running in a
real Firefox against local test pages (an automated browser cannot play the
real Netflix or Prime Video sites), so the video behind the overlay is a
plain test clip. The extension UI shown is the real thing.
