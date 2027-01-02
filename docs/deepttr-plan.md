# DeepTTR as our top Ticket to Ride computer on the USA map: measure first

## NEXT STEP (2027-01-02)
**State: built on branch `expert-level`, ready for the auditor and the lead's merge. Not on main, not live.** On the USA map
with the classic tickets "Expert" plays DeepTTR's small net at 2 to 5 players; everywhere else it is v2.3 as before.
Everything about the build is under "On the site".

1. The auditor reads the branch; the lead merges (app.js ?v=41, style.css ?v=30, data-version 44; `VERSION` stays 1.27).
2. After it is live: one game on Tim's iPhone. A real iPhone could not be tested here.
3. The auditor's changes to 76a00ea are in: no false loss, a limit on loading, strength line and rating measured anew.

Don't push to `deepttr-run/hard` again: its games are played and read. Outside code runs only on GitHub runners
(`deepttr-build`) and in page tests.

## Results (measured 2027-01-02)
**Screen, run 53285230751, read once. Against Expert v2.3, exactly as on the site:**
| Players | Games | DeepTTR wins | Fair share | 95% range | Wide range (decides) | Points |
|---|---|---|---|---|---|---|
| 2 | 200 | 85.3% | 50% | 80.4 to 90.1 | 79.3 to 91.2 | 128.6 to 101.5 |
| 3 | 120 | 67.5% | 33.3% | 60.3 to 74.7 | 58.7 to 76.3 | 124.2 to 104.3 |
| 4 | 120 | 51.7% | 25% | 41.4 to 61.9 | 39.2 to 64.1 | 117.2 to 103.2 |

- Time a move on the runner: DeepTTR 34 to 38 ms, Expert 156 to 264 ms.
- **Checks in the same run:** mirror 17,869 of 17,869 inputs and all 80 final scores identical (2 to 5 players), 240 of 240
  planted mistakes noticed. Leak: 2,516 of 2,516 inputs unchanged; planted peeks caught on 2,497 (hand), 2,501 (tickets)
  and 2,201 (next card) of 2,516. Against itself exactly the fair share. 95.0% against our frozen Hard (80 games).
  Its own claim repeated in its own engine: 98 of 100 against its card hoarder.
- Two earlier runs (53284337319, 53284799386) stopped at the mirror check before any screen game. It had found two bridge
  mistakes: the ticket deck's size during the opening, and the colour named when only locomotives are paid.
- Expert was not handicapped (laptop, 2027-01-02): called as here and as in `tests/arena.js` it chose the same move on 115 of 115.
- NOT verified: 5 players against Expert, strength against people, the large net, its look-ahead.

## On the site (branch `expert-level`, 2027-01-02)
**Decided by the lead:** "Expert" keeps its name and place. On the USA map with the classic tickets and the official rules
it plays DeepTTR's small net; on other maps, decks and house rules it stays v2.3. 5 players only if a small screen shows
it isn't weaker. It loads only when needed; a failed load says so and never plays something else under that name.

- **Code:** `js/deepttr.js` (public record, input, page side), `js/deepttr-worker.js`, `js/deepttr/` (built files),
  `tools/deepttr/` (what they are built from). In `js/app.js`: `wantsNet`, `loadExpert`, `expertFailed`, `pump`.
- **Where the record lives:** `state.pub`, written at the start of such a game and by every move (`DeepTTR.step`). It is
  saved with the game, so a reload and Undo keep it. **A game saved before this has none and goes on with v2.3.**
- **Our own small program instead of onnxruntime:** `tools/deepttr/net.c` runs exactly this one net. That saves a 15 MB
  file (3.8 MB compressed) and its memory.
- **Smaller weights:** 8-bit numbers with one scale per row, turned into normal numbers on loading. Parts a move doesn't
  need (belief, value and other forecasts) are left out.
- **Where the weights lie in the source repo:** `python/deepttr/weights/deepttr-small.pt`, 30,371,399 bytes, sha256
  `cf9e5ba8012ef901146601985b2cf77524e1df57e6decdee8986bc3c2886f7cf`, commit `ab7ef0e`. **What its licence covers:** see
  "Licence" below: the MIT file stands at the top of the repo that holds them, and the package they ship in declares MIT;
  no sentence names the weights.
- **Online rooms:** unchanged. Expert is not offered there, and a stand-in for an Expert player is Hard and called Hard:
  `js/online.js` needs a computer's move at once on the host's page, and this one answers later from a worker.
- **Not changed:** on the other maps the old Expert still lets Hard play a move if its worker breaks, as before.

**Build:** push to `deepttr-build` (`.github/workflows/deepttr-build.yml`), take the artifact, copy and commit.
**Checks:** push to `deepttr-check`. **Games against Hard:** `deepttr-run/hard`.

**Bar for the shipped files (written before their games):** seed 911 against v2.3: 100 deals at 2 players, 40 at 3, 30 at 4,
24 at 5. At 2, 3 and 4 the wide range (z 2.39) must lie above the fair share and the result at or above 55% / 38% / 29%.
5 players goes on the site only if the lower end of its wide range is above 20%. Played once, read once.

**Result of the shipped files (measured 2027-01-02, run 53294291784): all four tables pass, so it plays 2 to 5 players.**
| Players | Games | Wins | Fair share | 95% range | Wide range (decides) | Points |
|---|---|---|---|---|---|---|
| 2 | 200 | 81.0% | 50% | 75.6 to 86.4 | 74.5 to 87.5 | 127.7 to 102.7 |
| 3 | 120 | 57.5% | 33.3% | 48.8 to 66.2 | 46.8 to 68.2 | 120.5 to 107.0 |
| 4 | 120 | 60.0% | 25% | 52.7 to 67.3 | 51.1 to 68.9 | 114.5 to 103.7 |
| 5 | 120 | 58.3% | 20% | 49.5 to 67.1 | 47.6 to 69.1 | 116.8 to 96.0 |

At 5 players v2.3 has no trained net and plays its older search, as on the site.

**Against Hard (written before its games):** the shipped files against the frozen Hard (`tests/baseline-ai.js`, the one
v2.3's 86.8% and its rating were measured against), 2 players, 200 deals, both seats, 400 games, seed 912. Played once, read
once, whatever it gives. The setup's line "Expert beats Hard" on the USA map becomes its percentage, and Expert's rating
becomes Hard's 1550 + 400 x log10(p / (1 - p)), rounded to ten, as it was done for v2.3.

**Result (run 53300430916, 2027-01-02): 94.3% (377 of 400; 95% range 91.9 to 96.6), 139.4 points to 90.2.** So the line says
94% and the rating is 1550 + 486 = **2040** (was 1830). With another USA deck or house rules the line still shows v2.3's 87%
(`otherDecks` in `data/strength.json`). The kit has one rating a level, so 2040 also counts on the other maps, where
Expert is still v2.3.

**Leaving a game Expert can't play on:** `S.play.netDown` is saved when its move fails or its files take over 1.5 s, and
cleared by its next move. While it is set, every way out uses `Profile.cancel('g')` and nothing speaks of a loss. Loading
fails after 30 s without a new piece of the files, a move after 20 s; only time with the page on screen counts.

**Same moves (run 53290432597, GitHub, the original through Python against the shipped files):** 7,948 of 8,012 choices
(99.2%) in 40 games, and 2,376 of 2,392 in the 12 games kept in `tests/deepttr-games.json`. Where they differ, the two
moves were almost level for the net. Mirror 17,869 of 17,869 and leak 2,516 of 2,516 again with the page's own code.

**Size:** net.bin 5.2 MB, net.wasm 27 KB. The program holds 28.8 MB.

**Time and memory (run 53293029236, GitHub, 201 moves each; "slowed" = the whole browser held to a quarter of a processor):**
| | Middle move | Longest move | Browser memory at its peak |
|---|---|---|---|
| WebKit | 84 ms | 105 ms | 442 MB, 80 more than before (old Expert: 67 more) |
| WebKit, slowed | 597 ms | **1,995 ms, just under the 2 s line** | 470 MB, 144 more (old Expert: 47 more, longest 4,009 ms) |
| Chrome | 77 ms | 106 ms | 273 MB, 72 more |
| Chrome, slowed | 498 ms | 991 ms | 263 MB, 63 more |

A fixed piece of work in that slowed WebKit took 8 times as long as unslowed, so it was held back more than a quarter.

**Full check of the final code (commit 72036b4, run 53298803034): all six groups pass.** 161 of 161 unit tests, the page
tests at phone and laptop size, Back, offline and quit tests. Longest move slowed: WebKit 1,799 ms, Chrome 1,010 ms.

**NOT verified:** a real iPhone (speed, memory, whether Safari ever closes the page), strength against people.

## Tim's words (2027-01-02)
"can you also spend time checking GitHub for free sources of people online that have published their "perfect versions"
of these AI's and whatnot? These are open source so we can use them." And: "It seems like you're often testing things
quite a lot." So: a small screen first, a big run only if its result changes what we do.

## What DeepTTR is
- <https://github.com/ivan-gorbadei/DeepTTR>: a network that learned Ticket to Ride from about 12 million games against
  itself. USA map only, 2 to 5 players. Pinned to commit `ab7ef0e79acdd714862ad9e6ee23dea77ba215a6` (2026-12-30).
- We use the **small net** (6 million numbers, 30 MB file) playing its first choice, no look-ahead. The large net (98 MB)
  is 44 Elo better by its author's count: too big for the site for that.
- Claimed by its author: 98.5% against a card hoarder, 100% against a ticket builder (2 players, 400 games each).
  "Superhuman" is stated without any games shown.

## Licence (files read 2027-01-02)
- **Code:** `LICENSE` at the top of the repo: MIT, "Copyright (c) 2026 ivan-gorbadei".
- **Weights:** no separate file or sentence about them. They sit inside the same repo and inside the Python package
  (`python/deepttr/weights/`), whose `pyproject.toml` and `CITATION.cff` both say MIT. The README's last section says "the
  code is under the MIT License" and does not name the weights. They were trained only on its own games.
  **Reading (reasoned):** the repo's MIT licence covers them. Before anything ships, a one-line question to the author
  would remove the last doubt.
- Using it means showing the MIT notice.

## Rules, ours against its (source read on both sides)
| | Ours (USA, classic deck) | DeepTTR |
|---|---|---|
| Opening tickets | 3 dealt, keep at least 2, all choose at once | same; nobody sees the others' choice |
| Later tickets | draw 3, keep at least 1, rest to the bottom | same |
| Face-up locomotive | whole turn, never the second card | same |
| Three face-up locomotives | all five replaced | same (each side has its own stop against endless replacing) |
| Double routes | one track at 2-3 players, both at 4-5, never both for one player | same |
| Last round | 2 trains or fewer: everybody has one more turn | same |
| Longest path | 10 points, shared on a tie | same |
| Ties | tickets completed, then longest path | same |
| Paying | any legal mix | always colour cards first (can't choose otherwise) |
| Empty place in the face-up row | filled again once there are cards | stays empty for the rest of the game |
| Players | 2 to 5 | 2 to 5 |

All games are played by our engine and our rules. The last two differences can only cost DeepTTR something.

## The bridge (`tests/deepttr-bridge.js`) and the checks (`tests/deepttr-arena.js`)
- Written by us from its description. It builds the network's input from **one seat's view** (`T.view`) plus a public
  record that is fed only from a spectator's view, in which every hand and ticket is hidden.
- **mirror:** its own engine gets our deal and our shuffles and is told every move. On every turn its input must equal
  ours number for number, also the legal moves, hands, face-up row and final scores. Planted mistakes must be noticed.
- **leak:** everything hidden (other hands, tickets, both decks) is dealt again: the input must not change. Three planted
  peeks (a rival's hand, rivals' tickets, the next card) must be caught.
- Controls: DeepTTR against itself must give exactly the fair share; its own claim against its card hoarder is repeated
  in its own engine on 50 deals.

## Bars (written before any game)
The rival is TtR Expert v2.3 exactly as on the site. Each deal is played once with DeepTTR in every seat and Expert in all
the others; ranges are counted over deals. Fair share: 50% / 33.3% / 25%. Three tables, so the range that decides is
wider than 95% (z = 2.39).
- **Small screen** (seed 910, in `tests/deepttr-run.json`): 2 players 100 deals (200 games), 3 players 40 deals (120),
  4 players 30 deals (120). Played once, read once.
- **Worth it** means at least 55% / 38% / 29%. Less is not worth a 6 to 30 MB download.
- **Stop rule, for each table:**
  1. the wide range lies above the fair share: **stronger, settled, no more games**;
  2. the result itself is under the "worth it" line: **stop, not worth it**;
  3. in between: play the counted run for that table (seed 4219; 400 / 160 / 120 deals). It passes when the lower end of
     the wide range is above the fair share.
- 5 players is not measured: our Expert has no trained net there. The bridge is checked for it.
- Expected cost (reasoned): about 1.5 job-hours for rehearsal and screen, 3.5 more if all three tables need the counted run.

## What the site would need
Run 53289043149 (measured 2027-01-02, GitHub runner, one thread, 400 positions from its own games):
| | Full net | Shrunken net (8-bit) |
|---|---|---|
| File | 21.8 MB (18.9 MB gzipped) | 7.0 MB (5.0 MB gzipped) |
| Same first choice as the original | 400 of 400 | 393 of 400 |
| A move in WebKit (Safari's engine) | 66 ms | 41 ms |
| Ready after loading | 0.8 s | 0.7 s |

- Plus the program that runs it (onnxruntime-web): 14.9 MB, 3.8 MB gzipped. A smaller custom build is possible, not tried.
- **Download with the shrunken net:** 8.8 MB if everything is sent compressed (measured sizes); about 11 MB if the host does
  not compress the net file (reasoned). Once, then kept by the browser.
- **Replaced:** the site uses our own program and a smaller file instead, see "On the site".
- **iPhone:** NOT measured. Reasoned: well under half a second a move on a recent iPhone, so not laptops only. Memory was
  not measured; reasoned at 50 to 150 MB.
- The shrunken net's strength was not measured in games, only its choices (98.3% the same).
