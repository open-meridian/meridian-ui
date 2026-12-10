// A session that has ended (0.18.0): the host answers a page's read with a
// 401 marked by the header Meridian-Session-Ended: true. The kit's script
// (meridian.js, Meridian.session.check) decides what the page does then: on
// its own it leaves for sign-in, framed it keeps what it shows and stops.
// A component whose page has not linked it still hears om-session-ended on
// the window, so it stops reading.

/** Whether `response` is the host's marked 401; if it is, the page is told
 * once (through meridian.js where it is linked). */
export function sessionEnded(response) {
  const kit = globalThis.Meridian && globalThis.Meridian.session;
  if (kit && typeof kit.check === "function") return kit.check(response);
  if (!response || response.status !== 401 || !response.headers) return false;
  if (String(response.headers.get("Meridian-Session-Ended") || "").trim().toLowerCase() !== "true") return false;
  if (!sessionEnded.told) {
    sessionEnded.told = true;
    globalThis.dispatchEvent(new CustomEvent("om-session-ended", { detail: { framed: globalThis.parent !== globalThis } }));
  }
  return true;
}
