# Ticket to Ride — progress

## START HERE
2026-12-30 (data-version 38, app.js ?v=35): **Find players** in the Online sheet beside Join (the kit's `findPlayers()`, wired in `Play.findPlayers()`; the list has its own listener object so looking isn't being in a room; no name saved yet = the Join sheet opens with the code filled in). A **failed online save is said again** in the toast until a save gets through (`sayUnsaved()` reads `snap.problem`; being offline, a lost room and a friend's own trouble are left out); a Start that couldn't be saved says why. Check: `node tests/unsaved.ui.mjs [shotDir]`. `VERSION` still 1.27.
2026-12-30 (data-version 36): **profile kit 2.4.3** copied in unchanged; the phone's Back closes My stats, the rules and every sheet (`backCloses` in `js/app.js`; on the leave box = Keep playing), except the sheets that must be answered (`data-modal`). **Blue/orange buttons stay readable when pointed at or just tapped** (contrast was 1.2; a new filled button class needs its own hover rule). Checks: `node tests/back-ui.mjs [shotDir]`, `node tests/hover.ui.mjs`. `VERSION` still 1.27.
2026-12-30: **game-pwa 1.5.0** copied in unchanged (no more false "New version"); data-version 34, pwa.js ?v=34. `VERSION` stays 1.27 on purpose: it tags Hard games in the game log (`hard@1.27`), so bump it only when the game or a computer changes.
2026-12-15: **plan only, nothing built** — near-unbeatable "Expert" computer: [docs/expert-computer-plan.md](docs/expert-computer-plan.md) (determinized search + value net, outside work, measured engine speed, Tim's questions a–e).
2026-12-14 (v1.21): **game log + challenge games** (profile kit 2.0, copied unchanged). `Play.logSync()` in `js/app.js` runs on every `Play.render()`; names and per-game numbers are `LOG`/`details` in `js/profile-ttr.js`. A challenge game has no Undo, Hint, Study, ticket chances, "Best set", likely-ticket guesses or unseen counts. Test: `node tests/challenge-ui.mjs <url> <outDir>`. Online recording not checked on live Firebase.
Read order: this file → `CLAUDE.md` → `docs/rules-check.md` → `docs/ideas.md`. Last updated: 2026-11-27 (fit pass, v1.20, cache `?v=25`, see Status). Before that 2026-10-28 (wave 3, app v1.17, cache `?v=22`: **Germany map** (35 cities + 5 countries, 110 routes incl. 2 triples, 89 tickets short/long mix, 60 passengers with 20/10 majorities; data in `tools/build-maps.js` + `tools/src/germany.*.txt`, `tests/germany.test.js`, `tools/germany-check.mjs` 85/85); **house rules** in Settings, off by default (globetrotter, free locomotives, doubles in 2–3 players; `tests/house.test.js`); **5 learn videos** in the Rules sheet (oEmbed-checked); whole ticket names (`fitTickets`); replay pause/step; sideways board fills the height (`tools/w3-check.mjs`). Europe re-checked, no change; Europa 1912 skipped (no exact list). Tests 114/114. Earlier: 2026-10-27 (v1.15 follow-up: leaving a game vs computers after your first move (New game, Daily, guided game, Settings Clear) counts as a loss in My stats, `Play.abandonGame()` + `S.play.moved`; never the guided game or online; a Daily counts from the start as before; the Leave sheet adds "and counts as a loss" when it will (wording not Tim's, flagged; not screenshotted); `tests/quit.test.mjs` (WebKit 393, seen failing on the old build); build 17. Before that, improve pass: open on Play, PWA, Hard AI, guided game, My stats, Undo/Replay, locomotive).

## Goal right now
Tim: "Ticket to Ride and all the variants is something that I think is great". Phase 2 (his words): "build regular play online with a computer or other online players for all the games and their common varients that match exactly the play of the in-person game ... Make sure to get everything right like rules and artwork and specific numbers of cards, routes, details, etc."

## Status
| Part | State |
|---|---|
| Table (companion for a real game) | built: tap routes, live scores, ticket chances, keep/toss advice, pass-the-phone privacy, final score |
| Play vs computers | built: Easy/Medium/Hard, hint, study mode, score race, unseen-card counter, live longest, rival ticket guess |
| Online rooms | built: Play → Online → Create room / Join (5-letter code); seats Friend or Computer; reload resumes. Uses the shared `_online` module (Firebase `th-board-games`, free) |
| Lab | built: paths, points per train, busy routes, blocking/detours |
| Maps | USA (Classic, 1910, Big Cities, Mega), Europe, Nordic, India, Switzerland — rules sourced in docs/rules-check.md |
| Variants | ticket decks per map; Settings → Rules → "Longest route bonus" switch (house rule) |
| Learning | guided first game (`js/tutorial.js` on shared `_coach` 1.0.0; offered once on the Play setup, also Play setup + Settings buttons) and a Rules sheet in our own words |
| My stats | shared `_profile` 1.0.1 (`js/profile-ttr.js`): rated vs computer unless Hint/Undo/Study ("with help"), 12 achievements, Daily game (rotating map, vs Hard; leaving it = loss); tutorial game not recorded |
| Undo / Replay | Undo vs computers (stack of 60 snapshots, takes back the computers' moves too); Replay after the game shows claims in order (status Stop button, Scores sheet button) |
| Home-screen app | shared `_pwa` 1.1.0; first visit opens on Play; cache `?v=15` / app v1.14 |
| Fit pass 2026-11-27 | done (v1.20): rival counts 9.5–10.5 → 12 px, sideways rival names 1–2 letters → whole, ticket points 11.5 → 12.5 px, 320 face-up 24 → 28 px wide, laptop tickets in the right column (6 of 6 visible, was 4 + scroll). Check: `node tests/fit-ui.mjs [url]` (484 checks, old build failed 78) |

Measured computer strength (data/strength.json, 1000 games per pairing, 2 players, seats rotated, 2026-10-27; Hard was 61/72/60/69/65% before):
| Map | Medium beats Easy | Hard beats Medium |
|---|---|---|
| USA | 75% | 68.8% |
| Europe | 84% | 71.5% |
| Nordic | 81% | 67.6% |
| India | 89% | 78.4% |
| Switzerland | 69% | 67.8% |
| Germany (2026-10-28) | 92.5% | 66.3% |
Hard = Steiner-style plan from every ticket start + own ticket-choice knobs (`HARD`/`MED` in ai.js). Tried and dropped: mid-game ticket draws by expected value (Hard fell to 27–58%), blocking rivals' paths (50–58%). Test: `tests/ai.test.js` "≥65% on USA and Nordic".

## Authorized next steps
- (2026-10-19) none beyond the phase-2 brief; the manager merges and reports.

## Standing instructions
- "Phone layout: the map fills the screen, controls in the leftover space."
- $0, no copyrighted art or rules text, choices live in Settings, short labels, "?" explains why.
- "some games have maps and whatnot you can zoom in and out of often. Make it so that there is only an auto zoom that automatically fits the whole board in sight and then you can zoom if you want with easily reseting back to auto mode." (2026-10-20, same in Risk/Pandemic/Carcassonne): auto is the default on load, new game, map change, tab return and rotation; no other zoom modes or saved zoom. Exception (manager, round 2, 2026-10-21): phone portrait Play opens a little zoomed in (names ≥ 9 px) on your tickets, with the fit button one tap from the whole map.
- "add opptional sounds you can add to the games that reflect what's happening in the game accurately as well as win celebrations, and other fun annimations to go along with everything. Just make sure everything is customizable in the settings so the user can play as preffered." (2026-10-20, all games)
- "the map of the US in TTR looks nothing like the US. Fix this and any other similar problems accross the games" (2026-10-20): every board must read as the real place at a glance; land clearly stands out from sea and lakes.
- "Could you focus on making each game perfect especially in scenarios that the game doesn't expect or are a little weird." (2026-10-20, all games)
- "for a lot of the games the cards or board layout is too small to easily see what's going on. Some games just need small design imporvements like filling the screen with the board view and fitting the cards and other things in the empty space, some have severe errors like TTR. Fix this so the view of what's happening and where everything is is very clear. Consider parts of the board that are dense in what's happening and if the user can reasonably see it." (2026-10-20, all games)
- "could you also make sure that each of the games also have a look to them so that the game (either board or card layout) looks almost identical to how the board or card layout looks like in real life, so it's easy to understand if you've already played it before, and also so it feels more like you're actually playing in real life rather than you're playing it online. Even things like how youre cards or other things are laid out infront of you, make it look like they are actual cards laid out similar to how it looks like in real life. Make the decks look like actual decks. Make the board have the same design as it does in real life with the same layouts. It should look kind of like you're looking through a camera that is connected to a user's glasses that is playing in real life (not actually, but the layout and style of everything should be similar)." (2026-10-20, all games)

## Traps
- 2026-12-01: My stats tabs carry `data-tab` too; `js/profile.js` now stops that tap from reaching the page's tab handler (it added a Back step and jumped to Play). Keep it when re-copying the kit.
- **Kits re-copied 2026-10-28 (sweep, 2f59d08, build 23 / v1.18):** game-coach 1.2.0 (offer uses `place:'auto', avoid:['#p-start']`, measured clear of tab bar + Start at 393x659/320x568/659x393) and game-pwa 1.4.0 (pwa-check 18/18). Settings 320 px: no sideways scroll.
- **Kits re-copied 2026-10-27 (kitfix):** game-coach 1.1.0 (rules tabs wrap instead of scrolling sideways; a note beside a tall target keeps title + 2 lines + buttons) and game-pwa 1.3.0 (`data-extra` on the pwa.js tag caches files loaded later by script). Copies stay byte-identical to `../_coach` / `../_pwa`.
- **online.js cache stamp:** every import of `js/online.js` uses `?v=f6b7aa0c`, the `_online` content stamp (c9fdee1, 2026-12-30: 2-digit room codes, a failed write comes as `snap.problem`; no longer `VERSION`). After a re-copy: put the new stamp from `node ../_online/tools/stamp.mjs` there, bump the importing file's `?v=` (and pwa.js `data-version`), then `node ../_online/tools/stamp.mjs --check .` must say OK.
- `js/online.js` is a verbatim copy of `../_online/online.js`. Don't edit it here. Same for `js/fx.js` (copy of `../_fx/fx.js`); game-specific sound logic lives in `js/sfx.js`.
- fx.js's switch colour beats the game's (same specificity, injected later): style.css re-sets `.fx-set .switch` to the app's blue. FX.celebrate plays its fanfare internally, so a spy on FX.play doesn't see it (tests count `FX.stats.plays`).
- fx.js 1.0.3's Effects speed uses `data-fxspeed`, so it no longer clashes with Computer speed's `data-speed` (measured: tapping Normal/Fast leaves Computer speed on Slow). `js/table.js` + `css/table.css` are verbatim copies of `../_table/` — don't edit them here; table.css must load before style.css (`.tbl-surface` sets `position: relative`; style.css re-sets `.view.tbl-surface` absolute) and defines `--ink`, so the app's map ink is `--print-ink`.
- The board sits inside a printed frame (`--frame`, 11 px phone / 18 px laptop): `svg.board` is absolutely inset by it. Anything measuring "the board area" must use the svg's rect, not `.board-wrap` (zoom-check's probe was changed for this). Under heavy machine load headless WebKit runs at 1–2 fps and zoom-check's glide waits fail a few checks (main fails the same way); with 4× waits it passes 201/201.
- Views hold deck **sizes** (numbers); `T.legal()` wants arrays. ai.js wraps this (`legalIn`). The online screen uses `TTROnlineGame.asState(view)`, which fills hidden decks with stand-in cards. Null fillers made the pre-send check refuse every deck draw, which stalled online games (fixed, with a test).
- Medium used to pick tickets by raw points, which made it no better than Easy on Switzerland. It now uses the same expected-points ticket choice as Hard.
- phone-view takes its screenshot before `--eval`. For after-eval screenshots use a Playwright script. In `--do`, `wait:` takes a CSS selector; use `waitms:N` for time (a `wait:1500` silently does nothing useful).
- Guided game: the deal is `TTRTutorial.GAME` (USA seed 69, you + Easy); `tests/tutorial.test.js` checks it still gives 3 green cards and a claimable green route. Engine/deck changes can break it: re-search with a seed script. The coach hides under any sheet except the ticket sheet (`sheet.dataset.kind = 'tickets'`); openSheet calls `COACH.update()`.
- Bump every `?v=` and `data-version` in index.html (and VERSION in app.js) whenever a js/css file changes, or home-screen installs keep the old file.
- Profile kit: `draw: true` wins over `won`; a shared win is recorded as a draw.
- Headless WebKit logs "firestore ... access control checks" page errors when a page reloads mid-listen. This is noise from the aborted channel.
- `git worktree remove` hit "Permission denied" on OneDrive. The weekly sweep cleans up leftovers.
- Map art: `node tools/build-maps.js [ids]` needs Node 22+ and `npm install` (dev deps world-atlas, us-atlas, d3-geo, topojson); Natural Earth lakes are fetched once into `tools/cache/` (gitignored). It prints per map: art size, how far cities were nudged, the warp's min area ratio (must stay > 0, else it folds) and cities whose real spot is in water. `tests/art.test.js` checks every city is on drawn land.
- Douglas-Peucker on a closed ring (start = end) has no base line and drops the whole ring; `toPath` splits at the farthest point first. That bug silently erased the Nordic mainland once.

## Decisions
- Online: the host's browser holds the full state and runs the computers (shared-module design). Each player receives only the public view plus their own hand and tickets.
- Online seats that are left open become computers at the level picked when the room is created.
- Study mode is off in online games: it would show other players' cards.
- 2026-11-27, fit pass: on a laptop `.mytix` is moved by `placeTickets()` (app.js) into `.deal` between supply and panel, 2 per row, scrolls inside itself past ~9; a phone keeps it in `.mine`. Phone rival chips always put the counts on their own line. Sideways face-up cards stay 25 px wide (the side column is as narrow as lets the map fill the height); 320 face-up raised to 28 px (play-layout-check cap 37 → 43).
- 2026-11-25, Catan lessons (8bba7ea, v1.19): on a live finish the last claimed route stays highlighted for 5 s (2.5 s on Fast), the status line says "X wins!", and the winner's plate glows gold (`Play.finaleCheck`/`Play.ending`, `body.finale`). After that the Scores sheet opens. Random first player, ticket reveal and no-scroll were already fine.

## QA (fresh agent, 2026-10-20, live site)
- Fixed: phone taps on 28–59 short routes per map were swallowed by city taps (now 0 of 478 fail, measured by tapping every route's middle in WebKit); routes under the zoom buttons; Start racing a map load; Table's first "Drew tickets" capped at 3; 4–5 player chips cut off; online lobby/join polish.
- Fixed in the design pass: Table final score with "Just mine" now lists you first and crowns nobody (rivals' tickets are missing).

## Design pass (2026-10-20, Tim: "review them again for design improvements especially visually")
- Map: city names grow to ~8.5 screen px on a phone (`--lf` set in board.js `setVB`, boxes sized at LABEL_MAX so the fit view never cuts a name); land is one smooth shape (canvas blur + threshold, `smoothLand`, vector fallback); claimed routes are solid fatter trains; black spaces outlined; double-track gap 6.5 → 7.5.
- Phone panel: one-line chips, shorter cards (`preserveAspectRatio slice`, art cropped), one-line ticket rows, My tickets moved above Unseen/Longest. Deck/ticket piles look like card backs; the turn chip is outlined warm.
- Claim sheet: route glows (`Play.claiming` → `sel`) behind a light scrim; laptop sheets sit over the side panel (Settings: centred).
- Measured: every route's middle tapped at 393px on all 5 maps, 0 of 478 missed (before and after). Before/after screenshots: scratchpad `ttr-design/before|after` (session acb6c2a0).

## Design pass 2 (2026-10-20, Tim: "I know the ticket to ride needs quite a lot to work")
- Map (board.js): spaces 10.5 wide on a dark track bed (one bed per city pair, so double routes read as a pair); claimed = fat train on a dark casing with a shine; tunnels = rail ties; ferries = dashed sea-blue band + light loco badges; land lighter, sea blue-black; lakes enclosed by land are filled (flood fill in `smoothLand`, ferries keep theirs); labels stop growing past ~12.5 px when zoomed.
- Pan/zoom: pinch zooms + pans with the fingers (anchor error 0.05 map units, measured), flick coasts, zoom buttons and focus glide; one 40 px zoom group (fit view reserves 48 px for it).
- Cards: cream edges, count badge in the corner, 2+ shows a little pile, card-back deck/ticket piles (tickets warm). Claim sheet: mini cards per payment + chevron; laptop sheets sit low in the panel. Settings → "Colour-blind marks" (off by default): shapes on map spaces (zoomed) and card corners.
- Measured: 75/75 tests; 393 px + 1280 px screenshots of 15 states incl. all 5 maps (scratchpad `design/ticket-to-ride-2/before|after`, session acb6c2a0), no page scroll, no overflow, no console errors; route taps at 393 px: 477/478 (the miss is India Bombay–Calicut tapped exactly where Guntakal–Mormugao crosses it; LANE kept at 7.5 because 8+ caused New York–Washington misses).

## Real maps (2026-10-20)
- Every board draws Natural Earth (public domain) coastlines, lakes and country borders (USA also faint states), projected Lambert conic per map; cities sit on their real projected spots, nudged apart a little (mean 1–19 units), and the same thin-plate-spline warp bends the land. Art is `maps/<id>.art.json` (19–84 KB), loaded beside the map JSON; without it the old smooth blob draws.
- Colours: land #2f3a52, coast #5a6d94, sea #070a11, lakes #080c15, Switzerland's neighbours #1a2130. Swiss lakes widened 7 units (routes run on their shores); Neuchâtel's spot moved ~1.5 km inland for that.
- Measured: 80/80 tests; route taps 477/478 at 393 px (same as before); screenshots scratchpad `design/ticket-to-ride-maps/before|after|review` (session acb6c2a0); blind reviewer named all 5 maps, no major errors (Kathiawar and parts of Lake Geneva sit under track beds).

## Auto zoom (2026-10-20)
- board.js: one mode. **Auto** = whole board (routes + names at the size they're drawn + 6 px margin) centred and as big as fits, 48 px kept clear on the right for the buttons; re-fits with a glide when the board area resizes; one-finger drag does nothing in auto. Pinch / wheel / + zoom by hand (max 6× the fit); drag pans clamped to the board; zooming out to the fit, the ⤢ button (dimmed in auto, lit warm when zoomed) or a double tap on empty board = back to auto. Rotation, tab show, map change and Start reset to auto (app.js `makeBoard` / start handlers call `toAuto`). Unused `focus()` removed.
- Check: `node tools/zoom-check.mjs [url]` (Playwright WebKit from ~/.claude/tools; serve the folder first) — 201 checks over 5 maps × 393×659 / 659×393 / 1280×800; old build failed 51. Screenshots scratchpad `design/ticket-to-ride-zoom/before|after` (session acb6c2a0).

## Sounds & effects (2026-10-20)
- `js/fx.js` (shared, unchanged copy) + `js/sfx.js`: `diff(prev, next, me, map)` turns any two states into events (local move, computer move, online snapshot alike), `fire()` plays them paced with animations. Settings → "Sound & effects" (FX.renderSettings). v1.7, cache ?v=8.
- Event → sound map: train card drawn (deck or face-up, anyone) = `cardDeal` + card flies to your hand slot / rival's chip · route claimed = one wood `place` clack per car (75 ms apart, cars drop in one by one) + `train` whistle for 5+ · tunnel = 3 `cardFlip` · tickets drawn = `cardSlide` (rival: ticket pile flies to chip) · tickets kept = `cardFlip` · station = `place` (low) · three locos flushed = `shuffle` · new game = `shuffle` · your ticket finished = `ding` + "+N" float · last round = `alarm` + warm flash · becomes your turn = `turn` chime + flash · refused move = `error` · Table: claim as above, remove/undo = `slide`, tickets added = `cardSlide`. Rivals/computers same sounds at 0.75 volume.
- Game over: `drumroll` while Totals count up, longest-route bonus = 'big' sparkle at your Longest cell, then win (confetti in winner's colour) / lose. Table final: count-up; confetti for the winner only with "Pass the phone".
- Verified: `tests/fx.test.js` (5 tests, failed first on the old build) + 85/85 suite; Playwright WebKit run (scratchpad `fx-check.mjs`, session acb6c2a0): no console errors, no overflow, no page scroll, Animations off = 0 overlays and no canvas. Screenshots scratchpad `design/ticket-to-ride-fx/`.

## Real-table look (2026-10-20)
- Play is a wooden table seen from your seat (shared `_table` kit 1.0.0 + `js/tabletop.js`): rivals' seats on the far side (name plate + score, fanned card backs with count, face-down tickets, shrinking heap of plastic trains), the board as a physical board (parchment map, red city dots, Georgia names, dark printed edge with the 0–100 score track and a wooden disc per player that moves round it), the supply beside it (ticket deck, 5 face-up mini cards 44:67, train deck whose thickness follows its count, messy discard pile of the last cards paid), and your seat at the near edge (plate, train heap, Europe stations, tickets as cream cards with a mini map, hand fanned by colour with a count tab per colour).
- Phone portrait: rivals → board (auto-fit inside the frame) → supply row → status strip (Your turn · Hint · Notes) → tickets + hand. Notes opens a sheet with unseen/longest/study/log. Phone sideways: board left, the rest in a 300 px column. Laptop ≥900: rivals across the top, supply in a 2-column stack beside the board, my seat below, helpers in a 330 px side panel.
- Animations: drawn cards are dealt from the deck (face-down to rivals, face-up to you), cards paid for a route fly to the discard pile, a refilled face-up slot flips over in 3-D, score discs slide round the track. Table (companion) and Lab views also sit on the wood with the framed board.
- Research: scratchpad `table/ticket-to-ride/real.md` (session acb6c2a0). Before/after shots: scratchpad `table/ticket-to-ride/before|after` (phone 393×659, desk 1280×800, land 659×393, small 320×568 × setup/mid/late/over/table) — no page scroll, no overflow, no console errors. Two read-only review passes; fixed: claimed trains vs printed spaces, smaller phone zoom, heap shrinks with count, thicker decks, ticket deck set apart, discs inside the track, tickets fit 2–3 across.
- Not done (reviewer asks): the printed route-points chart (1/2/4/7/10/15) in a board corner; a fanned ticket stack instead of a scrolling row past 3 tickets.

## Edge pass (2026-10-20)
Tim: "Could you focus on making each game perfect especially in scenarios that the game doesn't expect or are a little weird." 69 scenarios tested (list + evidence: scratchpad `edge/ticket-to-ride/scenarios.md`, session acb6c2a0), 14 failed, all fixed:
- Stuck player (no cards or tickets to draw) had no way to move: now "Nothing left to draw" + Pass; everyone passing in turn ends the game (not in the rulebook, see rules-check).
- Dead heat said "You win!": now "Tie: You and Red", all tied rows crowned (Table: "Final score · tie").
- Station paid with −1 locomotive gave a free card (engine now refuses non-whole payments).
- 5 players at 320 px / phone sideways / laptop at 200%: rival seats overflowed 15–20 px; four rivals now get compact seats (`.rivals.tight`).
- Same game in two tabs: the stale tab wrote an old turn back. Tabs now adopt each other's saves (`storage` event); computers wait while a tab is hidden.
- Also: empty deck button disabled, station mode cleared after drawing, Table chips show names at 320 with 4–5 players, Table status line no longer wraps word by word, "1 cards".
- Verified: `tests/edge.test.js` (4 of 5 failed on the old code) + 90/90; Playwright WebKit `ui.mjs` 39/39 after (14 failed before), `twotabs.mjs`.

## Visibility pass (2026-10-20, v1.10, cache ?v=11)
- The map was never stretched (aspect error 0%); the frame was: on laptop/sideways the board frame filled a cell of another shape, so the map covered only 21–66% of its frame. Now app.js `sizeBoards` sizes the frame to `board.ratio()` (wood shows around it) on laptop and sideways; sideways Table/Lab/setup put the board left, panel right (chips wrap 2 per row there).
- Zoom control: only + in auto, in a free map corner (board.js `freeCorner`, else the old right strip); − and ⤢ appear once zoomed. City names use the real measured font width, stay inside the board, avoid cars and each other.
- Crowded tap (two routes / route+city / two cities within 7 screen px): the map glides in 2.6× around the finger first (`magnifyAt`). City taps count only where cities are used (Table station mode, Play station mode, Lab ends) via `cityActive`.
- Measured (before → after): phone Play map 14% → 19–21% of the screen, names 5.5 → 6.1–6.4 px; phone Table 14% → 29%; sideways Table 6.5% → 27%; laptop Table map fills 51% → 93% of its frame. Route tap sweep 478/478 in WebKit and Chrome (232 need one magnify). zoom-check now 226 checks (new: frame fill > 80% sideways/laptop, − and fit hidden in auto; it waits for glides to settle); old build fails 24. Shots + audit: scratchpad `vis/ticket-to-ride/before|after|audit.md` (session acb6c2a0).

## Visibility round 2 (2026-10-21, v1.11, cache ?v=12)
Manager, for Tim ("the after-shots still waste space"): laptop deck/face-up/ticket deck into the right panel and the map as tall as fits; phone rival counts folded into the seat chips, face-up row ~25% shorter, map shown bigger with a slight pan (fit button = whole map), names >= 9 px; same at 320.
- Laptop ≥900: grid `riv | deal` / `board | deal` / `mine | deal`, `.deal` (wrapper of `.supply` + `.panel`, `display: contents` on phone) is the 290 px right column; rivals are one-line chips (counts inline); bottom row = plate · hand · tickets (tickets take max-content). Heights ≤840 get a smaller hand (card-w 42).
- Phone portrait Play: `Play.homeLabelPx()` = 9 asks board.js for a home scale ≥ 9/LABEL_MAX (capped at MAX_ZOOM×fit), centred on `Play.focus()` (my unfinished tickets' cities); this "home" view counts as auto. Fit button shows (`.zoom.crop`) and toggles whole map ↔ home. One-finger pan works in the cropped home. sizeBoards uses `board.homeBox(w)` for the height. Rival seats are chips with `.cnt` (cards · tickets · trains) everywhere; landscape chips two per row. LABEL_PX 8.5 → 9.
- Measured (before → after, late 5-player game, WebKit): laptop 1440 map 36% → 49% (board with frame 56%), 1280 31% → 47% (55%); phone 393 map 19% → 33%, names 6.1 → 9 px; 320 map 9% → 25%, names 3.5 → 9 px; face-up cards 62 → 46 px (393), 49 → 37 px (320). Check: `node tools/play-layout-check.mjs [url]` (24 checks; old code failed 10). Also 90/90, zoom-check 226/226, tap sweep 478/478; shots scratchpad `vis/ticket-to-ride/after2` (session acb6c2a0), 40 shots, no scroll/errors.

## NOT verified
- Fit pass (2026-11-27): real iPhone; phone tickets past 2–3 still scroll sideways in my seat (kept: map height first); rival names on a 393/320 phone show 5–8 of 11 letters (ellipsis); phone-sideways face-up cards 25 px wide; laptop hand cards small (42–50 px) because the board takes the height. Tim's call: whether tickets in the laptop right column look right to him.
- Wave 3 (2026-10-28): Germany passenger counts per city and which border dot shows a country's passengers rest on one rules source (docs/rules-check.md "Not confirmed"); Kiel–Stuttgart ticket is 17 though the shortest path is 16 (all sources say 17, kept). No real iPhone; an online Germany room not tried live (engine path tested in node). Tim's calls: passenger dot size/look, Germany not in "Grand tour" achievement or the Daily rotation, the laptop board is narrow because Germany is tall.
- Improve pass (2026-10-27): offline play only has maps visited before; the locomotive run seen paused in a screenshot (headless), not at full speed by eye; Replay and Daily never played through to the end on a real phone. Reviewer leftovers (Tim's calls): last computer move not shown in the status line, replay has no pause/step, ticket names truncated in the hand, phone landscape leaves ~50 px wood beside the board, zoom buttons can sit over a city name, rules are text only.
- Visibility round 2: real iPhone; the zoomed phone home view cuts names at the map edge (pan or fit to see them) and the zoom control can sit over an edge name at 320; at 1280 a 5th+ ticket and the tickets "?" scroll sideways; laptop hand cards smaller than before; phone sideways names stay ~7 px (sideways not in the brief).
- Visibility pass: real fingers on an iPhone (magnify-on-crowded-tap feel); 320×568 Play map still ~10% of the screen (names ~3.5–4 px) because rivals/supply/hand need the height. Reviewer leftovers not done: North-East USA names now sit inland (New York beside Pittsburgh; pushing them into the sea shrank the phone map 19→17%, tried and reverted); Zürich/München names touch; laptop Play board size shifts a little between states (grid row follows the hand); laptop layout rearrangement (market/tickets into the side panel) is Tim's call.
- Edge pass: two tabs on a real iPhone (sync measured with two Playwright pages); the Pass button in an online room (engine path same as local, not run online); zoom-check not re-run (Lab layout untouched).
- Real-table look on a real iPhone; the hand-fan and deal animations by eye at full speed (headless ran at 1–2 fps); (Europe stations and 5-player seats at 320 px now checked in the edge pass.)
- Sounds by ear (Playwright WebKit on Windows has no Web Audio; sound gating measured in node with a fake AudioContext). Car-by-car clack seen only as running animations, not caught mid-drop in a screenshot. Online sounds from snapshots tested in node only (view diffs = local diffs), not with two phones.
- Auto zoom with real fingers on an iPhone (synthetic pointer events only); route-tap sweep (477/478) not re-run after the auto fit got slightly bigger.
- Real maps on a real iPhone screen (land/sea contrast judged in headless WebKit screenshots only); Tim's eye on the new land/sea colours.
- Design pass 2 on a real iPhone: the flick/pinch feel was measured with synthetic pointer events in WebKit, not real fingers.
- Online play with a real second iPhone (verified only with two headless WebKit iPhones against the real Firebase project).
- Online rooms of 3–5 people (only 2 tested end-to-end; the game object is tested for every count in node).
- How the hint `why` wording reads to Tim.
- Design pass on a real iPhone (checked only in headless WebKit at 393px); the land image's soft edge at high zoom.

## Rejected / parked
- Ideas 12–17 in docs/ideas.md (parked, reasons there).
