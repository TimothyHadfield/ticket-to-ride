# Computer strength (2026-12-01 pass, cut short by a 15-minute usage window)

## 1. What "perfect" means here
Ticket to Ride is a multi-player game with hidden hands, hidden tickets and a shuffled deck. It is not solved and
cannot be computed exactly; "perfect" means a policy that maximizes expected win rate given only what the seat has
seen. Reachable on a phone only approximately (sampling-based search with a good evaluation).

## 2. Method this pass
No brain change shipped. Built the measuring tools first:
- `tests/baseline-ai.js`: frozen copy of today's `js/ai.js` (Hard = Steiner-style plan + tuned ticket knobs).
- `tests/arena.js`: current Hard vs frozen baseline Hard on the real engine, seeded, seats rotated, 2-5 players
  (one new seat, rest baseline), prints win rate and score margin with 95% intervals.
  `node tests/arena.js 400 usa,europe,nordic 2` (add `--old-vs-old` for the fairness check).

## 3. Sources
Not researched this pass (out of time). Known starting points: Monte Carlo search for Ticket to Ride in the
academic literature (e.g. de Mesentier Silva et al., "AI-based playtesting of contemporary board games", FDG 2017,
which used Ticket to Ride agents) — to be checked with real links next pass.

## 4. Measured
Old vs old (fairness check of the arena), 2 players: USA 400 games 49.4% ±4.9, margin -2.0 ±3.9;
Europe 400 games 49.5% ±4.9, margin +0.9 ±2.9. The arena is fair.
Earlier (data/strength.json, 2026-10-27): Hard beats Medium 64-79% by map.

## 5. Next step toward perfect
Determinized Monte Carlo on Hard's own decisions: at each turn, sample the unseen cards and rivals' tickets
consistent with what this seat has seen (rival ticket guess already exists in the page), roll out a few dozen
short games with Medium/Hard policies, pick the action (claim X / draw / take tickets) with the best average
final margin. Fixed rollout budget in the arena; run in slices in the page to stay under ~1 s per move on a phone.
Measure on USA, Europe, Nordic and Germany at 2-5 players against `tests/baseline-ai.js`.
