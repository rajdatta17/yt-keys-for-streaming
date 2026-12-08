"use strict";
/*
 * Layer 1 test harness: a minimal fake DOM (Document Object Model) that is
 * just complete enough to load the real extension scripts in a Node vm
 * (virtual machine) context and drive them with synthetic key events.
 * No external dependencies - runs with plain `node tests/unit/run.js`.
 */
const vm = require("vm");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");

class FakeClassList {
  constructor() { this.set = new Set(); }
  add() { for (const c of arguments) this.set.add(c); }
  remove() { for (const c of arguments) this.set.delete(c); }
  contains(c) { return this.set.has(c); }
}

class FakeElement {
  constructor(tag, doc) {
    this.tagName = String(tag || "div").toUpperCase();
    this.ownerDocument = doc || null;
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.classList = new FakeClassList();
    this.attributes = {};
    this._listeners = {};
    this._text = "";
    this._html = "";
    this.isConnected = true;
    this.isContentEditable = false;
    this.rect = { width: 800, height: 450, top: 0, left: 0, right: 800, bottom: 450 };
    this._stubQueries = {};
    this.clicked = 0;
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); }
  appendChild(child) { this.children.push(child); child.parentNode = this; return child; }
  remove() {
    this.removed = true;
    this.isConnected = false;
    if (this.parentNode) {
      const i = this.parentNode.children.indexOf(this);
      if (i >= 0) this.parentNode.children.splice(i, 1);
    }
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  removeEventListener() {}
  dispatchEvent(ev) {
    const list = (this._listeners[ev.type] || []).slice();
    for (const fn of list) fn(ev);
    return true;
  }
  getBoundingClientRect() { return this.rect; }
  closest() { return this._closestResult !== undefined ? this._closestResult : null; }
  querySelector(sel) {
    if (!(sel in this._stubQueries)) this._stubQueries[sel] = new FakeElement("div", this.ownerDocument);
    return this._stubQueries[sel];
  }
  querySelectorAll() { return []; }
  click() { this.clicked += 1; }
  requestFullscreen() { this.fullscreenRequested = true; return Promise.resolve(); }
}

class FakeVideo extends FakeElement {
  constructor(doc) {
    super("video", doc);
    this.currentTime = 0;
    this.duration = 600;
    this.paused = true;
    this.ended = false;
    this.volume = 0.5;
    this.muted = false;
    this.playbackRate = 1;
    this.readyState = 4;
    this.videoWidth = 1920;
    this.videoHeight = 1080;
    this.textTracks = [];
  }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
}

class FakeDocument {
  constructor() {
    this.body = new FakeElement("body", this);
    this.head = new FakeElement("head", this);
    this.documentElement = new FakeElement("html", this);
    this.activeElement = this.body;
    this.fullscreenElement = null;
    this.videos = [];
    this._listeners = {};
    this._queryMap = {};
  }
  createElement(tag) {
    if (String(tag).toLowerCase() === "video") return new FakeVideo(this);
    return new FakeElement(tag, this);
  }
  querySelectorAll(sel) {
    if (sel === "video") return this.videos.slice();
    return [];
  }
  querySelector(sel) {
    if (sel === "video") return this.videos[0] || null;
    return sel in this._queryMap ? this._queryMap[sel] : null;
  }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  removeEventListener() {}
  dispatchEvent(ev) {
    const list = (this._listeners[ev.type] || []).slice();
    for (const fn of list) fn(ev);
    return true;
  }
}

/*
 * Build an isolated environment, load real extension scripts into it, and
 * return handles for driving keys and page messages.
 * opts: { url, videoProps, browser, netflix, target }
 */
function makeEnv(opts) {
  opts = opts || {};
  const url = new URL(opts.url || "https://www.primevideo.com/detail/test");
  const document = new FakeDocument();
  const video = new FakeVideo(document);
  Object.assign(video, opts.videoProps || {});
  document.videos = [video];

  const winListeners = {};
  const posted = [];

  const windowObj = {
    location: {
      href: url.href,
      origin: url.origin,
      hostname: url.hostname,
      pathname: url.pathname,
    },
    navigator: { userAgent: "yt-keys-unit-test" },
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) {
      const list = (winListeners[ev.type] || []).slice();
      for (const fn of list) fn(ev);
      return true;
    },
    postMessage(data, origin) { posted.push({ data: data, origin: origin }); },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    setInterval: function () {
      const id = setInterval.apply(null, arguments);
      if (id && typeof id.unref === "function") id.unref();
      return id;
    },
    clearInterval: clearInterval,
    console: console,
    MouseEvent: class {
      constructor(type, init) { this.type = type; Object.assign(this, init || {}); }
    },
    KeyboardEvent: class {
      constructor(type, init) {
        this.type = type;
        init = init || {};
        this.key = init.key || "";
        this.code = init.code || "";
        this.shiftKey = !!init.shiftKey;
        this.ctrlKey = !!init.ctrlKey;
        this.metaKey = !!init.metaKey;
        this.altKey = !!init.altKey;
        this.target = null;
        this.defaultPrevented = false;
      }
      preventDefault() { this.defaultPrevented = true; }
      stopPropagation() {}
      stopImmediatePropagation() {}
    },
    MutationObserver: class { observe() {} disconnect() {} },
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;
  if (opts.netflix) windowObj.netflix = opts.netflix;

  const sandbox = {
    window: windowObj,
    document: document,
    location: windowObj.location,
    navigator: windowObj.navigator,
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    setInterval: windowObj.setInterval,
    clearInterval: clearInterval,
    MouseEvent: windowObj.MouseEvent,
    KeyboardEvent: windowObj.KeyboardEvent,
    MutationObserver: windowObj.MutationObserver,
  };
  if (opts.browser) sandbox.browser = opts.browser;
  vm.createContext(sandbox);

  function load(rel) {
    const code = fs.readFileSync(path.join(ROOT, rel), "utf8");
    vm.runInContext(code, sandbox, { filename: rel });
  }

  function key(keyVal, init) {
    init = init || {};
    const ev = {
      key: keyVal,
      code: init.code || "",
      shiftKey: !!init.shiftKey,
      ctrlKey: !!init.ctrlKey,
      metaKey: !!init.metaKey,
      altKey: !!init.altKey,
      repeat: !!init.repeat,
      target: init.target || document.body,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
      stopImmediatePropagation() { this.immediateStopped = true; },
    };
    const list = (winListeners.keydown || []).slice();
    for (const fn of list) fn(ev);
    return ev;
  }

  function message(data, origin) {
    const ev = { data: data, origin: origin || url.origin, source: windowObj };
    const list = (winListeners.message || []).slice();
    for (const fn of list) fn(ev);
    return ev;
  }

  return {
    sandbox: sandbox,
    window: windowObj,
    document: document,
    video: video,
    posted: posted,
    winListeners: winListeners,
    load: load,
    key: key,
    message: message,
  };
}

/* Tiny assertion helpers shared by the suites. */
function approx(a, b, eps) { return Math.abs(a - b) <= (eps == null ? 0.001 : eps); }

module.exports = { makeEnv: makeEnv, approx: approx, FakeElement: FakeElement, ROOT: ROOT };
