# Launch posts - YT Keys for Streaming

Drafted 2026-12-04 for Raj's review. Nothing is posted until Raj says go.
AMO listing: https://addons.mozilla.org/en-US/firefox/addon/yt-keys-for-streaming/

---

## 1. Reddit - r/firefox

Before posting: check the subreddit's current self-promotion rules and use
the flair they ask developer posts to use. Post as Raj himself, from his own
account.

**Title:**
I kept pressing k on Netflix and nothing happened - so I built a Firefox add-on for that

**Body:**
Full disclosure: this is my own add-on. It's free, and it collects no data.

I watch a lot of YouTube, so the shortcuts live in my fingers - k to pause,
j back 10 seconds, l forward. Then I switch to Netflix or Prime Video and my
hands do it anyway.. and nothing happens. Or worse, something random does.

So I built YT Keys for Streaming. It gives Netflix and Prime Video the
YouTube shortcut set in Firefox: k / Space for play-pause, j and l for 10
seconds back and forward, arrow keys for 5-second steps and volume, f for
fullscreen, m for mute, c for captions, 0-9 to jump through the video, and
< and > for playback speed. Two extras I ended up liking: press ? and the
full list shows on screen, and press t and it runs a self-test - it pokes
each control, reports pass or fail, then puts your place, volume and speed
back where they were.

One technical bit, in case it saves someone else an evening: on Netflix you
can't just set video.currentTime. Their player (Cadmium) throws error F7375
and dies. The add-on talks to Netflix's own player API through a small
bridge script instead. Prime Video is fine with direct control, so it just
does that.

It's here: https://addons.mozilla.org/en-US/firefox/addon/yt-keys-for-streaming/

Feedback very welcome - especially if a shortcut misbehaves on some player
variant I haven't hit. And if it earns it, a rating helps other people find
it.

---

## 2. Hacker News - Show HN

Post via news.ycombinator.com/submit, logged in as Raj. Weekday mornings US
time tend to do best. The GitHub link line is bracketed - add it once the
repo push lands, or post without it.

**Title:**
Show HN: YT Keys for Streaming - YouTube keyboard shortcuts for Netflix and Prime Video

**Text:**
I built a small Firefox add-on that brings the YouTube keyboard shortcuts
(k, j, l, f, m, c, 0-9, frame stepping with , and ., speed with < and >) to
Netflix and Prime Video watch pages.

The interesting problem was Netflix. Writing to the <video> element
directly (video.currentTime = ...) crashes Netflix's Cadmium player with
error F7375 - a known dead end that several shortcut extensions have hit.
The working route is Netflix's own player API: a script injected into the
page world reaches the player through
netflix.appContext.state.playerApp.getAPI().videoPlayer, gets the session
player, and calls player.seek(ms) and friends. The content script and the
page-world bridge talk over window.postMessage with request ids. Prime
Video tolerates direct element manipulation, so the Prime adapter is much
simpler.

Two design choices worth mentioning:

- Everything is verified against what the player reports back. The built-in
  self-test (press t) sends the add-on's own key events, observes the
  player, reports PASS / FAIL / SKIP per control, and restores position,
  volume, speed and play state afterward. Fullscreen and Netflix mute are
  SKIP by design: fullscreen needs a real user gesture, and Netflix's mute
  is a native key a script cannot synthesize.
- No data collection, no network calls, no remote code. The manifest
  declares data_collection_permissions: none, and the source is plain
  readable JavaScript with no build step.

Testing was three layers: unit tests running the real content scripts
against a fake DOM (Document Object Model) and a mocked Netflix player API,
including regression tests that the Netflix paths never write to the video
element; integration tests in real headless Firefox via WebDriver against
local fixture pages; and the live self-test above.

Install: https://addons.mozilla.org/en-US/firefox/addon/yt-keys-for-streaming/
[Source: add the GitHub repo link here once the push lands.]

Happy to answer questions about the Netflix player API - it is undocumented
and a bit of a maze.
