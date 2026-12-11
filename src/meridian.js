/* Open Meridian's plugin UI kit __KIT_VERSION__: the theme applier, and the loader
 * for the components.
 *
 * Link it as a classic script in <head>, before first paint, beside the
 * stylesheet:
 *
 *   <link rel="stylesheet" href="/.meridian/ui/__KIT_VERSION__/meridian.css">
 *   <script src="/.meridian/ui/__KIT_VERSION__/meridian.js"></script>
 *
 * The dashboard's frame hands the page the person's colour scheme, mode and
 * market-direction convention (which colour means up):
 *
 * - on first load, as query parameters on the page's URL:
 *     ?om-scheme=<id>&om-mode=<light|dark|system>&om-direction=<green-up|red-up>&om-framed=1
 * - on change, as a message from the parent window (the dashboard's frame):
 *     { "type": "meridian:theme", "version": 3, "scheme": "<id>", "mode": "<light|dark|system>",
 *       "direction": "<green-up|red-up>", "framed": <true|false> }
 *   Version 2 added direction and version 3 framed; an earlier version's
 *   message is still taken, and any field left out keeps its current value.
 *   A kit that knows an earlier version ignores what it does not know.
 *
 * The direction is set as data-om-direction on <html>; each scheme's
 * stylesheet swaps only its direction colours (buy and sell, and their
 * washes) under red-up, so status colours never flip.
 *
 * A message is accepted only when its source is this window's parent, and
 * never when the page is not framed. The scheme's stylesheet is loaded from
 * the kit's own base path (schemes/<id>.css beside this file); the brand
 * default is always underneath it, so an unknown or unloadable scheme falls
 * back to it. The last theme is kept for the tab (sessionStorage), so a
 * navigation inside the frame that drops the query keeps the person's theme.
 *
 * Seamless in the frame. The host says the page is framed, so the frame draws
 * its heading and tab row: by `om-framed=1` on the page's URL on first load,
 * and by `framed: true` (or false) in the theme message (version 3). Only a
 * page that is in a frame takes it; then data-om-framed is set on <html>, and
 * the kit's CSS drops the page's own heading and tab row, its standalone
 * padding and width, and its background.
 *
 * The page's height. Once the host's first theme message has taught this
 * page the host's origin (event.origin), the page posts its height to its
 * parent, to that origin alone, and again whenever it changes: rounded up to
 * a whole pixel, at most once a frame, from a ResizeObserver on <html>:
 *     { "type": "meridian:size", "version": 1, "height": <CSS pixels> }
 * Before that message it sends nothing, and it never sends to "*". A host
 * before 0.10.0 grew its frame to it; under the one-screen rule the host holds
 * the frame to the viewport under its chrome, so the frame is the page's
 * height budget (--om-page-height, base.css), and the size says only whether
 * the page fits it.
 *
 * Header actions. A button (or a form's submit button) in the page head's
 * .actions marked data-om-action="<id>" is one the host may draw in its own
 * header, labelled with the button's text. A button also marked
 * data-om-icon="<name>" with a name the kit knows (ICONS: "refresh", a
 * circular arrow) is drawn as that icon, its text its accessible name and
 * tooltip (0.8.0). Framed, the kit's CSS hides it in
 * the page, and the kit posts the set to the learned host origin alone: with
 * the host's first theme message, then whenever the set, a label, a tone, an
 * icon or a disabled state changes (a MutationObserver, at most once a frame):
 *     { "type": "meridian:actions", "version": 1,
 *       "actions": [{ "id", "label", "tone"?: "primary"|"danger", "disabled"?: true,
 *                     "icon"?: "refresh" }] }
 * The host answers a click with { "type": "meridian:action", "version": 1, "id" },
 * taken only from the parent window and the learned origin while framed; the
 * kit then clicks the page's own button, so its form posts with its own
 * token. On its own, a page's buttons stay where they are.
 *
 * Header status. An <om-status> in the page head marked data-om-header is
 * one the host may draw beside the plugin's name (an unmarked one stays in
 * the page). Framed, the kit's CSS hides it in the page, and the kit posts it
 * to the learned host origin alone, with the host's first theme message and
 * then whenever its attributes change (at most once a frame):
 *     { "type": "meridian:status", "version": 1, "state": "ok"|"busy"|"warn"|"error",
 *       "label", "detail"?, "at"?: ISO moment, "at_label"? }
 * and { "type": "meridian:status", "version": 1, "state": null } when there is
 * none (removed, or the page no longer framed).
 *
 * A head left with nothing to show once its heading, its tab row, its header
 * actions and its status are the host's is marked data-om-empty, and the
 * kit's CSS drops it whole, framed only.
 *
 * A next step (0.12.0). A link marked data-om-opens="<place>" names one of
 * the host's own tabs for the plugin: "summary", "settings", a table
 * setting's key, or, for a deployment admin, "data-sources". Framed, a click
 * on it (or Enter) asks the host to open that tab, posted to the learned
 * host origin alone:
 *     { "type": "meridian:open", "version": 1, "id": "<place>" }
 * The host opens it only for a person who may, and ignores anything else; the
 * page never navigates the host itself. A link with no href is made one the
 * keyboard reaches while framed; on its own it is the words naming the place,
 * and a link with an href goes there as any link does.
 *
 * No plugin code is needed: the page follows the theme by linking this file.
 */
(function (win) {
  "use strict";
  if (!win || !win.document) return;
  var doc = win.document;
  var root = doc.documentElement;
  var MODES = { light: 1, dark: 1, system: 1 };
  var DIRECTIONS = { "green-up": 1, "red-up": 1 };
  var SCHEME_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
  var STORE = "om-theme";
  var LINK_ID = "om-scheme";
  var FRAMED = "data-om-framed";
  // An origin a message can be posted to: never "null", never a wildcard.
  var ORIGIN = /^https?:\/\/[^\/\s]+$/;
  // Whether this page is in a frame at all: the host's word counts only then.
  var inFrame = !!(win.parent && win.parent !== win);

  // The kit's base: the directory this script was served from.
  var script = doc.currentScript;
  var base = (script && script.src) ? new URL(".", script.src).href : new URL("./", win.location.href).href;

  var current = { scheme: "default", mode: "system", direction: "green-up" };
  var framed = false;

  function valid(scheme, mode, direction) {
    return {
      scheme: typeof scheme === "string" && SCHEME_ID.test(scheme) ? scheme : null,
      mode: typeof mode === "string" && MODES[mode] ? mode : null,
      direction: typeof direction === "string" && DIRECTIONS[direction] ? direction : null,
    };
  }

  function resolved(mode) {
    if (mode !== "system") return mode;
    var mq = win.matchMedia && win.matchMedia("(prefers-color-scheme: dark)");
    return mq && mq.matches ? "dark" : "light";
  }

  function remember() {
    var kept = { scheme: current.scheme, mode: current.mode, direction: current.direction, framed: framed };
    try { win.sessionStorage.setItem(STORE, JSON.stringify(kept)); } catch (e) { /* storage refused: fine */ }
  }

  function recall() {
    try { return JSON.parse(win.sessionStorage.getItem(STORE) || "null"); } catch (e) { return null; }
  }

  function announce() {
    var detail = { scheme: current.scheme, mode: current.mode, resolved: resolved(current.mode), direction: current.direction };
    win.dispatchEvent(new win.CustomEvent("om-theme", { detail: detail }));
  }

  function setScheme(id) {
    var link = doc.getElementById(LINK_ID);
    if (id === "default") {
      if (link) link.remove();
      return;
    }
    var href = new URL("schemes/" + id + ".css", base).href;
    if (link && link.getAttribute("href") === href) return;
    var next = doc.createElement("link");
    next.rel = "stylesheet";
    next.id = LINK_ID;
    next.href = href;
    next.addEventListener("error", function () {
      // Unknown or unreachable: the brand default, which is always underneath.
      if (next.parentNode) next.remove();
      if (current.scheme === id) {
        current.scheme = "default";
        root.setAttribute("data-om-scheme", "default");
        remember();
        announce();
      }
    });
    if (link) link.replaceWith(next);
    else doc.head.appendChild(next);
  }

  /** Apply a scheme, a mode and a direction convention; a part left out or
   * invalid keeps its current value, never guessed. */
  function apply(scheme, mode, direction) {
    var v = valid(scheme, mode, direction);
    if (v.scheme) current.scheme = v.scheme;
    if (v.mode) current.mode = v.mode;
    if (v.direction) current.direction = v.direction;
    root.setAttribute("data-om-mode", current.mode);
    root.setAttribute("data-om-scheme", current.scheme);
    root.setAttribute("data-om-direction", current.direction);
    setScheme(current.scheme);
    remember();
    announce();
    return { scheme: current.scheme, mode: current.mode, direction: current.direction };
  }

  /** Framed or not, as the host says; a page not in a frame never is. */
  function frame(on) {
    framed = on === true && inFrame;
    if (framed) root.setAttribute(FRAMED, "");
    else root.removeAttribute(FRAMED);
  }

  // The frame's size. The host's origin is learned from its first theme
  // message and never changes; until then nothing is sent.
  var host = null;
  var sent = null;
  var pending = false;

  function report() {
    pending = false;
    if (!host) return;
    var height = Math.ceil(root.getBoundingClientRect().height);
    if (height === sent) return;
    try {
      win.parent.postMessage({ type: "meridian:size", version: 1, height: height }, host);
      sent = height;
    } catch (e) { /* the parent went away: nothing to size */ }
  }

  function schedule() {
    if (pending || !host) return;
    pending = true;
    if (win.requestAnimationFrame) win.requestAnimationFrame(report);
    else win.setTimeout(report, 16);
  }

  // Header actions: buttons in the head's .actions the host draws for the
  // page when it is framed. One the kit cannot offer (an id that is not one,
  // a repeat, past the fourth, no label or a long one) is marked kept, and
  // stays in the page.
  var ACTION = "data-om-action";
  var KEPT = "data-om-kept";
  // The icons the kit draws for a button marked data-om-icon (its CSS in the
  // page, the host in its header). Any other name is no icon: the button
  // stays its words, and the host is told none.
  var ICON = "data-om-icon";
  var ICONS = { refresh: 1 };
  var ACTION_ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
  var MAX_ACTIONS = 4;
  var MAX_LABEL = 40;
  var ACTION_SELECTOR = [".page-head", ".pagehead"].map(function (head) {
    return ["button", "input[type=submit]", "input[type=button]"].map(function (el) {
      return head + " .actions " + el + "[" + ACTION + "]";
    }).join(", ");
  }).join(", ");
  var offered = null;
  var offerPending = false;

  /** Disabled, by its own attribute or a disabled fieldset around it. */
  function inert(el) {
    if (el.disabled || el.closest("fieldset[disabled]")) return true;
    try { return el.matches(":disabled"); } catch (e) { return false; }
  }

  /** The header actions the page declares, as the host is told them, and
   * the button behind each id. */
  function declared() {
    var list = [];
    var buttons = Object.create(null);
    var found = doc.querySelectorAll(ACTION_SELECTOR);
    for (var i = 0; i < found.length; i++) {
      var el = found[i];
      var id = el.getAttribute(ACTION);
      var text = el.localName === "input" ? el.value : el.textContent;
      var label = String(text || "").replace(/\s+/g, " ").trim();
      var ok = list.length < MAX_ACTIONS && ACTION_ID.test(id) && !buttons[id] && label !== "" && label.length <= MAX_LABEL;
      if (!ok) {
        if (!el.hasAttribute(KEPT)) el.setAttribute(KEPT, "");
        continue;
      }
      if (el.hasAttribute(KEPT)) el.removeAttribute(KEPT);
      buttons[id] = el;
      var action = { id: id, label: label };
      if (el.classList.contains("danger")) action.tone = "danger";
      else if (el.classList.contains("primary")) action.tone = "primary";
      if (inert(el)) action.disabled = true;
      var icon = el.localName === "button" ? el.getAttribute(ICON) : null;
      if (icon && Object.prototype.hasOwnProperty.call(ICONS, icon)) action.icon = icon;
      list.push(action);
    }
    return { list: list, buttons: buttons };
  }

  // The header status: the head's om-status marked data-om-header, the one
  // the host draws beside the plugin's name when the page is framed. Only the
  // first is offered; another, or one the kit cannot offer (a state that is
  // not one of the four, a label or an at-label too long), is marked kept and
  // stays in the page. A detail too long is cut, ending in an ellipsis.
  var HEADER = "data-om-header";
  var STATUS_ATTRIBUTES = ["state", "label", "detail", "at", "at-label", HEADER];
  var STATES = { ok: "Up to date", busy: "Updating", warn: "Needs attention", error: "Failed" };
  var MAX_STATUS_LABEL = 80;
  var MAX_DETAIL = 300;
  var MAX_AT_LABEL = 40;
  // om-moment's reading of a moment: an ISO 8601 date-time with its offset.
  var MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
  var STATUS_SELECTOR = ".page-head om-status[" + HEADER + "], .pagehead om-status[" + HEADER + "]";
  var EMPTY = "data-om-empty";
  var told = null;

  function words(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function keep(el, kept) {
    if (kept && !el.hasAttribute(KEPT)) el.setAttribute(KEPT, "");
    else if (!kept && el.hasAttribute(KEPT)) el.removeAttribute(KEPT);
  }

  /** The header status the page declares, as the host is told it, or null. */
  function statusOf() {
    var found = doc.querySelectorAll(STATUS_SELECTOR);
    var status = null;
    for (var i = 0; i < found.length; i++) {
      var el = found[i];
      var state = el.getAttribute("state") || "";
      var ok = status === null && Object.prototype.hasOwnProperty.call(STATES, state);
      var label = ok ? (words(el.getAttribute("label")) || STATES[state]) : "";
      var atLabel = words(el.getAttribute("at-label")) || "Updated";
      ok = ok && label.length <= MAX_STATUS_LABEL && atLabel.length <= MAX_AT_LABEL;
      keep(el, !ok);
      if (!ok) continue;
      status = { state: state, label: label };
      var detail = words(el.getAttribute("detail"));
      if (detail.length > MAX_DETAIL) detail = detail.slice(0, MAX_DETAIL - 1).trim() + "\u2026";
      if (detail) status.detail = detail;
      var at = words(el.getAttribute("at"));
      var moment = MOMENT.test(at) ? new Date(at) : null;
      if (moment && !isNaN(moment.getTime())) {
        status.at = moment.toISOString();
        status.at_label = atLabel;
      }
    }
    return status;
  }

  // What a head holds that the frame draws, or that draws nothing: gone when
  // the page is framed. Anything else it holds with a text or a box of its
  // own (a word, a control, an image, another component) keeps the head.
  var GONE = "h1, .om-page-title, .tabs, [hidden], input[type=hidden], script, style, template, noscript";
  var DRAWN = { img: 1, svg: 1, canvas: 1, video: 1, audio: 1, iframe: 1, object: 1, embed: 1, input: 1,
    button: 1, select: 1, textarea: 1, meter: 1, progress: 1, hr: 1, br: 1, picture: 1, math: 1 };

  function gone(el) {
    if (el.matches(GONE)) return true;
    if (el.hasAttribute(KEPT)) return false;
    if (el.matches(STATUS_SELECTOR) || el.matches(ACTION_SELECTOR)) return true;
    // The one-button form holding an offered action goes with it (the CSS's rule).
    return el.localName === "form" && el.classList.contains("inline") &&
      !!el.closest(".actions") && !!el.querySelector("[" + ACTION + "]:not([" + KEPT + "])");
  }

  /** Whether `node` shows anything once the host draws what it draws. */
  function shows(node) {
    for (var n = node.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return true;
      if (n.nodeType !== 1 || gone(n)) continue;
      if (DRAWN[n.localName] || n.localName.indexOf("-") > 0 || shows(n)) return true;
    }
    return false;
  }

  /** Mark each head left empty in the frame (data-om-empty), so the CSS
   * drops it whole; unframed, none is. */
  function settleHeads() {
    var heads = doc.querySelectorAll(".page-head, .pagehead");
    for (var i = 0; i < heads.length; i++) {
      var empty = framed && !shows(heads[i]);
      if (empty !== heads[i].hasAttribute(EMPTY)) {
        if (empty) heads[i].setAttribute(EMPTY, "");
        else heads[i].removeAttribute(EMPTY);
      }
    }
  }

  /** Tell the host the page's header status, when it differs from what it
   * was last told. Framed only; unframed, a host once told is told none. */
  function tellStatus() {
    if (!framed && told === null) return;
    var status = framed ? statusOf() : null;
    if (!host) return;
    var message = { type: "meridian:status", version: 1, state: null };
    if (status) {
      message.state = status.state;
      message.label = status.label;
      if (status.detail) message.detail = status.detail;
      if (status.at) { message.at = status.at; message.at_label = status.at_label; }
    }
    var said = JSON.stringify(message);
    if (said === told) return;
    try {
      win.parent.postMessage(message, host);
      told = said;
    } catch (e) { /* the parent went away: nobody to draw it */ }
  }

  /** Tell the host the page's header actions, when they differ from what it
   * was last told. Framed only; unframed, a host once told is told none. */
  function tellActions() {
    if (!framed && offered === null) return;
    var list = framed ? declared().list : [];
    if (!host) return;
    var said = JSON.stringify(list);
    if (said === offered) return;
    try {
      win.parent.postMessage({ type: "meridian:actions", version: 1, actions: list }, host);
      offered = said;
    } catch (e) { /* the parent went away: nobody to draw them */ }
  }

  /** What the host draws for the page: its header actions and its status,
   * each told only when it differs; and the heads that leaves empty. */
  function offer() {
    offerPending = false;
    tellActions();
    tellStatus();
    settleHeads();
    settleOpens();
  }

  function scheduleOffer() {
    if (offerPending || (!framed && offered === null && told === null)) return;
    offerPending = true;
    if (win.requestAnimationFrame) win.requestAnimationFrame(offer);
    else win.setTimeout(offer, 16);
  }

  /** The host's click on one of the page's header actions: the page's own
   * button is clicked, so its own form posts with its own token. */
  function act(event, d) {
    if (!host || event.origin !== host || !framed) return;
    if (d.version !== 1 || typeof d.id !== "string") return;
    var el = declared().buttons[d.id];
    if (!el || inert(el)) return;
    el.click();
  }

  // Next steps: a link marked data-om-opens asks the host to open one of its
  // own tabs, framed only, to the learned origin alone. A place is lower-case
  // letters, digits, "-" and "_" (a table setting's key), at most 64.
  var OPENS = "data-om-opens";
  var PLACE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  var reached = typeof WeakSet === "function" ? new WeakSet() : null;

  function opensOf(target) {
    var link = target && target.closest ? target.closest("a[" + OPENS + "]") : null;
    return link && PLACE.test(link.getAttribute(OPENS) || "") ? link : null;
  }

  /** Ask the host to open the place `link` names; whether it was asked. */
  function askOpen(link) {
    if (!framed || !host) return false;
    try {
      win.parent.postMessage({ type: "meridian:open", version: 1, id: link.getAttribute(OPENS) }, host);
      return true;
    } catch (e) { return false; }
  }

  function onOpensClick(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = opensOf(event.target);
    if (link && framed && host) {
      event.preventDefault();
      askOpen(link);
    }
  }

  function onOpensKey(event) {
    if (event.key !== "Enter" || event.defaultPrevented) return;
    var link = opensOf(event.target);
    // A link with an href gets its click from the browser on Enter.
    if (link && !link.hasAttribute("href") && framed && host) {
      event.preventDefault();
      askOpen(link);
    }
  }

  /** Framed, a next step with no href is a link the keyboard reaches; on its
   * own, it is words again. */
  function settleOpens() {
    if (!reached) return;
    var links = doc.querySelectorAll("a[" + OPENS + "]:not([href])");
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (framed && !link.hasAttribute("tabindex")) {
        link.setAttribute("tabindex", "0");
        if (!link.hasAttribute("role")) link.setAttribute("role", "link");
        reached.add(link);
      } else if (!framed && reached.has(link)) {
        link.removeAttribute("tabindex");
        if (link.getAttribute("role") === "link") link.removeAttribute("role");
        reached.delete(link);
      }
    }
  }

  function onMessage(event) {
    var parent = win.parent;
    // Only the frame this page is in: never itself, never another window.
    if (!parent || parent === win || event.source !== parent) return;
    var d = event.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "meridian:action") return act(event, d);
    if (d.type !== "meridian:theme") return;
    var was = framed;
    if (typeof d.framed === "boolean") frame(d.framed);
    apply(d.scheme, d.mode, d.direction);
    if (!host && typeof event.origin === "string" && ORIGIN.test(event.origin)) {
      host = event.origin;
      // What the host draws for the page (its header actions and status,
      // and the heads that leaves empty), then the first size, measured
      // after this message's changes.
      offer();
      report();
    } else if (framed !== was) {
      offer();
    }
  }

  // First load: the query, else what this tab last had, else the default.
  var query = new URLSearchParams(win.location.search);
  var saved = recall() || {};
  var framedQuery = query.get("om-framed");
  frame(framedQuery !== null ? framedQuery === "1" : saved.framed === true);
  apply(
    query.get("om-scheme") || saved.scheme || "default",
    query.get("om-mode") || saved.mode || "system",
    query.get("om-direction") || saved.direction || "green-up"
  );
  win.addEventListener("message", onMessage);
  doc.addEventListener("click", onOpensClick);
  doc.addEventListener("keydown", onOpensKey);
  if (inFrame && win.ResizeObserver) new win.ResizeObserver(schedule).observe(root);
  // The header actions follow the page: a button added, removed, relabelled,
  // given an icon or disabled is told again (only what differs is sent).
  if (inFrame && win.MutationObserver) {
    new win.MutationObserver(scheduleOffer).observe(root, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: [ACTION, ICON, "disabled", "class", "value", "hidden"].concat(STATUS_ATTRIBUTES),
    });
    // The heads are settled as soon as the page is parsed, before its first
    // frame where the browser allows; what the host is told follows.
    doc.addEventListener("DOMContentLoaded", function () {
      if (framed) { declared(); statusOf(); settleHeads(); }
      scheduleOffer();
    });
  }

  // A system change matters to anything drawing with the resolved mode.
  if (win.matchMedia) {
    var mq = win.matchMedia("(prefers-color-scheme: dark)");
    if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (current.mode === "system") announce(); });
  }

  // The session (0.18.0). A visible page counts as the person's activity:
  // while it is visible it tells the host so, by a POST with no body to the
  // host's touch route, /.meridian/touch (beside the kit's own
  // /.meridian/ui/<version>/), at once on becoming visible and then when the
  // answer says, { "again_in_ms": <ms> }; while hidden it sends nothing. The
  // host's answer is the interval. A 503 is tried again after its
  // Retry-After; a 5xx without one, or a host that cannot be reached, at the
  // last interval the host gave, or five minutes before its first answer.
  // Anything else the route answers (a host without it, a refusal) stops the
  // touches until the page is next shown.
  //
  // A session that has ended is answered with the host's marked 401 (the
  // header Meridian-Session-Ended: true), to the touch and to any of the
  // page's own reads. Then a page on its own leaves for sign-in: it loads its
  // own address again, a navigation, which the host sends to sign-in and
  // which comes back here once signed in. A framed page never navigates the
  // page around it, whose own script takes it to sign-in: it keeps what it
  // shows and stops reading (om-live goes offline). Either way the kit
  // stops touching and fires om-session-ended on the window, once.
  var TOUCH = new URL("../../touch", base).href;
  var ENDED_HEADER = "Meridian-Session-Ended";
  var AGAIN_LEAST = 1000;
  var AGAIN_MOST = 86400000;
  var touchTimer = null;
  var touching = false;
  // The host's last interval, in ms; until its first answer, five minutes
  // (core's interval today), so a touch that fails before then is sent again.
  var again = 300000;
  var sessionOver = false;

  function shown() {
    return doc.visibilityState ? doc.visibilityState === "visible" : !doc.hidden;
  }

  /** Whether `response` is the host's answer for a session that has ended. */
  function marked(response) {
    if (!response || response.status !== 401 || !response.headers || typeof response.headers.get !== "function") return false;
    return String(response.headers.get(ENDED_HEADER) || "").trim().toLowerCase() === "true";
  }

  /** The session has ended: stop touching, say so once, and, on its own,
   * leave for sign-in. */
  function sessionEnded() {
    if (sessionOver) return;
    sessionOver = true;
    win.clearTimeout(touchTimer);
    touchTimer = null;
    try { win.dispatchEvent(new win.CustomEvent("om-session-ended", { detail: { framed: inFrame } })); } catch (e) { /* nothing listens */ }
    if (!inFrame) win.location.replace(win.location.href);
  }

  /** A whole number of ms within the bounds, or null. */
  function within(ms) {
    var n = Number(ms);
    if (!isFinite(n) || n <= 0) return null;
    return Math.min(AGAIN_MOST, Math.max(AGAIN_LEAST, Math.round(n)));
  }

  function touchLater(ms) {
    win.clearTimeout(touchTimer);
    touchTimer = null;
    if (sessionOver || ms === null || !shown()) return;
    touchTimer = win.setTimeout(touch, ms);
  }

  function touch() {
    win.clearTimeout(touchTimer);
    touchTimer = null;
    if (sessionOver || touching || !shown() || typeof win.fetch !== "function") return;
    touching = true;
    var sent;
    try {
      sent = win.fetch(TOUCH, { method: "POST", credentials: "same-origin", cache: "no-store" });
    } catch (e) {
      touching = false;
      return;
    }
    Promise.resolve(sent).then(function (response) {
      touching = false;
      if (marked(response)) return sessionEnded();
      if (response.status >= 500) {
        var after = within(Number(response.headers && response.headers.get("Retry-After")) * 1000);
        return touchLater(after !== null ? after : again);
      }
      if (!response.ok) return; // no route here, or refused: until the page is next shown
      return response.json().then(function (body) {
        var next = within(body && body.again_in_ms);
        if (next === null) return;
        again = next;
        touchLater(next);
      }, function () { /* an answer that is not JSON: until the page is next shown */ });
    }, function () {
      // The host could not be reached: again at the last interval it gave.
      touching = false;
      touchLater(again);
    });
  }

  doc.addEventListener("visibilitychange", function () {
    if (shown()) touch();
    else touchLater(null);
  });
  // Back from the browser's page cache: as if shown again.
  win.addEventListener("pageshow", function (event) { if (event && event.persisted) touch(); });
  touch();

  win.Meridian = win.Meridian || {};
  win.Meridian.kit = { version: "__KIT_VERSION__", base: base };
  win.Meridian.session = {
    /** Whether `response` is the host's marked 401 for an ended session;
     * if it is, the page leaves for sign-in (on its own) or keeps what it
     * shows and stops (framed), as the kit does for its own reads. */
    check: function (response) {
      if (!marked(response)) return false;
      sessionEnded();
      return true;
    },
    /** Whether this page has seen its session end. */
    ended: function () { return sessionOver; },
  };
  win.Meridian.theme = {
    apply: apply,
    current: function () {
      return { scheme: current.scheme, mode: current.mode, resolved: resolved(current.mode), direction: current.direction };
    },
  };
  win.Meridian.frame = {
    /** Whether the host frames this page seamlessly (data-om-framed). */
    framed: function () { return framed; },
    /** The header actions the page declares (data-om-action, and data-om-icon), as the host is told them. */
    actions: function () { return declared().list; },
    /** The header status the page declares (om-status data-om-header), as the host is told it, or null. */
    status: function () { return statusOf(); },
  };

  // The components, as modules beside this file. Custom elements upgrade in
  // place when they arrive, so the page may use them before they load.
  if (!(script && script.hasAttribute("data-no-components"))) {
    var s = doc.createElement("script");
    s.type = "module";
    s.src = new URL("components/index.js", base).href;
    doc.head.appendChild(s);
  }
})(typeof window !== "undefined" ? window : undefined);
