// The session (src/meridian.js, 0.18.0): a visible page tells the host it is
// in use, at once on becoming visible and then when the host's answer says,
// and nothing while hidden; on the host's marked 401 a page on its own leaves
// for sign-in, and a framed page keeps what it shows and stops. Fake timers
// and a fake host throughout.

import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { read } from "./helpers.mjs";

const SOURCE = read("src/meridian.js");
const KIT = "https://plugin.example/.meridian/ui/0.18.0/";
const TOUCH = "https://plugin.example/.meridian/touch";
const SETTINGS = { disableJavaScriptFileLoading: true, disableCSSFileLoading: true, disableIframePageLoading: true, handleDisabledFileLoadingAsSuccess: true };

const ok = (ms) => new Response(JSON.stringify({ again_in_ms: ms }), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const ended = () => new Response(JSON.stringify({ error: "not signed in" }), { status: 401, headers: { "Meridian-Session-Ended": "true", "Cache-Control": "no-store" } });
const status = (code, headers = {}) => new Response("", { status: code, headers });

/** A page with the kit's script run in it: its clock, its visibility, the
 * host's answers and where it navigates are the test's. `answer` gives the
 * host's response to each touch, in turn (a function, or a Response). */
function page({ framed = false, visible = true, answer = () => ok(300000), url = "https://plugin.example/positions?tab=open" } = {}) {
  const win = new Window({ url, settings: SETTINGS });
  Object.defineProperty(win, "parent", { value: framed ? {} : win, configurable: true });
  Object.defineProperty(win.document, "currentScript", {
    value: { src: `${KIT}meridian.js`, hasAttribute: (n) => n === "data-no-components" },
    configurable: true,
  });
  let state = visible ? "visible" : "hidden";
  Object.defineProperty(win.document, "visibilityState", { get: () => state, configurable: true });

  // A clock the test moves.
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  win.setTimeout = (fn, ms) => { const id = nextId++; timers.set(id, { at: now + ms, fn }); return id; };
  win.clearTimeout = (id) => { timers.delete(id); };

  const sent = [];
  win.fetch = (url, init) => {
    sent.push({ url: String(url), at: now, ...init });
    const r = typeof answer === "function" ? answer(sent.length) : answer;
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  };
  const left = [];
  Object.defineProperty(win.location, "replace", { value: (to) => left.push(String(to)), configurable: true });
  const heard = [];
  win.addEventListener("om-session-ended", (e) => heard.push(e.detail));

  new Function("window", SOURCE)(win);

  const flush = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); };
  /** Move the clock by `ms`, firing every timer due, in order. */
  async function pass(ms) {
    const until = now + ms;
    await flush();
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn();
      await flush();
    }
    now = until;
  }
  async function show(on) {
    state = on ? "visible" : "hidden";
    win.document.dispatchEvent(new win.Event("visibilitychange"));
    await flush();
  }
  return { win, sent, left, heard, pass, show, flush, pending: () => timers.size };
}

test("a visible page touches at once, as a POST with no body to the host's route beside the kit, same-origin, never cached", async () => {
  const p = page();
  await p.flush();
  assert.equal(p.sent.length, 1);
  const [t] = p.sent;
  assert.equal(t.url, TOUCH);
  assert.equal(t.method, "POST");
  assert.equal(t.body, undefined);
  assert.equal(t.credentials, "same-origin");
  assert.equal(t.cache, "no-store");
});

test("then it follows the host's answer, not an interval of its own", async () => {
  const intervals = [300000, 120000, 45000];
  const p = page({ answer: (n) => ok(intervals[Math.min(n - 1, intervals.length - 1)]) });
  await p.pass(299999);
  assert.equal(p.sent.length, 1, "nothing before the answered interval");
  await p.pass(1);
  assert.equal(p.sent.length, 2);
  assert.equal(p.sent[1].at, 300000);
  await p.pass(120000);
  assert.equal(p.sent.length, 3);
  assert.equal(p.sent[2].at, 420000);
  await p.pass(45000 * 3);
  assert.deepEqual(p.sent.slice(3).map((s) => s.at), [465000, 510000, 555000]);
});

test("a hidden page sends nothing, and sends at once on becoming visible", async () => {
  const p = page({ visible: false });
  await p.pass(3600000);
  assert.equal(p.sent.length, 0, "hidden from the start: nothing");
  await p.show(true);
  assert.equal(p.sent.length, 1, "at once on becoming visible");
  assert.equal(p.sent[0].at, 3600000);
  await p.show(false);
  assert.equal(p.pending(), 0, "hidden: nothing waits to be sent");
  await p.pass(3600000);
  assert.equal(p.sent.length, 1);
  await p.show(true);
  assert.equal(p.sent.length, 2);
  await p.pass(300000);
  assert.equal(p.sent.length, 3, "and the answer's interval again");
});

test("hidden while a touch is answered: nothing is scheduled", async () => {
  let release;
  const p = page({ answer: () => new Promise((r) => { release = r; }) });
  await p.show(false);
  release(ok(1000));
  await p.pass(10000);
  assert.equal(p.sent.length, 1);
  assert.equal(p.pending(), 0);
});

test("back from the browser's page cache counts as becoming visible; an ordinary pageshow does not add a touch", async () => {
  const p = page();
  await p.flush();
  const shown = (persisted) => { const e = new p.win.Event("pageshow"); Object.defineProperty(e, "persisted", { value: persisted }); p.win.dispatchEvent(e); };
  shown(false);
  await p.flush();
  assert.equal(p.sent.length, 1);
  shown(true);
  await p.flush();
  assert.equal(p.sent.length, 2);
});

test("a 503 is tried again after its Retry-After, never taken as signed out", async () => {
  const answers = [ok(300000), status(503, { "Retry-After": "7" }), ok(300000)];
  const p = page({ answer: (n) => answers[n - 1] || ok(300000) });
  await p.pass(300000);
  assert.equal(p.sent.length, 2);
  await p.pass(6999);
  assert.equal(p.sent.length, 2);
  await p.pass(1);
  assert.equal(p.sent.length, 3);
  assert.deepEqual(p.left, []);
  assert.deepEqual(p.heard, []);
});

test("a host that cannot be reached is tried again at the last interval it gave", async () => {
  const answers = [ok(60000), new Error("network")];
  const p = page({ answer: (n) => answers[n - 1] || ok(60000) });
  await p.pass(60000);
  assert.equal(p.sent.length, 2);
  await p.pass(60000);
  assert.equal(p.sent.length, 3);
});

test("before the host's first answer, a 503 without Retry-After is tried again at five minutes, and then the answer's interval", async () => {
  const answers = [status(503), ok(60000)];
  const p = page({ answer: (n) => answers[n - 1] || ok(60000) });
  await p.pass(299999);
  assert.equal(p.sent.length, 1, "nothing before five minutes");
  await p.pass(1);
  assert.equal(p.sent.length, 2, "a second touch");
  assert.equal(p.sent[1].at, 300000);
  await p.pass(60000);
  assert.equal(p.sent.length, 3, "then the host's interval");
  assert.equal(p.sent[2].at, 360000);
  assert.deepEqual(p.left, []);
});

test("before the host's first answer, a host that cannot be reached is tried again at five minutes, and then the answer's interval", async () => {
  const answers = [new Error("network"), ok(60000)];
  const p = page({ answer: (n) => answers[n - 1] || ok(60000) });
  await p.pass(299999);
  assert.equal(p.sent.length, 1, "nothing before five minutes");
  await p.pass(1);
  assert.equal(p.sent.length, 2, "a second touch");
  assert.equal(p.sent[1].at, 300000);
  await p.pass(60000);
  assert.equal(p.sent.length, 3, "then the host's interval");
  assert.equal(p.sent[2].at, 360000);
});

test("a host without the route, or a refusal, stops the touches until the page is next shown", async () => {
  for (const r of [status(404), status(403), status(401)]) {
    const p = page({ answer: () => r.clone() });
    await p.pass(3600000);
    assert.equal(p.sent.length, 1, `${r.status}: one touch`);
    assert.deepEqual(p.left, [], `${r.status}: not taken as signed out`);
    await p.show(false);
    await p.show(true);
    assert.equal(p.sent.length, 2, `${r.status}: sent again when shown`);
  }
});

test("an answer out of bounds is held within them; one without an interval schedules nothing", async () => {
  const p = page({ answer: () => ok(5) });
  await p.pass(999);
  assert.equal(p.sent.length, 1, "never sooner than a second");
  await p.pass(1);
  assert.equal(p.sent.length, 2);
  const q = page({ answer: () => new Response("{}", { status: 200 }) });
  await q.pass(86400000);
  assert.equal(q.sent.length, 1);
});

test("on the marked 401 a page on its own leaves for sign-in: its own address, once, and touches no more", async () => {
  const answers = [ok(60000), ended()];
  const p = page({ answer: (n) => answers[n - 1] || ok(60000) });
  await p.pass(60000);
  assert.deepEqual(p.left, ["https://plugin.example/positions?tab=open"]);
  assert.deepEqual(p.heard, [{ framed: false }]);
  assert.equal(p.win.Meridian.session.ended(), true);
  assert.equal(p.pending(), 0);
  await p.show(false);
  await p.show(true);
  await p.pass(3600000);
  assert.equal(p.sent.length, 2, "nothing after the end");
  assert.equal(p.left.length, 1);
});

test("on the marked 401 a framed page never navigates: it says so on the window and stops", async () => {
  const p = page({ framed: true, answer: () => ended() });
  await p.pass(600000);
  assert.deepEqual(p.left, []);
  assert.deepEqual(p.heard, [{ framed: true }]);
  assert.equal(p.sent.length, 1);
  assert.equal(p.pending(), 0);
});

test("Meridian.session.check: the marked 401 from the page's own read ends it; anything else does not", async () => {
  const p = page();
  await p.flush();
  const s = p.win.Meridian.session;
  assert.equal(s.check(status(401)), false, "a 401 the host did not mark");
  assert.equal(s.check(status(200, { "Meridian-Session-Ended": "true" })), false, "marked but not a 401");
  assert.equal(s.check(status(401, { "Meridian-Session-Ended": "false" })), false);
  assert.equal(s.check(null), false);
  assert.deepEqual(p.left, []);
  assert.equal(s.check(ended()), true);
  assert.equal(s.check(ended()), true);
  assert.equal(p.left.length, 1, "left once");
  assert.equal(p.heard.length, 1, "told once");
});
