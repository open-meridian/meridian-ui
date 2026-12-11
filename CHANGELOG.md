# Changelog

What each release of the kit adds. A 0.x release only adds: nothing is
removed or renamed. Releases before 0.13.0 are described in the README's
opening and in each release's commit ("Kit 0.12.0: …").

## 0.18.1

- A touch that fails before the host's first answer (a `5xx` without
  `Retry-After`, or a host that cannot be reached) is sent again at five
  minutes, then at the interval the host answers; before, the touches
  stopped until the page was next shown.

## 0.18.0

A page the person can see keeps their session alive; a page whose session
has ended goes to sign-in.

- **The touch**: while a page linking the kit is visible, `meridian.js` sends
  a `POST` with no body to the host's `/.meridian/touch`, at once on becoming
  visible and then at the interval the host answers (`again_in_ms`); nothing
  while hidden.
- **The session's end**: on the host's `401` marked `Meridian-Session-Ended:
  true`, a page on its own loads its own address again, which the host sends
  to sign-in; a framed page keeps what it shows and stops reading. The window
  hears `om-session-ended`, once.
- **`Meridian.session.check(response)`** and **`Meridian.session.ended()`**,
  for a page's own reads.
- **`om-live`** keeps what it shows and goes `offline` when the session ends;
  the instrument search and bring-in tell the page.

## 0.17.2

- An instrument's `open_meridian_local` identifier is no longer shown in the picker's and entry grid's matches or used as its label; it stays in the record.
- On a phone, a page head's actions and a tab row that scroll fade at the end while more lies past it.

## 0.17.1

- An instrument's `open_meridian` identifier is no longer shown in the picker's and entry grid's matches or used as its label; it stays in the record.

## 0.17.0

Things to open, and a status in a word. For the dashboard's home and its
Settings › Plugins; every rule scheme properties and brand tokens only.

- **`.open-grid`, `.open-item`**: a grid of equal tiles to open, each a mark,
  a name on one line and Open (`.button`), a second line a `.hint`; and
  `.open-grid.list`, a list: one a row, full width, mark and name at the
  start and Open at the end, each row a one-line `.list-row`'s height (2.75rem),
  paged by om-pager as rows. Hover lifts a tile 1 px (not under
  reduced motion); focus is a 2 px accent outline.
- **`.monogram`, `.monogram.small`**: a thing's initials, or an image inside.
- **`.segmented`**: a choice of views, icon and word, `aria-pressed`; the
  word read, not shown, on a phone.
- **`.empty-state .empty-icon`**: an empty state's mark.
- **om-pager pages grid rows**: rows in a CSS grid are paged by whole grid
  rows times its columns; the pager is drawn only past one page.
- **om-pager `label`**: the word before the range, "Rows" by default;
  `label=""` says "1–8 of 21".
- **om-status `badge`**: the label as a badge toned by the state, its note
  placed over the page (above the badge where the window's bottom is near),
  so no table cuts it off.
- **`tr.attention`**: a bar at the start of a row that needs a person.
- **A one-line table's cell holding an `om-status`** lets its note out.
- **A pager in the shell fits its own column**: in `.om-shell` laid out as a
  row, om-pager (and om-entry-grid's and om-account-map's pages) measure the
  page's column beside the sidebar, not the shell, which a sidebar taller
  than the window holds to the budget; the rows shown follow the window.

## 0.16.0

`om-live` keeps a page's live values: never blind (meridian-design rule 1050;
`spec/one-data-access-model.md` §§5 and 6; ruling 1070). No new component.

- **`om-live cells`**: each value an SDK's `pages.live_values` sends is
  applied to the elements marked `data-live="<key>"`, in the document or in
  the element `cells` names: its texts (`data-f`) and tones
  (`data-tone-<name>`), its source, its age counted on once a second on the
  deployment's clock (the snapshot's `now_ms`, each event's `sent_ms`), a
  stale flag past its ceiling, closed out of session and never stale there,
  "no stale limit declared" where it has no ceiling, and why it has nothing
  to show, never a blank or a figure left over. The kit fills the fields
  `age`, `source`, `state`, `limit` and `why` and the hover text, and marks
  the element `data-stale`, `data-closed`, `data-missing` and
  `data-no-limit`, which its CSS styles.
- **Measured for the browser check**: each change's quote-to-screen (the
  server's part plus the event's receipt to its next frame) and each row's
  redraws, on `window.meridianLive`, the shape the step 3a samples' own
  script used (`quoteToScreen`, `redraws`, `events`, `snapshots`), with
  `toFrame` and `summary()` added (`quote_to_screen_p99_ms`,
  `ticking_row_redraws_per_second`).
- The gallery's sample page has a Rates tab: a live, a stale, a closed, an
  unlimited and a missing value.

## 0.15.0

An entry grid's instrument column brings in what the page does not hold yet,
as the picker does, and neither shows a record's ID (meridian-design ruling
786, for the one search everywhere a person picks an instrument, 727).

- **A bring-in hook on `om-entry-grid`**: the `bring-in` attribute or the
  `bringIn` property, as `om-instrument-picker`'s (0.14.0). With one, an
  instrument cell's search asks for candidates and lists them with the held
  results, the record's ID shown for neither; choosing one brings it in, the
  cell holding the submit ("The instrument is still being brought in") until
  the hook resolves to the instrument the page holds, whose ID then posts. A
  refusal is the cell's problem, saying why, and fires `om-error`; typing in
  the cell abandons it. `bringing` is true while any cell is bringing one in.
- **An instrument is named by its name and ticker** (`instrumentLabel`):
  the ticker -- else the first identifier -- in brackets, with the exchange's
  MIC where known (`Apple Inc. (AAPL · XNAS)`), never the record's ID; a
  record with no name is named by its ticker. An entry grid's instrument cell
  no longer puts the ID in its title beside the name.

## 0.14.0

The instrument picker brings in what the page does not hold yet
(meridian-design ruling 774, for the one-search picker of rulings 727 and 761).

- **A bring-in hook on `om-instrument-picker`**: the `bringIn` property, a
  function resolving to the instrument the page holds, or the `bring-in`
  attribute, a URL on the page's origin the kit POSTs the chosen candidate to
  (`{ "candidate": … }`, answered `{ "instrument": … }`). No pick tokens: the
  candidate is the search's result itself.
- **Candidates in the search's answer**: a result marked `"candidate": true`
  with an empty `instrument_id` is listed only by a picker with a hook, in one
  list with the held ones, the record's ID shown for neither. Without a hook,
  and in an entry grid's instrument column, they are dropped as before.
- **Until it is brought in** the value is empty and the control invalid, so
  the form does not submit; then `om-select` fires with the held record. A
  refusal says why and fires `om-error`; clearing aborts the hook.
- The keyboard is unchanged (arrows, Enter, Escape); a `role="status"` line
  announces bringing in, chosen, or why not, and the chip is `aria-busy`
  meanwhile.
- `lib/instruments.js`: `findInstruments(…, { candidates })`, `isCandidate`,
  `bringInstrumentIn`, and `instrumentOption(…, { ids })`.

## 0.13.0 (v27)

The admin sidebar, as a kit component (meridian-design rulings 447 to 451).

- **`om-sidebar`**: a grouped left sidebar of plain links, its groups and
  items given as data (`<script type="application/json">` or the `groups`
  property), so a group or an item is added without changing the element.
  The current item is marked `aria-current="page"`: by the `current`
  attribute, by the data's `current`, or by the page's address (path, query
  and fragment, with `also` for an item of several addresses), again on every
  `hashchange`.
- **Collapses to icons on a desktop**, the person's choice remembered in the
  browser (`localStorage`, `om-sidebar:<remember>`), storage refused changing
  only the remembering; the page's `collapsed` is the default.
- **A drawer below 48rem (768px)**: a one-line bar (Menu and the current
  item); Menu opens the sidebar as a modal dialog from the left, without the
  desktop's collapse button (hidden, and from the accessibility tree), focus
  on the current item; Escape, a click outside, its close button or a link followed
  closes it, focus back on Menu.
- **`.om-shell` and `.om-shell-main`**: the sidebar beside the page, which
  keeps its own head and tab row (a plugin's Manage page inside the shell,
  ruling 450). `--om-sidebar-top` sits the sticky sidebar under a host's
  header.
- **`lib/icons.js`**: the kit's stroked icons, inline and in the element's
  own colour. The platform's sixteen names, drawn the same, and ten added for
  the sidebar: `package`, `route`, `key`, `bot`, `link`, `wallet`, `layers`,
  `lock`, `list`, `clock`.
- The gallery's `sidebar.html` (the 448 groups) and `sidebar-manage.html`
  (a Manage page in the shell); `make fit` holds both to one screen and
  checks the sidebar at 1280, 582 and 375 px, light and dark, by keyboard.
