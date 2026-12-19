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
  (Rewritten 2026-12-15 for the Expert plan: tables of any computers per seat, one map a run, wins from the
  engine's tie-breaks, Wilson intervals, JSON for GitHub Actions. `node tests/arena.js 400 --map europe`;
  `--cand tests/baseline-ai.js:hard` is the fairness check. See section 6.)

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

## 6. Expert plan (2026-12-15): bench and scoreboard
Plan: `docs/expert-computer-plan.md`. Every gate run writes `docs/strength/<date>-<name>.json` (merged arena report:
build tags per seat, games, wins per entry and per seat, Wilson intervals, seeds, commit).
- Run locally: `node tests/arena.js 1000 --table "tests/bots/hoard.js:hard,tests/baseline-ai.js:hard" --procs 2 --json out.json`.
- Run on Actions: `gh workflow run arena.yml -f games=4000 -f table=... -f jobs=10` (once the workflow is on main), or push
  a branch `arena-run/<name>` holding `.github/arena-run.json` (one run or a list; at most 10 jobs in all); delete it after.
- Seeds: tuning 1-99, gates 1000+.

| Date | Table (entry 0 first) | Map, players | Games | Entry 0 wins (95%) | Where |
|---|---|---|---|---|---|
| 12-15 | frozen Hard vs frozen Hard | USA 2p | 4,000 | 50.0% (48.5-51.5) | Actions, seed 1000 |
| 12-15 | HoardCards vs frozen Hard | USA 2p | 1,000 | **64.4% (61.4-67.3)** | laptop, seed 3 |
| 12-15 | Always-blind vs frozen Hard | USA 2p | 1,000 | 46.7% (43.6-49.8) | laptop, seed 3 |
| 12-15 | Blocker vs frozen Hard | USA 2p | 1,000 | 31.4% (28.6-34.3) | laptop, seed 3 |
| 12-15 | Long-Route vs frozen Hard | USA 2p | 1,000 | 21.8% (19.4-24.5) | laptop, seed 3 |
| 12-15 | Hungry vs frozen Hard | USA 2p | 1,000 | 20.3% (17.9-22.9) | laptop, seed 3 |
| 12-15 | HoardCards vs 2 frozen Hard | USA 3p | 1,500 | 41.6% (39.1-44.1), fair 33.3% | Actions, seed 1000 |
| 12-15 | Blocker vs 2 frozen Hard | USA 3p | 1,500 | 7.4% (6.2-8.8) | Actions, seed 1000 |
| 12-15 | HoardCards vs frozen Hard | Europe 2p | 1,000 | 53.0% (50.0-56.1) | Actions, seed 1000 |
| 12-15 | Expert prototype b32 vs frozen Hard | USA 2p | 60 | 80.0% (68.2-88.2) | Actions + laptop (identical), seed 5 |
| 12-15 | **Expert v1.0 (b16) vs frozen Hard** (gate 1) | USA 2p | 4,000 | **74.1% (72.7-75.4)** | Actions, seed 1101 |
| 12-15 | Expert v1.0 vs 2 frozen Hard | USA 3p | 3,000 | 52.6% (50.8-54.4), fair 33.3% | Actions, seed 1201 |
| 12-15 | Expert v1.0 vs 3 frozen Hard | USA 4p | 3,000 | 46.8% (45.1-48.6), fair 25% | Actions, seed 1301 |
| 12-15 | frozen Hard vs 2 Expert v1.0 | USA 3p | 1,500 | 12.5% (11.0-14.3) | Actions, seed 1401 |
| 12-15 | HoardCards vs Expert v1.0 | USA 2p | 1,000 | 40.2% (37.2-43.3) | Actions, seed 1501 |
| 12-15 | HoardCards vs 2 Expert v1.0 | USA 3p | 1,002 | 26.4% (23.8-29.3) | Actions, seed 1601 |
| 12-15 | Expert v1.0 vs frozen Hard | Europe / Germany / Switzerland / Nordic / India 2p | 1,000 each | 64.8 / 57.5 / 68.6 / 64.2 / 70.9% | Actions, seeds 1701-1705 |

| 12-15 | **Expert v1.0 b48 vs frozen Hard** (shipped until v2.0) | USA 2p | 4,000 | **83.1% (81.9-84.2)** | Actions, seed 2101 |
| 12-15 | Expert b48 vs 2 / 3 frozen Hard | USA 3p / 4p | 3,000 each | 64.0% / 56.7% | Actions, seeds 2201 / 2301 |
| 12-15 | HoardCards vs Expert b48 | USA 2p | 1,000 | 28.8% (26.1-31.7) | Actions, seed 2501 |
| 12-15 | Expert b48 vs frozen Hard | Europe / Germany / Switzerland / Nordic / India 2p | 1,000 each | 71.7 / 70.8 / 71.4 / 70.0 / 79.0% | Actions, seeds 2701-2705 |

| 12-15 | **Expert v2.0 vs Expert v1.0 b48** (head to head) | USA 2p | 4,000 | **55.2% (53.7-56.8)** | Actions, seed 3101 |
| 12-15 | **Expert v2.0 vs frozen Hard** (shipped) | USA 2p | 4,000 | **86.8% (85.7-87.8)** | Actions, seed 3201 |
| 12-15 | HoardCards / Blocker / LongRoute / Hungry / Blind vs Expert v2.0 | USA 2p | 1,000 each | 24.3 / 10.6 / 3.1 / 2.8 / 7.2% | Actions, seeds 3501-3505 |
| 12-16 | **Expert v2.1 Germany (net, c2/f12) vs Expert b16** (head to head) | Germany 2p | 2,000 | **58.4% (56.2-60.5)** | Actions, seed 4101 |
| 12-16 | **Expert v2.1 vs frozen Hard** (shipped) | Germany 2p | 1,000 | **62.8% (59.8-65.7)** (b16 was 57.5%) | Actions, seed 4102 |
| 12-16 | HoardCards vs Expert b16 / vs v2.1 | Germany 2p | 1,000 each | 44.9% / 39.4% (36.4-42.5) | Actions / laptop, seed 4201 |
| 12-16 | Blocker / LongRoute / Hungry / Blind vs Expert b16 / vs v2.1 | Germany 2p | 500 each | 36.4 / 27.4 / 13.4 / 29.2% vs 35.2 / 18.6 / 13.4 / 26.4% | Actions, seeds 4202-4205 |
| 12-16 | **Expert v2.1 USA 3p (net, c6/f32) vs 2 Expert b48** | USA 3p | 2,001 | **38.9% (36.8-41.0)**, fair 33.3% | Actions, seed 4301 |
| 12-16 | **Expert v2.1 vs 2 frozen Hard** (shipped) | USA 3p | 1,500 | **70.2% (67.8-72.5)** (b48 64.0%) | Actions, seed 4302 |
| 12-16 | frozen Hard / HoardCards vs 2 Expert v2.1 | USA 3p | 1,500 / 1,002 | 6.7% (5.6-8.1) / 13.5% (11.5-15.7) (b48 11.1 / 18.1%) | Actions, seeds 4303 / 4304 |
| 12-16 | **Expert v2.2 Germany (net, c3/f12/e-0.02) vs Expert v2.1 (c2)** (head to head) | Germany 2p | 2,000 | **53.9% (51.8-56.1)** | Actions, seed 4501 |
| 12-16 | **Expert v2.2 vs frozen Hard** (shipped) | Germany 2p | 1,000 | **66.7% (63.7-69.6)** (v2.1 62.8%) | Actions, seed 4502 |
| 12-16 | HoardCards vs v2.2 / vs v2.1 (same seed); Blocker / LongRoute / Hungry / Blind vs v2.2 | Germany 2p | 1,000 / 500 each | 38.1 / 38.7%; 32.0 / 20.2 / 13.4 / 24.4% (v2.1: 35.2 / 18.6 / 13.4 / 26.4%) | Actions, seeds 4503-4507 |
| 12-16 | Expert USA 4p net (c4/f24/e-0.02) vs 3 Expert b48: **not shipped** | USA 4p | 2,000 | 25.4% (23.5-27.4), fair 25% | Actions, seed 4411 |
| 12-18 | **Expert v2.3 USA 4p (net 2, c6/f32) vs 3 Expert b48** (head to head) | USA 4p | 2,000 | **28.9% (26.9-30.9)**, fair 25% | Actions, seed 4421 |
| 12-18 | **Expert v2.3 vs 3 frozen Hard** (shipped) | USA 4p | 1,000 | **63.4% (60.4-66.3)** (b48 56.7%) | Actions, seed 4422 |
| 12-18 | frozen Hard vs 3 Expert v2.3; HoardCards vs 3 v2.3 / vs 3 b48 (same seed) | USA 4p | 800 each | 3.0% (2.0-4.4); 13.1% / 12.5% | Actions, seeds 4423 / 4424 |
| 12-18 | USA 2p c10/f64 vs v2.3 (c6/f32): passed every strength gate, **not shipped (too slow: p95 0.74-1.70 s by laptop load)** | USA 2p | 4,000 | 53.2% (51.6-54.7); vs frozen Hard 89.9%; exploiters 22.4 / 9.2 / 2.2 / 2.8 / 5.9% | Actions, seeds 4601-4607 |
| 12-18 | USA 3p c10/f64 vs 2 x v2.3: passed every strength gate, **not shipped (too slow: p95 0.84-1.67 s)** | USA 3p | 2,001 | 36.8% (34.7-39.0); vs 2 frozen Hard 74.1%; Hard / HoardCards vs 2 of it 6.2 / 14.1% | Actions, seeds 4611-4614 |
| 12-18 | Middle settings vs v2.3: USA 2p c8/f48 / USA 3p c8/f40 (p95 922 / 1,047 ms at 30-45% laptop load) | USA 2p / 3p | 1,200 each | 51.6% (48.8-54.4): no clear gain / 36.3% (33.7-39.1): gated | Actions, seeds 75 / 76 |
| 12-18 | USA 3p c8/f40 vs 2 x v2.3 (gate): **FAIL**, not shipped | USA 3p | 2,001 | 35.1% (33.1-37.3), fair 33.3%; vs 2 frozen Hard 70.6%; Hard / HoardCards vs 2 of it 6.8 / 14.3% | Actions, seeds 4621-4624 |
| 12-18 | Germany bigger screens vs v2.2: c6/f24 / c4/f16 | Germany 2p | 1,200 each | 56.6% / 51.9%: c6/f24 too slow (p95 1.84 s), c4/f16 no clear gain; not shipped | Actions, seeds 73 / 74 |
| 12-16 | USA 2p league net (Expert iteration 1, 6,000 games) vs Expert v2.0 | USA 2p | 1,000 each | 48.3% / 49.0%: no gain, not shipped | Actions, seed 61 |

The site ships Expert v2.3 (USA 2p, 3p and 4p search c6/f32; bigger searches that gained were too slow for a phone, 12-18): value nets on USA 2, 3 and 4 players (js/expert-net-usa.js, -usa-3p.js, -usa-4p.js) and Germany 2 players (js/expert-net-germany.js, with a cheaper screen c3/f12 on b16 to stay under 1.5 s); everywhere else it plays move for move like b48. Since v2.3 Hard's playout code is ~1.7x faster with exactly the same moves (tests/ai-speed.test.js), so every Expert thinks faster. All Expert v1.0 gates and the other exploiters are in `docs/expert-computer-plan.md` (Phase 1 results); the data/strength.json `hard-expert` rows feed the in-game strength note.
