# DeepTTR as our top Ticket to Ride computer on the USA map: measure first

## NEXT STEP (2027-01-02)
**State:** licence, rules, bridge and bars are written; no game has been counted yet. Next: push branch
`deepttr-run/rehearse` once (bridge checks, control games, small screen), read its reports once, apply the stop rule.

Nothing goes on the site or to main from this plan. A new level and its name are Tim's.
**Limits:** at most 6 jobs at once, 8 job-hours in total. Outside code and weights only on GitHub runners.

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
Not measured yet. Only worth measuring if the screen passes.
