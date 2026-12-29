# Cougar MFD layout

## Status

Branch `feature/cougar-mfd`, on upstream 0.94.0. The dashboards, the menu, the dialogues and TAC are built,
pass `tools/ci-check.ps1` and the checks in the `serve_web.py` harness, and have been flown with. STAT,
master modes, RWR's LIST and MAP CFG's contact settings have not: see "Live-game verification".

## Goal

A third layout, beside CLASSIC and F-35, for players who mount the browser behind a physical button
frame. Everything the player needs in flight is worked with the frame's buttons, on frames with
different numbers of them. The mouse does the same things by pressing the labels.

**CLASSIC and F-35 are not modified.** Every change is additive, so the work stays mergeable upstream:
new files under `src/web/shell/cougar/`, the Cougar-only files in `src/plugin/`, and small additions to
shared plumbing:

- `TelemetryHttpRouter.cs`: a `/cougar` route (new web files are embedded by the existing glob).
- `tools/serve_web.py`: the same route in the dev harness. It adds `tools/cougar-mock.js`, which applies the
  commands only a game can carry out (locks, switches, weapons, the HUD, routes) to the mock telemetry.
  The keyboard's letters and digits stand in for a frame's buttons there.
  The other layouts' harness pages still drop those.
- `pages/lyt/`: a COUGAR card, which navigates the top window to `/cougar` itself, and the name of the view
  in the master mode editor, which `Http/ScreenNames.cs` accepts.
- The telemetry frame's contact category (`c`: a, m, g, s, b) and subtype (`k`: TRUCK ... R_SAM, RDR, a
  ship's or building's type), the RWR emitter's unit `id`, and the binding events (OSB binding).

The Cougar shell does not write the shared `layout` sticky key the other two shells' head guards read. A
Cougar window is reached by its own URL (see Profiles).

## Hardware

The reference frames, the Thrustmaster Cougar MFD and the WinWing MFD, are F-16 style: five buttons a
side and four corner rockers. Each rocker half is an ordinary joystick button. Other frames have other
counts, so a profile says how many buttons its frame has on each side, 4 to 12, whether it has rockers,
and how far each side's labels are moved to line up with the buttons. The frames label the rockers differently (GAIN/SYM/BRT/CON on the Cougar), so this layout names
them by location: **top-left, top-right, bottom-left, bottom-right**.

Placement follows the Cougar, where each rocker sits at a corner of the window. WinWing's rockers sit
slightly differently, so corner labels read a little off there.

## The glass

No bezel is drawn. Each label sits at the window's edge beside the button that presses it. Everything on
the glass is one SVG that fills a window of any shape (`cougar-draw.js`). Its unit is a thousandth of the
window's shorter side, in both directions, so a circle is round and text keeps its proportions; a wide
window gives the pages more width.

- Labels on the sides are written vertically on the dashboards, to leave the page more width.
- A button's look says what it does: a box is the current choice, a line under or beside it is a switch
  (green when on), blue opens another page, `▸` opens more buttons, and a red label must be held.
- Something that fills while it's held acts only when it's full.
- Colors come from `shared/colors.css`, so themes apply. The mixes this layout adds are `--cg-*` in
  `cougar.css`.

## The toolkit

A page never names a button. It gives groups of functions in order of importance, each group with one or
more forms (a pair of − and + buttons, or a button for every choice), and the toolkit fits them to the
frame.

| File (`shell/cougar/`) | What it does |
|---|---|
| `cougar-dash.js` | `Dash`, one part of the glass: fits the groups to the free buttons, draws the labels, the lines to contacts and the names beside them |
| `cougar-menu.js`, `cougar-windows.js` | add the menu and the windows to `Dash` |
| `cougar-screen.js` | the one or two parts, which part a button belongs to, PIN and SPLIT |
| `cougar-views.js` | the pages shown and the saved views |
| `cougar-pages.js`, `cougar-tac.js` | the dashboards |
| `cougar-dialogues.js`, `cougar-setup.js` | the dialogues |
| `cougar-live.js`, `cougar-status.js` | the telemetry, lists and commands they use, and the line under each name in the menu |
| `cougar-frames.js` | the page frames and pictures under the drawing |
| `cougar-profile.js`, `cougar-picker.js`, `cougar-host.js` | profiles, the first screen, and what needs the browser (files, typing, full screen) |
| `cougar.js` | puts them together: presses, holds, the game's cursor, messages |

How a page is fitted:

1. Every group is placed in its smallest form, the most important first. If one has no room, the least
   important groups become one button each, which opens the group as a short window (`▸`).
2. Groups grow into larger forms while buttons are left.
3. Groups marked optional come next, and links to other pages take what remains.

MENU is on the first top button (the first bottom one in the lower part of a split), and SPLIT and PIN
are on the middle of the right and left side. They keep their places on every page.

Everything except `cougar.js`, `cougar-frames.js`' drawing, the picker and the host runs in Node.
`cougar-screen.test.js` lays out every page, menu and dialogue on frames with 4 to 12 buttons a side,
with and without rockers, in full view and in both parts of a split, and presses them at random.

## Dashboards

A dashboard is a page to watch, with the few controls it needs. MAP, TAC, FCR, HSD, RWR, TGP, WPN, ADI,
HSI, ENG, FUEL, SYS, RTD, SPD, AKF, OBJ, MIS, PAL, BDF, STAT, DOC, and an extension's page.

- **ADI, HSI, ENG, FUEL** have the buttons to each other in one row that has the same order on all four.
- **FCR, HSD, RWR**: a line joins each contact to a button, which locks or unlocks it, and its name is
  beside it. TARGET turns the lines and numbers off, and NAMES the names, for a clearer picture. The page
  reports where its contacts are drawn (`rdr/cougar-scope-link.js`).
- **Lines, on these three and TAC**: a contact gets the closest button that's free. Once a second it looks
  for a closer one, and moves only if that makes the lines clearly shorter. For half a second after that, a
  press on the frame still goes to the contact that had the button. Each button with a line has a number,
  and so does the name of its contact, both in the contact's color. A number always belongs to the same button. Where names have no
  room, the number stays.
- **RWR** has LIST, the stock page's table of incoming missiles (`docs/advanced-rwr.md`). While it's shown,
  contacts only have buttons on the sides away from it, so that no line crosses it.
- **STAT** shows a squad's leader each pilot's fuel and munitions (`docs/flight-lead-page.md`), and what the
  picked pilot carries. It's drawn on the glass from the stock page's own model (`pages/stat/stat-rows.js`).
- **HSD** has two closer ranges than the other layouts' HSD: 2 and 5 NM in CEN, 3 and 7.5 in DEP. The HSD
  in the game's cockpit shows its own closest range meanwhile (`rdr/cougar-hsd.js`).
- **WPN** arms, steps through the weapons or picks one (when there are enough buttons), and changes the
  mode. FLARES and JAMMER select the countermeasure and use it for as long as the button is held.
- **TGP** always has CFG, its settings. WIDE and SINGLE are in there as well, for a part with no room for them.
- **OBJ** and **DOC** are drawn on the glass. OBJ folds and opens objectives, DOC zooms and moves.

## The menu

MENU covers the part it was opened from with every page and dialogue. Under each name is what that page
would say first (faults, a lock on the player, the selected weapon). A small frame, or a part of a
split, shows groups that open into their pages; a large one shows everything at once. In a split each
part has its own menu, and FLIP, which trades the two pages. In the middle are the saved views.
BACK names where it leads: the page under the menu, or the menu a group was opened from.

MENU held for 0.5 s goes to the page that part showed before, without the menu. Holding it again returns.
A press opens the menu when the button is let go, because until then it may become a hold.

**MAIN** is the menu as a page of its own. A new window starts on it, and so does a part that was split
off, until a page is chosen there.

## Dialogues

A dialogue is something to work through: SEL, ROUTES, SQUAD, TD, INBOX, HUD, KEYS, LAYOUTS, MODES, THEMES, MAP
CFG, TGP CFG, SETTINGS, EXTRAS, and MAP's REF. It opens as a window over the page, which stays visible
around its edge, and it takes every button of the frame until it's closed, in a split too. Closing it
leads back to where it was opened: the page, or the menu. Only LOAD in LAYOUTS and OPEN in EXTRAS
change the page.

- A list has buttons for its rows when they fit beside them, and the top-left rocker (or ▲ and ▼) moves
  the picked row. The other side has what can be done with that row.
- Anything hard to undo must be held for 0.8 s.
- Names are written with the frame's buttons in two presses a letter, or typed on the keyboard. The name
  that's there counts as selected: the first letter replaces it.
- KEYS binds a key or a joystick button, finds a function by pressing its button, and edits layers.
  While it waits for a key, `cougar-host.js` keeps that key from doing anything else.
- Importing a route, a theme or a key layer isn't here. CLASSIC's pages do that, with a mouse. Exports
  are browser downloads.

## Master modes

A master mode (`docs/master-mode.md`) sets up every screen, the filters and the combat mode with one press.

- A Cougar window's screen name is its profile, written the way the plugin writes names: capitals, no
  spaces, 12 characters. Two profiles that differ only after that count as one screen.
- `cougar-master.js` reports the name and loads the active mode's layout, by the rules in
  `shell/shared/master-screen.js`. It remembers per profile which press it has handled, so a reload keeps
  pages that were changed since.
- MODES applies, makes, changes and clears the modes. It gives layouts to the Cougar windows that are
  connected and to this browser's profiles, and shows the other screens without changing them.
- The LYT page of the other layouts lists a Cougar window as COUGAR and offers it Cougar layouts. That
  needs the view's name in `ScreenNames.cs` and in `pages/lyt/master-modes.js`.

## Pages, split and PIN

- **SPLIT** gives the upper page 60% of the glass and the lower one 40%. The top row and the upper side
  buttons belong to the upper part. FULL gives the part it's pressed in the whole glass. A layout saved
  with another split opens as 60/40 with its larger page on top.
- **PIN** steps through up to three saved views and the last one that isn't saved. The dots beside it
  show which. Pressing it twice saves the view, and holding it for 0.8 s clears the one that's shown.
- **Rockers** step what the page has to step (zoom, range, the selected row); their names are in the
  corners. In full view the lower two are brightness and contrast, a filter on this window that the
  profile keeps. Without rockers those are in LAYOUTS > THIS MFD. TGP CFG has a brightness and contrast
  for TGP's camera picture alone, on top of the window's; the profile keeps those too.
- **The game's cursor (SOI)**: each part is a surface. The focused one has an outline, up and down move
  between its buttons, and a page with a cursor of its own gets it.

## Page frames

Pages that draw themselves in HTML run in an iframe in the rectangle the labels leave free, one iframe a
page, kept when the split changes. MAP, TGP, RTD and SPD are the stock pages; the others are in
`shell/cougar/` and run the stock page's script on their own markup. `cougar-page-scripts.test.js` checks
that each loads everything that script needs.

- The AVN pages and AKF are forks, because in the lower part of a split the
  stock pages shrink (ADI and HSI are portrait SVGs scaled to the pane's height; ENG stacks engine
  cards over a fuel band, each squeezed flat) or bottom out at their vmin floors (AKF).
  `shell/cougar/avn/`: ADI and HSI reuse their stock styles and math and move only the readouts —
  `cougar-avn-layout.js` picks the stock arrangement or a wide one with the readouts in a column
  either side of the instrument, whichever draws it larger. The stock ENG page (0.84.0's per-engine
  rework) is split in two here: ENG and FUEL, two labels in the AVN group (`MAIN ADI ENG FUEL HSI
  SYS`), both `cougar-eng.html` (FUEL is `?fuel`) running `pages/avn/avn.js` unchanged on its own
  markup, each hiding the other half. `cougar-eng.js` wraps a few avn.js globals; the layout rules
  are pure and tested (`cougar-eng-layout.js`, `cougar-eng-contrast.js`):
  - ENG: the engine cards take the pane, throttle and heat share one line under them (across the
    middle of the card rows with more than two cards, each card kept on its side; label, bar,
    readout each; the bars as thick as their text, the above-MIL zone a layer under the throttle
    fill). Each card's status and HP are one pill (`OK 100%`, `FAULT 38%`) filled to the HP in the
    status colour. Each card places its two dials from its own space: side by side, stacked, or in
    opposite corners, whichever draws them largest; under 60px they become two full-width bars with
    the dial's scale marks (label and value above the top bar, below the bottom one).
  - FUEL: the fuel dial, tank bars and burn / endurance / range in one row, or in two sections (dial
    and readouts on top, tank bars below) wherever that draws the dial larger.
  - Bars show a faint scale behind a see-through fill; leading edges are white; fixed marks the
    fills pass (heat ticks, MIL detent) take black or white, whichever stands out against the bar
    under them. No text glow (also off on SYS's failure labels): it blurs small text.
  - The Cougar script decorates cards the stock code built before it loaded, since telemetry can
    arrive while the page is still loading.

  SYS runs `pages/afm/afm.js` unchanged and wraps its layout
  (`cougar-sys.js`; afm.js is a classic script, so its functions are globals every stock caller finds
  by name). Every pane is laid out across (`cougar-sys-layout.js`): the eight toggles as status chips
  on the left (the stock buttons, moved; with their icons where the pane has room, text where it
  doesn't; one column or two), the name and top-down drawing in the middle, and the weapons as a text
  list that scrolls by itself: a column on the right, or a band across the bottom (names wrapping,
  a pipe between two on one line) wherever that draws the aircraft larger, which in practice means
  full view. The front view and the pylon boxes are left out: in the
  stock stack the weapon boxes crowded the drawing out of the smallest pane entirely, and the
  toggles' large click targets serve nobody behind an OSB frame.
  `shell/cougar/akf/` runs `pages/akf/akf.js`
  unchanged on its own markup and sizes its text from the pane (`cougar-akf-layout.js`); below 300px
  it drops the title row and folds the stats into one line.
- BDF, PAL and MIS run the same way from `shell/cougar/md/`: each
  page's stock script on its own markup, one shared sizing rule (`cougar-md-layout.js`) and runner
  (`cougar-md.js`). Below 300px BDF/PAL put the faction and its stats on one line with one-line unit
  cells, and MIS puts its time and score lines side by side. A box whose content still doesn't fit
  (BDF's forces, MIS's description) scrolls by itself: a hold
  at the top, a slow glide, a hold at the bottom, back to the top. A wheel, touch or drag on it hands
  it to the user for 8 s, and so does a press on a SCROLL button.
- FCR and HSD are forks in `shell/cougar/rdr/`, both on one runtime (`cougar-scope.js`): the stock
  page script unchanged, its SVG cropped to the scope (HSD's crop follows CEN/DEP) between two text
  columns that mirror its own readouts (mode, range, azimuth limits, link and lock counts, the
  focused lock's data), wherever that draws the scope larger than the stock page
  (`cougar-scope-layout.js`). The stock scripts map clicks and the PAD cursor through a global
  `viewport()` (and HSD's cursor clamp through `scopeRectPx()`), so the runtime replaces those for
  the cropped viewBox; every Cougar page also watches its own size, since a window resize can arrive
  before a split change has finished.

## TAC

TAC (page id `tgt`) replaces the other layouts' TGT. It draws the enemies that matter for one task over
the map around the player, whose heading is always at the top; N marks north. The game's TARGET
SELECTION, with its filters and presets, is SEL.

- **Tasks**: WEAPON (what the selected weapon can hit), THREAT, AIR, SEAD, STRIKE, SHIPS.
- Each enemy has a line to a button that locks it, as on the scopes (Dashboards).
- **Range**: ZOOM − and ZOOM + step it by 2 km (1 NM), and go on while held. RESET goes back to AUTO, which
  TAC starts in. AUTO shows the task's nearest enemies, as many as
  there are buttons, from 5 up to 80 km. In THREAT it shows every threat. It goes wider at once when one no
  longer fits, and closer after everyone has been well inside the closer range for 3 s.
- A threat or a locked target outside the range sits at the edge of the map, pointing its way.
- Beside the name: its radar (searching, tracking or locking the player), whether its weapons reach,
  whether it's jamming. `?` means that nothing is known. A missile flying at the player is drawn with
  a wide, faint red line from the enemy that fired it. A thin one on top of everything runs from the
  player to the outer circle, toward the missile.
- An enemy that's no longer seen stays where it was, fading as it may have moved. While the player is
  jammed, positions jump about. Both follow the jamming signal alone, so they work whether or not the
  telemetry still sends positions.

**The threat score** (`tgt/cougar-tac-model.js`): an enemy earns points every second for a missile in
the air, a lock or tracking, jamming, weapons that reach, being near, fast or closing. The score loses a
fifth of itself every second, so it settles where the two are equal. Only aircraft, and other units with a
weapon against aircraft, earn points for a lock or tracking, so a radar station isn't a threat. THREAT
lists an enemy from 50 points and drops it under 20. The color changes every 20 points; above 100 it
pulses, together with its line, and 200 and 300 add to that.
In THREAT, holding an enemy's button for 0.5 s dismisses it: it's gone for 30 s and earns a tenth less
for each dismissal.

**Weapons** (`tgt/cougar-tac-data.js`): the telemetry doesn't say what an enemy carries, so a table has a
usual loadout for each type, taken from the game's files, and it always has ammunition. A missile earns
all its points when it would arrive within 20 s, the time needed to react and then maneuver, and fewer
with the square of the time beyond that. An aircraft that isn't in the table, such as a modded one,
earns none for its weapons and shows `?`.

**Who fired** (`tgt/cougar-tac-shooter.js`): the frame's missile warnings don't say, so it's worked out
from where the missile first appeared.

**The plugin's stubs**: `src/plugin/Telemetry/CougarTacData.cs` and `CougarTacWire.cs` are the place for
what the telemetry doesn't have (loadouts, speeds, line of sight, who is jamming). Every collector
returns no data and nothing calls the file yet. TAC reads the same values from the frame's `tac` block,
and uses a real one as soon as it arrives.

## Profiles

- The first screen asks which MFD the window is: a named profile, such as `LEFT`. LAYOUTS > THIS MFD
  changes it.
- Each window knows its profile from its URL: `/cougar?mfd=LEFT`. `localStorage` is shared by every
  window on one origin, so it cannot hold a per-window "current profile"; the URL can, and a bookmark or
  a browser session restore brings the right MFD back.
- A profile holds the pages, the saved views, the frame's button counts and label positions, and
  brightness and contrast, in the browser (`cougar-profile:<NAME>`). Its frame bindings are on the game PC.
- LAYOUTS saves the glass to the layout library the three layouts share (`shell: 'cougar'`). The SAVE LAYOUT
  and LOAD LAYOUT keys open it, on NEW LAYOUT or on the first layout, because the popups the other layouts
  open need a mouse. Its SOI row says which parts of the window the SOI keys go to, which a layout keeps.
- KEY in LAYOUTS and MODES opens the binds of the picked layout or mode. Only the first five layouts can
  have a key.

## Setting up a frame

A window with a new profile starts here. The steps are drawn over the names of the frame's buttons
(`cougar-wizard.js`), and need the mouse, because the frame isn't bound yet:

1. **Count**: how many buttons are on each side, and whether there are rockers.
2. **Labels**: moves a side's labels along that side, and brings them closer together or further apart,
   until each is level with its button. A moved label doesn't change what its button does, or which part
   of a split it belongs to.
3. **Bind**: asks for each button in turn (OSB binding). Without the game it waits, and goes on by itself
   when the game connects.

A reload in the middle starts the setup again. LAYOUTS > THIS MFD > FRAME opens it later (SET UP), or
one step of it (LABELS, BIND).

## OSB binding

- The plugin does the reading: Rewired already sees each frame as a joystick, and `JoystickIdentity`
  tells two identical frames apart by instance GUID. The browser Gamepad API cannot reliably do that.
- `Stores/CougarBindStore.cs` (`com.roque.NOXMFD.cougar.json`, beside the BepInEx config) holds, per
  profile name, the paired frame (`guid|name`) and the device button of each input: `T1`..`T12`, the same
  for `R`, `B` and `L`, and the rocker halves `tl-`..`br+`. Keys count from the left on the top and the
  bottom, and from the top on the sides. A profile is one frame: its first bind pairs it, a button from
  another frame is refused, and a button that is already bound is a conflict unless forced (moved).
  Re-pairing keeps every button. The rest of a profile stays in the browser. Unit-tested
  (`tools/tests/CougarBindStoreTests.cs`).
- `Input/CougarFrames.cs`, polled each frame from `MissionLifecycle` (main menu too), finds each paired
  frame among Rewired's joysticks (`CougarFrameLogic.Find`: by instance GUID; by name only when exactly
  one device of that model is connected, so two identical frames are never guessed apart) and turns each
  bound button's change into a numbered press/release (`CougarPressLog`). While the wizard has a capture
  armed it relays nothing and reads joysticks with the game unfocused, as KEYS' own capture does.
- Commands: `cougar.arm` (wname = profile, bind = input or `pair`), `cougar.cancel`, `cougar.force` (bind
  the reported conflicting button anyway), `cougar.set` (index = button, -1 clears: the wizard's
  undo/redo), `cougar.clear`.
- SSE: `cougar` (bindings plus live state: connected frames, the capture's result) and `cougar-press`
  (every press/release since the connection last sent). `telemetry-source.js` relays both to the shell.
  The shell acts only on its own profile's, and ignores a key above the frame's button count.
- **LAYOUTS > THIS MFD** shows the frame (name, connected or not, how many inputs are bound), with BIND
  for that step of the setup (`cougar-wizard.js` over `cougar-wizard-model.js`) and PAIR for one press on the frame
  that should drive this profile. It marks each button of the frame in turn, and the player
  presses it. A key can be skipped. A rocker half can't, because pages put stepping there. The wizard's
  own buttons (BACK, REDO, SKIP, DONE) need the mouse, because the frame is what it's asking about.
- In flight the frame follows the game's focus like any joystick: with UNFOCUSED INPUT off (SETTINGS), a
  click in an MFD window stops the frame until the game is focused again. The wizard says so.

## Open questions

- Whether air-defense guns should use their own maximum range in the threat score.
- Whether TAC should learn a type's loadout from the missiles it's seen to fire.

## Live-game verification

To check in the game, with a real frame:

- Binding: two identical frames bound and kept apart across a game restart and a USB replug, bindings
  saved by an earlier build, and a frame with more than five buttons on a side.
- Setting up: a new profile's three steps, and labels lined up with the buttons of a real frame.
- Presses: each button does what the label beside it says, and holds work (PIN, CLEAR ALL, FLARES and
  JAMMER for as long as they're held).
- TAC against live enemies: whether the scores list what is dangerous, the shooter that a missile is
  matched to, and TAC while jammed.
- The map under TAC: that enemies stand on the right place of it.
- TAC's AUTO range: whether it changes too often in a fight, or stays too wide.
- FCR, HSD and RWR: that each line ends on its contact while the scope moves.
- KEYS: capturing a key and a joystick button, and that the key does nothing else meanwhile.
- SQUAD, TD and INBOX with a second player.
- ENG and FUEL against a live engine, since `avn.js` passes the throttle readout through the paint
  functions `cougar-eng.js` wraps.
- Master modes: one press changing two Cougar windows, the filters and the combat mode together, and a
  Cougar window beside a CLASSIC one.
- STAT with a second player, and RWR's LIST under fire: whether the scope is still large enough beside it.
- How often it redraws with many contacts, and whether that costs frames on the game PC.
