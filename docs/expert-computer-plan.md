# Plan: a near-unbeatable Ticket to Ride computer, "Expert" (2026-12-15)

## Tim's words
- 2026-12-14: "I don't necessarily mean perfect, I mean virtually as good as you can reasonably get them, and being nearly impossible to have a winning record against in the long run, no matter the human."
- 2026-12-15: "that's awesome. Let's start with Catan and then do Ticket to Ride ans Skull king. Make a even more in-depth plan for each of them. Maybe look much more into if anyone has done any work with them and if we can use any of it. Really start to thing about how we can build the AI and what we should do with each step."
- 2026-12-15: "don't stop working. you made a plan and you know what our goals are so just keep working until you can't anymore. If you can, go ahead and start doing the same process (plan, research, build, train, etc.) with the other games we planned aswell (ticket to ride, skull king)"
- Earlier: "using other github code is a useful process for going very far without much more."

**Status:** reviewed by plan-reviewer 12-15 ("build after fixes"; every blocker, should-fix and nit folded in below) · go given for phases 0–1 (12-15, via the manager) · Catan lessons added (Catan Expert v1 passed its gates 12-15). Game #9 of `manager-data/board-games-ai-plan.md`; its shared rule applies: ship only on a clear measured win, new top level "Expert", Easy/Medium/Hard untouched. Reading: in 3–5 players a "winning record" means beating the fair share (33/25/20%).

**Decisions already made (all games, Tim via the manager):** top level named "Expert"; credits for borrowed ideas only in a repo NOTICE; Experts never gang up on the human (every seat alike); compute on free GitHub Actions (public repo), no Kaggle; win-only reward; ship only on gates; knobs (budget, slip, style) + a few saved milestones; build tag per computer seat in the game log; Expert hidden from online rooms in v1 (an online computer seat plays Hard).

## Answer
Expert v1 = **determinized search on top of Hard**: for each real decision it lists a few candidate moves (Hard's own move, Hard's best claims, a blind draw, more tickets, every way to keep tickets), deals several worlds that agree with everything its seat has seen, plays each candidate to the end in each world with Hard for every seat, and keeps the move that **wins** most often, deviating from Hard only on a clear paired lead. Later: a learned evaluator / value net to cut playouts short, trained on Actions. No outside project is strong enough to copy; a "hoard cards, then grab long routes" bot beat every other computer ~85% of the time in one study, so it is one of our exploiters.

## What others have done (and what we take)
| Who / what | Method | Measured result | License | What we take |
|---|---|---|---|---|
| Õunmaa, Leiden MSc 2022 ([pdf](https://theses.liacs.nl/pdf/2021-2022-OunmaaM.pdf)), in the TAG framework | MCTS (40,000 model calls, random playouts, score heuristic) + 3 hand bots, 4p | 100 games a map: **HoardCards** (draw ~20 turns, then longest routes) won **85% USA, 79% Europe, 80% Germany, 75–86% other USA decks**; MCTS **0–6%**, ~10 s a move. HoardCards beat 6 of 8 first-time humans | TAG is MIT (Java), but its Ticket to Ride code is **not in TAG's main branch** (tree checked 12-15). No stations/tunnels | **HoardCards as an exploiter** (rewritten from the description). **Warning:** random playouts + score heuristic fail; our playouts use Hard |
| de Mesentier Silva et al. (NYU), FDG 2017 + 2018 ([pdf](https://pcgworkshop.com/archive/silva2018evolving.pdf)); [engine](https://github.com/fernandomsilva/Ticket-to-Ride-Engine) | 4 hand bots: Hungry, Path, One-Step Thinker, Long-Route Junkie | Design analysis only; often **> 100 legal moves, average > 60** | **None** (Python 2) | The styles as exploiters, **rewritten** (ideas only) |
| Yang et al., IEEE Access 2023 ([doi](https://doi.org/10.1109/ACCESS.2023.3287100)) | PPO self-play | Beat heuristic bots **on a scaled-down game** (abstract; full text not read) | Paper | Self-play works small; ours is full size |
| Zhou, MIT MEng 2022 ([dspace](https://dspace.mit.edu/handle/1721.1/147529)) | Policy gradient vs evolution strategies | Training with cards visible first helped hidden-card play (abstract) | Thesis | "Warm up with full information" (cheap phase-2 try) |
| Tufts report ([pdf](https://www.eecs.tufts.edu/~jsinapov/teaching/comp150_RL/reports/Nguyen_Dinjian_report.pdf)); JMooreo (DQN); mcandocia (Keras) | Plain RL | Tufts **could not get an agent to learn**; others report no numbers | none | Don't start with plain RL (Bank lesson) |
| [willdzeng/ticket_to_ride](https://github.com/willdzeng/ticket_to_ride) | Cost-function bots + an "Adversarial" path blocker | No numbers | **BSD-3**, Python | Blocker idea as an exploiter |
| dandob1 (MCTS, random playouts), geckods (Go, GA-tuned), ss2cp (Java), Kiryushin-Andrey (MIT web game) | Hand bots / naive MCTS | No head-to-head numbers | none / none / none / MIT | Nothing |
| Official app (Asmodee/Marmalade) | "learnings from over one hundred master players" (store text) | Reviews: 2011 "horrible", Engadget "beatable more often than not", Xbox: easy 1v1 | Closed | The bar is low |
| Huchler, Maastricht MSc 2015 (cited by Õunmaa) | MCTS + progressive unpruning | Only vs other MCTS | Not found online | Widen candidates gradually |
| Cowling, Powley, Whitehouse 2012, "Information Set MCTS" (IEEE TCIAIG) | Determinization ("perfect-information Monte Carlo") vs ISMCTS in hidden-info card games | Determinization is strong when hidden info matters little to the decision; suffers "strategy fusion" when it does | paper | Our v1 is determinization; ticket guessing is where it can go wrong, so it is measured (oracle check) |
| Catan Expert (our own, 12-15) | Same shape: seat-view worlds, Hard's plans as candidates, fixed budget | Passed all gates at the smallest gated budget | ours | Arena/merge/workflow, worker client, speed page, build tags, milestone file |

Searches (12-15): web — Silva agents, "Ticket to Ride reinforcement learning github", "…Monte Carlo tree search bot paper", app reviews, Huchler, Zhou; GitHub — "ticket to ride" (top 30 by stars), "ticket to ride ai", "…reinforcement learning", "ticket-to-ride mcts", "ttr bot", "tickettoride agent", "…alphazero". **No published Ticket to Ride computer is proven strong against strong opposition; no open trained net.**

## Evidence
| Fact | Grade |
|---|---|
| Hard vs Hard USA 2p: **23.5 games/s** per Node process (130 decisions a game); Europe 2p 17.4; USA 4p 9.1 | measured 12-15, laptop |
| One Hard decision (incl. `view`) **0.23 ms mean**, 22 ms max (2p) | measured 12-15 |
| A Hard playout from move 40 (USA 2p, ~88 decisions left) = **26 ms** with a light view (37 ms with `T.view`): `choose` 172 µs + `apply` 85 µs a decision. Profile: `apply`+JSON `clone` ~26%, Hard's plan/cardNeed/ctx ~30%, `legalIn`/`view` copies ~12% | measured 12-15 (scratchpad probe + `--cpu-prof`) |
| So a copy-free simulator alone gains **≤ ~1.5–2×, not 10×** (Hard's planner runs every playout decision); 10× would need Hard rewritten on a fast state. **Dropped from v1**; v1 uses the real engine and a fixed playout budget | reasoned from the profile (review blocker 1) |
| GitHub Actions, public repo: 4 vCPU / 16 GB runners, free, 20 jobs at once, 6 h a job; `TimothyHadfield/ticket-to-ride` is **PUBLIC** | documented ([runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)) + checked 12-15 |
| Hard beats Medium 64–79% by map; old arena fair (49.4%, 49.5%); EV ticket draws and blocking were tried for Hard and lost | measured 10-27 / 12-01 |
| Catan: Actions runner ≈ 1.5× a laptop process | measured 12-15 (Catan phase 0) |

## What exists today
Six maps (USA + 4 ticket decks, Europe, Nordic, India, Switzerland, Germany), 2–5 players, house rules. Pure seeded engine (`TTR.newGame / apply / view`). Hard = Steiner-style plan + tuned ticket knobs (`HARD` in ai.js, exported and **not frozen**: `tools/strength.js --hard` writes to it, so Expert must never write to it; a test checks it is unchanged after Expert moves). **Frozen Hard** = `tests/baseline-ai.js` (copy of 12-01; equal to today's `js/ai.js` except the two `require` paths, checked 12-15 at d94d30b). `js/odds.js` computes ticket chances; the page guesses rivals' tickets (`Play.guess`: share of each ticket's cheapest path the rival has built).

## How Expert decides (v1)
- **Sees only its seat view** `T.view(state, seat)`: routes and owners, face-up cards, deck/discard (the discard pile is public), deck sizes, my hand and tickets, rivals' hand and ticket counts, and **`p.seen`**: the public card count (cards each player was seen taking face up and has not spent since; a lower bound, kept by the engine since 12-15, ignored by Easy/Medium/Hard). No hidden memory, so the page's Worker and the arena see exactly the same thing.
- **Base policy (its own "instinct"):** a hoarding Hard: for its first 22 turns it collects cards instead of claiming (unless a rival is nearly out of trains), then claims the longest ready routes of its plan first; tickets, second cards, tunnels as Hard. Alone it beats frozen Hard 66% (phase 0). The base move is candidate 0; Hard's own move is always another candidate.
- **Worlds, built not copied:** the view has no deck order and `rng = 0`. Each world: rivals' hands = their `seen` cards + random unseen cards up to their exact hand counts, the rest of the unseen cards (deck − my hand − face-up − discard) as the train deck in random order; rivals' tickets drawn without replacement from the tickets I can't see, weighted `exp(6 × share of the ticket's cheapest path the rival has built)` (scaled down until the rival has 6 claims: near uniform early); a rival holds at most as many long tickets as it was dealt (Europe); a rival still choosing at the start gets random offered tickets; short/long ticket decks get the rest at their exact sizes; **fresh RNG seed per world**. Known limits, fair (they only lose information): tickets I returned are known to sit at the bottom of the deck and, on "box" maps (Nordic, Switzerland) and for long tickets, to be out of the game (engine.js 286–293); v1 treats them as unseen (phase 2: a per-seat memory).
- **Candidates:** keep tickets: every legal keep-set (if > 12, Hard's 11 best by its own ticket sum). Main turn (first action): the base move, Hard's move, Hard's top 3 ready claims on its plan, the 2 best-value claims off it; **only when the base move is not a claim** also Hard's draw choice, a blind draw and more tickets (not in the last round). "Wait instead of claim" is never searched (phase 0: sampled rivals rarely want the same route, so waiting always looks safe in the worlds and lost badly in real games). Second card, tunnel pay, Germany's ticket mix: the base policy (no search). A **two-card draw is searched by its first card only**; the playout picks the second, so a world never "sees" the refilled card before it is drawn (review nit).
- **Playouts:** to the end of the game on the real engine (in place on a throwaway copy: `apply(s, a, {inPlace})`), my seat plays the base policy, rivals play Hard, except a rival that looks like a hoarder in public (10+ cards and at most 1 route after 5 turns) is played out as a hoarder.
- **Score of a playout:** the win chance its final margin implies, `1 / (1 + e^(−margin / 12))` (margin = my total − best rival's; equal totals go by the engine's tie-breaks, `result.tied`, a k-way shared win = 1/k). This is still "who wins", smoothed so a 2-point loss and a 40-point loss differ; it needs far fewer playouts than bare win/loss (phase 0: with bare wins and ~24 playouts, picks were noise). `sigma` 0 = bare win/tie/loss.
- **Search and choice:** successive halving over a **fixed playout budget** (`budget`, playouts per decision); worlds are shared by all candidates (paired), the base move is never halved away, and Expert **deviates from the base move only on a paired lead ≥ 2 standard errors and ≥ 0.02** (choosing the best of several noisy candidates otherwise drifts on noise).
- **Fixed budget, same strength everywhere:** tests, Actions and the page use one fixed budget: **the smallest that passes the gates**. The page's time cap (`maxMs`) is only a safety net (best move so far); ceiling ≤ 1.5 s a move (95th percentile) in **WebKit at 393 px on the laptop, a stand-in for an iPhone**, plus one real iPhone timing from `speed.html` that Tim opens.
- **Per-move maths (review blocker 2):** cost ≈ budget × decisions left × ~0.3 ms (laptop Node). Early game (~130 decisions left) a playout is ~40 ms, mid game ~26 ms, late ~5 ms. Candidates per main turn: 3–8 (measured, prototype). With budget 24: ~1.0 s at the start, ~0.5 s mid, < 0.1 s late (laptop); 48 doubles it. Phase 0 measures the real distribution; phase 1 sets the budget.
- **Never gangs up:** Expert reads no `kind`/`name`/`level` field; a test swaps those labels and checks the move is unchanged.
- **Web Worker on the page:** `js/expert-worker.js` loads engine + graph + ai + expert; `js/expert-client.js` sends the view, gets the move; app's computer turn becomes async with a **stale guard** (the game's move counter / Undo / new game changes the key → the answer is dropped), falls back to Hard on timeout or error; the worker is versioned `?v=N` with the engine.

## Derived inputs (for the phase-2 evaluator / net)
Decision (12-15): the evaluator gets **raw state and derived numbers**, computed by the site's own code (`js/graph.js`, `js/odds.js`, `js/ai.js`) so training and page match exactly. Costs measured 12-15 on 40 USA 2p mid-game positions, laptop Node; phone assumed 2–3× slower.

| Feature (per seat where it applies) | Kind | Code | Cost per eval |
|---|---|---|---|
| Cars still needed per ticket (cheapest path on the current board), done flag | exact | `G.shortest` + `O.costFn` | **82 µs** (all held tickets) |
| Cars + claims for my whole ticket plan | exact | `G.plan` | **157 µs** |
| Ticket finish chance | estimate | `O.ticketChances` | **1.4 ms** at 20 samples → root only, or a 0-sample turns ratio |
| Cards needed per colour vs held | exact | `ai.js cardNeed` | ~10 µs (reasoned) |
| Rivals' likely tickets | estimate | Expert's `ticketWeights` | once per turn, not per leaf |
| Cars left, turns left, last-round flag | exact | state | ~0 |
| Longest-route length and standing | exact | `G.longestTrail` | **29 µs** |
| Hard's opinion: its chosen move + plan cost | opinion | `AI.choose` | **99 µs** |

Per-leaf set ≈ **0.4 ms** laptop. **Ablation (phase 2):** raw only vs raw + derived, same data and compute; keep the arena winner (≥ 2,000 games).

## Knobs, styles, milestones (built in from phase 1)
**What reaches the menu is Tim's call; nothing on the site changes from this except the one "Expert" level.**
- **Knobs:** `budget` (playouts a decision), `slip` (chance of the runner-up when close), `style`, plus `lead` (deviation threshold) and `beta` (ticket-guess sharpness). Max difficulty = gated budget, slip 0, neutral. Knob string `b24/s0/neutral`.
- **Styles** only change which extra candidates are considered (the choice is still by wins): *neutral*, *blocker* (adds the longest claim next to a rival's track), *long* (adds more long claims). Each style must still beat Hard before it is offered.
- **Milestones, not every checkpoint:** a few in `data/expert-milestones.json` (frozen Hard, v1.0, later nets at big steps), each with its knob string, commit and gate results. They double as difficulty levels later.

## Tracking
1. **Build tag per computer seat**, e.g. `expert@v1.0/b24/s0/neutral`, `hard@main`, kept in the game log (`TTRProfile.details` → `tags`, additive, no kit change). Arena JSON carries the same tags per table entry.
2. **Computer scoreboard:** each gate run writes `docs/strength/<date>-<name>.json` (tags, games, wins per entry and per seat, 95% intervals, seeds, commit) + a line in `docs/ai-strength.md`.
3. **Tim vs computer:** his game log by build tag vs fair share; challenge games separate. How it shows on the site: Tim's call; default nothing new on screen.

## Bench and gates (how "better" is measured)
- **Arena** `tests/arena.js`: tables of `file:level[:knobs]` per seat (`spec*k` repeats), 2–5 players, one map/deck per run, deals seeded, the table rotated through the seats so seats and first player are shared out exactly. Wins from `result.tied` (1/k each). Wilson 95% intervals per entry. `--range a b --json out` for one Actions job; `tests/arena-merge.js` sums jobs and recomputes Wilson; refuses mixed tables/seeds/overlapping ranges.
- **Actions** `.github/workflows/arena.yml`: `workflow_dispatch`, plus a push to `arena-run/<name>` with `.github/arena-run.json` (dispatch needs the file on main); ≤ 10 jobs a run, one merged report in the run summary. Temporary run branches are deleted after.
- **Seeds:** tuning and experiments use seed 1–99; **gates use seed 1000+** (never tuned on); a gate wave that fails is reported, **no retry-until-pass**: a re-run only after a principled change, on a new seed.
- **Exploiters** (`tests/bots/`, rewritten from descriptions, all built on frozen Hard's parts): *HoardCards* (draws until ~20 turns or a rival runs low, then longest routes), *Blocker* (claims the open route next to a rival's track that most lengthens its detour), *Long-Route* (always the longest claimable route), *Hungry* (keeps every offered ticket, draws more whenever its plan is done), *Always-blind* (never takes a face-up card).

**Gates for Expert v1 (all at the gated budget, neutral, slip 0):**
1. **USA 2p vs frozen Hard:** ≥ 4,000 games, 95% interval clear of 50%. Waves of 4,000 until clear or 12,000, then stop and report.
2. **USA 3p and 4p vs frozen Hard:** one Expert vs Hards, lower bound > fair share (33.3 / 25%); 3,000 a wave, up to 9,000.
3. **Real table:** one Hard vs Experts (3p: Hard + 2 Experts; 2p is gate 1), Hard's upper bound < fair share; each exploiter alone vs Expert (2p, 1,000 games) upper bound < 50%, and one exploiter vs 2 Experts (3p) upper bound < 33.3%.
4. **Other maps, 2p vs frozen Hard:** 1,000 games each, interval clear of 50%. A map that fails keeps Expert → Hard on that map (said in the level note), no silent change.
5. **Tests:** fairness (Expert's move is the same for two states that differ only in what its seat can't see: rivals' hands and tickets, deck order, tickets returned to the deck bottom); no-gang-up (label swap); legal moves on every map; HARD unchanged.
6. **Speed:** ≤ 1.5 s a move p95 in WebKit 393 px (Worker) on the laptop; `speed.html` for Tim's iPhone (not blocking: it needs his phone).

## Phases (each ships on its own, or ships nothing)
**0. Bench.** Frozen Hard confirmed; exploiters; arena JSON + merge + workflow; runs: frozen vs frozen (fair split), each exploiter vs frozen Hard (2p, and HoardCards/Blocker at 3p), runner speed, Expert prototype cost per decision. *Done when:* results below and in `docs/ai-strength.md` + `docs/strength/*.json`.

**1. Expert v1 (search).** As "How Expert decides". *Done when:* gates 1–6. **Site work to ship:** "Expert" in the level menu (`app.js` LEVELS / LEVEL_NAME); computer turn async via the Worker with a stale guard (`app.js` ~1144 runs computers synchronously today); the online level picker keeps Easy/Medium/Hard only and an Expert seat online plays Hard (`online-game.js` 46 maps it via ai.js); `ai.js` maps 'expert' → Hard for any synchronous caller (it used to fall to Medium: ai.js 286); profile levels/ranking (`profile-ttr.js` 7–12, 42); the strength note (`app.js` ~1590); build tag in the game log; `speed.html`; milestone file. If a gate fails: research how others did that step (sources here), at most 2 principled changes, re-run on fresh gate seeds; still failing → report honestly, ship nothing.

**2. Evaluator / value net (USA 2p first).** Truncated playouts scored by the derived features (evaluator first, ~0.4 ms a leaf), then a small net (raw + derived inputs, win chance per seat, ≤ 0.5 MB) trained on Actions self-play, label = winner only. Memory for returned tickets and face-up card counting. *Done when:* beats v1 over 4,000 games at the same phone time and clears phase 1's bars.

**3. League + other maps / counts.** Self 70%; older Experts, frozen Hard, exploiters 30%. Repeat per map/player count. *Gate per net:* beats the previous best (≥ 2,000 games) and not worse vs frozen Hard and exploiters.

**4. Real world.** Tim's challenge log vs Expert; any game he wins is replayed to find the losing move.

## Phase 0 results (measured 2026-12-15; JSON in `docs/strength/2026-12-15-phase0-*.json`)
- **Frozen Hard vs frozen Hard, USA 2p, 4,000 games on Actions (seed 1000): 50.0% (48.5–51.5).** Hard is deterministic, so identical bots split exactly; first seat 50.6%. The arena is fair.
- **Exploiters vs frozen Hard, USA 2p, 1,000 games each (laptop, seed 3):** **HoardCards 64.4% (61.4–67.3)**, Always-blind 46.7%, Blocker 31.4%, Long-Route 21.8%, Hungry 20.3%. At 3p (1,500 games, Actions): HoardCards 41.6% vs fair 33.3%, Blocker 7.4%. Europe 2p: HoardCards 53.0% (50.0–56.1).
- **Finding for Tim: Hard has a hole: a bot that only collects cards for ~20 turns and then builds beats it 64% of the time** (Õunmaa's 85% was against weaker bots). Hoarding turns 12/16/20/25/30 (600 games, tuning seed 5): 52/56/62/65/44%. Cause (reasoned): Hard judges the time left by trains spent, so against a hoarder it thinks the game is long, keeps drawing tickets, and is caught when the hoarder spends its hand fast.
- **Runner speed:** an Actions process plays Hard 77 games/s (laptop ~23–25 under today's load) and Expert b32 3.3× the laptop's rate (0.26 vs 0.078 games/s per process, same 60 games, same result 80%: runs are exactly repeatable across machines).
- **Expert cost (prototype, b32 = 32 playouts a decision):** laptop Node 209 ms mean, p95 ≤ 1 s under load; runner 59 ms mean. **WebKit at 393 px (laptop, stand-in for an iPhone), b48, 79 real positions through the Worker (`speed.html`): median 261 ms, p95 655 ms, slowest 1.31 s.**
- **What the prototype taught (changes folded into "How Expert decides"):**
  1. Plain search on Hard lost badly (10–20% vs Hard, 20 games each, tuning seeds): sampled worlds give rivals random tickets and random hands, so rivals look weak (world estimate of the mover's win chance 0.63–0.69 vs 0.37 real over 30 positions; with the rivals' true tickets 0.41–0.45). Even with the true tickets (an "oracle" check) it lost 10%: the search kept choosing "draw now, claim later", which only looks safe because sampled rivals rarely want the same route. **Fixes:** never search "wait" moves (draw or tickets) against a base move that claims; deviate from the base move only on a paired lead ≥ 2 standard errors; public card counting (`p.seen`, face-up cards taken and not yet spent) for rival hands; rival-ticket weights sharpened (beta 6: probability mass on a true ticket 0.04 uniform → 0.13–0.21).
  2. **Expert's own base policy is a hoarding Hard** (22 turns): alone it beats frozen Hard 66.2% (600 games, seed 5). With the search on top (b32), 80% on the same 60 deals where the base alone got 70% (a first sign; gates decide).

## Phase 1 results (measured 2026-12-15 on GitHub Actions; JSON in `docs/strength/2026-12-15-gate-*.json`)
**Gated budget: 16 playouts a move (`b16/s0/neutral`, commit 6aa77d6).** Tuning (seed 7, 1,000 games each, USA 2p vs frozen Hard): b16 75.4%, b48 83.5%; vs HoardCards b0 52.8%, b48 70.5% (opponent model off: 69.1%, so it stays on). b16 was the smallest budget tried and passed every gate on the first wave, so it ships. **All gates passed on the first wave, no re-runs:**

| Gate | Games | Result (95% interval) | Bar |
|---|---|---|---|
| 1. USA 2p vs frozen Hard (seed 1101) | 4,000 | **Expert 74.1% (72.7–75.4)**, 127.5 v 103.4 points | clear of 50% |
| 2. USA 3p, Expert vs 2 Hard (1201) | 3,000 | **52.6% (50.8–54.4)** | > 33.3% |
| 2. USA 4p, Expert vs 3 Hard (1301) | 3,000 | **46.8% (45.1–48.6)** | > 25% |
| 3. Hard vs 2 Experts, 3p (1401) | 1,500 | Hard 12.5% (11.0–14.3) | upper < 33.3% |
| 3. Exploiters vs Expert, 2p (1501–1505) | 1,000 each | HoardCards 40.2% (37.2–43.3), Always-blind 17.6%, Blocker 16.0%, Long-Route 7.7%, Hungry 7.4% | upper < 50% |
| 3. HoardCards vs 2 Experts, 3p (1601) | 1,002 | HoardCards 26.4% (23.8–29.3) | upper < 33.3% |
| 4. Other maps 2p vs Hard (1701–1705) | 1,000 each | Europe 64.8% (61.8–67.7), Germany 57.5% (54.4–60.5), Switzerland 68.6%, Nordic 64.2%, India 70.9% | clear of 50% |
| 5. Tests | 125 | all pass (114 before Expert) | fairness, no gang-up, legal on 6 maps, HARD unchanged |
| 6. Speed, WebKit 393 px via the Worker (laptop) | 79 moves | median 56 ms, p95 139 ms, slowest 339 ms | p95 ≤ 1.5 s |

- Seat order matters a little in 3p: in HoardCards + 2 Experts, the Expert sitting right after HoardCards won 39.6%, the other 34.0% (the arena keeps seat order cyclic). Not a gang-up (the label-swap test passes); a position effect.
- Runner cost at b16: 45 ms a decision (USA 2p), Germany 145 ms (biggest map); Germany's phone speed is **reasoned** (~3× USA, still far under 1.5 s), not measured.
- **Not verified:** a real iPhone (`speed.html` needs Tim's phone); Expert's play under house rules (ungated, as planned).
- **Headroom (for Tim):** b48 is ~8 points stronger vs Hard (83.5% vs 75.4%) and still fits the speed limit (WebKit p95 655 ms); the plan's rule picks the smallest passing budget, so v1 ships b16.

### b48 (Tim, via the manager, 12-15: "virtually as good as you can reasonably get them" → ship 48 if every gate passes)
Full gate set re-run at b48 on **new gate seeds 2101–2705** (Actions, first wave, no re-runs). **Every strength gate passes; ships b48 on every map except Germany (b16, speed).**

| Gate | Games | b48 result (95% interval) | b16 for comparison |
|---|---|---|---|
| 1. USA 2p vs frozen Hard (2101) | 4,000 | **83.1% (81.9–84.2)**, 128.0 v 96.3 points | 74.1% |
| 2. USA 3p / 4p vs Hards (2201 / 2301) | 3,000 each | **64.0% (62.3–65.7)** / **56.7% (54.9–58.4)** | 52.6 / 46.8% |
| 3. Hard vs 2 Experts, 3p (2401) | 1,500 | Hard 11.1% (9.6–12.8) | 12.5% |
| 3. Exploiters vs Expert, 2p (2501–2505) | 1,000 each | HoardCards 28.8% (26.1–31.7), Always-blind 13.8%, Blocker 13.0%, Long-Route 6.4%, Hungry 3.5% | HoardCards 40.2% |
| 3. HoardCards vs 2 Experts, 3p (2601) | 1,002 | 18.1% (15.8–20.6) | 26.4% |
| 4. Other maps 2p vs Hard (2701–2705) | 1,000 each | Europe 71.7, Germany 70.8, Switzerland 71.4, Nordic 70.0, India 79.0% (all lower bounds ≥ 67%) | 57.5–70.9% |
| 6. Speed, WebKit 393 px, Worker (laptop, one other core busy) | 79 / 82 moves | USA median 136 ms, **p95 349 ms**, slowest 636 ms; **Germany p95 1,985 ms: over 1.5 s** | Germany b16 p95 1,055 ms |

- **Germany keeps b16** (`MAP_BUDGET` in `js/expert.js`, used only when the knobs name no budget, so arena tables are unaffected; the build tag says b16 there; test "budget per map"). Germany at b48 would be ~13 points stronger (70.8% vs 57.5%); getting it under 1.5 s needs a faster Germany playout (passenger scoring), later.
- Rating: Expert 1830 (+277 over Hard from 83.1%). Strength note rows: b48 maps from these games, Germany its b16 row.
- **Not verified:** a real iPhone; the 3p seat-order effect appears again (Expert after HoardCards 43.4% vs 38.5%; label-swap test passes).

## Phase 2 research checkpoint (2026-12-15, before building)
| Source | What it says | What we take |
|---|---|---|
| Lorentz 2008/2016 (via the MCTS review [Świechowski et al. 2021](https://arxiv.org/pdf/2103.04931)) | Cutting playouts short and scoring with an evaluation function helps in several board games; the best cut point depends on the evaluator; "even a weak function can compare favorably to a long random playout" | Our playouts are not random (Hard plays them), so the bar is higher: measure, don't assume |
| [Lanctot, Winands, Pepels, Sturtevant 2014](https://arxiv.org/pdf/1406.0486) | Early playout termination with heuristic evaluations improved play in Lines of Action, Amazons, Breakthrough | Same idea, truncated playouts (`d<N>`) |
| Silver et al. 2016 (AlphaGo, Nature) | Leaf value = 50/50 mix of value net and full rollout beat either alone | Blend option (`vmix`); and the idea that full games stay in the decision |
| Catan Expert phase 2 (ours) | Net alone did not beat the hand score; a 50/50 blend did; derived inputs helped | Evaluator first, then the net, ablation with/without derived inputs |

## Phase 2 results (measured 2026-12-15, branch expert-phase2; tuning seeds 21-29, USA 2p head-to-head vs b48)
**1. Truncated playouts scored by the hand evaluator lose badly** (Actions, 1,000 games each vs b48): b96 cut at 20 decisions 17.2% (15.0–19.7), b192 cut at 10 11.8%, b144 cut at 6 9.1%. The hand evaluator (expected final points per seat from Hard's plan, ticket odds, spare trains, longest route; `js/expert-eval.js`) predicts the winner poorly: held-out log-loss 0.66 vs 0.693 for an even guess. Worse, a cheap deterministic score is *biased*, and the paired lead test then passes on bias: on 129 positions the hand-scored search left the base move 66 times, b48 only 9 times.
**2. Truncated playouts scored by the value net still lose** (600 games each): b96 cut at 20, net leaf 28.2% (24.7–31.9); with a stricter deviation rule (lead 0.06, 3 standard errors) 44.5% (40.6–48.5). The net deviates 36/129 (still ~4x b48).
**3. What works: screen, then verify** (`c<k>/f<F>`): the net-scored short playouts only choose *which* candidate to test; the base move and that challenger then play F full games each on fresh worlds, and the same paired-lead rule decides. When no challenger screens at least level with the base move, the base move is kept at once. c6/f24: **50.2% (46.2–54.2) vs b48 over 600 games** (equal) at **0.63x b48's think time** (laptop, 66 positions); it left the base move 5/129 times.
**4. Value nets** (`.github/workflows/net.yml` → `tools/net-data.js` → `tools/net-train.py`, PyTorch CPU on Actions; JS forward pass `js/expert-eval.js`, weights `js/expert-net-<map>.js`, float16, JS = PyTorch within 1e-4 on 20 held-out records, test fails with the wrong weights). Data: games 47% Hard v Hard, 47% Expert's base policy v Hard, 6–10% Expert b16 v Hard; 4 turn-start positions a game, each from both seats' views, label = who won; whole games held out (id % 10 = 0). Per-seat MLP (route owner from that seat's side, viewer's tickets, raw + derived numbers) → softmax over seats, 21k weights, 58 KB file.

| Net | Data | Held-out log-loss (all / early / mid / late) | Hand evaluator | Even guess |
|---|---|---|---|---|
| USA 2p, raw + derived | 160k games, 1.28M positions | **0.540** / 0.599 / 0.558 / 0.401 | 0.660 | 0.693 |
| USA 2p, raw only (ablation) | same | 0.556 / 0.601 / 0.565 / 0.459 | | |
| USA 2p, raw + derived, 2x wider (h1 128) | same | 0.542 (overfits after epoch 3: data-limited) | | |
| Germany 2p, raw + derived | 60k games, 480k positions | **0.576** / 0.654 / 0.605 / 0.402 | 0.811 | 0.693 |

Derived inputs help most late in the game (0.401 vs 0.459).
**5. Ablation in play** (USA 2p vs b48, 1,000 games each, seed 25, c6/f24): with derived inputs **53.1% (50.0–56.2)**, raw only 54.5% (51.4–57.6): no difference in strength we can see; the raw-only net cost about twice the think time on the same runner type (262 vs 128 ms a decision; it screens less sharply, so more full verifications). The derived net stays.
**6. Spending the saved time on verification** (USA 2p vs b48; think time = mean ms a decision relative to b48, laptop Node, 112 positions, interleaved so machine load hits all alike):

| Knobs | Net | Games (seed) | Win vs b48 (95%) | Think time vs b48 |
|---|---|---|---|---|
| c6/f24 | first (laptop) | 600 (23) | 50.2% (46.2–54.2) | |
| c6/f24 | Actions | 1,000 (25) | 53.1% (50.0–56.2) | 0.61x |
| c6/f40 | first | 800 (24) | 56.4% (52.9–59.8) | |
| c8/f32/p2 (verify 2 challengers) | first | 800 (24) | 54.8% (51.3–58.2) | |
| **c6/f32** | Actions | 1,000 (27) | **57.0% (53.9–60.0)** | **0.72x** |
| c6/f40 | Actions | 1,000 (27) | 57.2% (54.1–60.2) | 0.85x |

f40 adds nothing over f32, so **c6/f32 is the candidate** (more strength than b48 for less mean think time; its slowest moves are longer, p95 ~1.0–1.1x b48 in Node).
**7. Germany: not fixed.** The Germany net (log-loss 0.576) screens less sharply and Germany has more candidates, so verification runs on most moves: c6/f24 cost 1.06x b48, c4/f16 0.66x b48 but only **41.3% (37.5–45.3) vs b48** (600 games, seed 26) and in WebKit its p95 was 2.7x b16's (over 1.5 s). Germany keeps v1 b16; its net stays in `data/nets/` for later. Getting Germany to b48 strength under 1.5 s needs a faster Germany playout (passenger scoring in Hard's planner), not the evaluator. A net screens only its own map and player count; elsewhere Expert plays the phase-1 search move for move (test).

**8. Gates for Expert v2.0 (commit d0e7c3e, new seeds, each run once, all passed → shipped).** JSON in `docs/strength/2026-12-15-v2-gate-*.json`.

| Gate | Games (seed) | Result | Needed | v1 b48 |
|---|---|---|---|---|
| v2.0 vs v1 b48 head to head, USA 2p | 4,000 (3101) | **55.2% (53.7–56.8)** | interval above 50% | – |
| v2.0 vs frozen Hard, USA 2p | 4,000 (3201) | **86.8% (85.7–87.8)** | above 50% | 83.1% |
| HoardCards vs v2.0 | 1,000 (3501) | 24.3% (21.8–27.1) | below 50% | 28.8% |
| Blocker / LongRoute / Hungry / Blind vs v2.0 | 1,000 each (3502–3505) | 10.6 / 3.1 / 2.8 / 7.2% | below 50% | 13.0 / 6.4 / 3.5 / 13.8% |
| 3p, 4p, real-table 3p, other maps | – | not re-run: v2.0 plays move for move like b48 there (tests/expert-net.test.js) | | |
| WebKit 393 px, USA, 125 moves, interleaved with b48 on the same positions (laptop at ~25% load) | – | v2.0 median 57 ms, **p95 583 ms**, max 935 ms; b48 173 / 396 / 748 ms | p95 ≤ 1.5 s | |
| WebKit 393 px, Germany (b16, unchanged), 82 moves | – | median 286 ms, p95 725 ms, max 1,549 ms | p95 ≤ 1.5 s | |

Arena ms a decision on Actions (234 for v2.0 vs Hard, 183 for b48's gate) ran on different runner CPUs, so it doesn't compare; the fair measures are the interleaved ones (Node mean 0.72x b48, WebKit table above).

## Phase 3 research checkpoint (2026-12-16, before building)
| Source | What it says | What we take |
|---|---|---|
| Anthony, Tian, Barber 2017, "Thinking Fast and Slow with Deep Learning and Tree Search" ([arXiv:1705.08439](https://arxiv.org/abs/1705.08439)) | Expert Iteration: a net learns from the search's own games and choices, then guides the next, stronger search; repeated | League data played by v2 itself (the "expert"), the net retrained on it, gated against v2 |
| Silver et al. 2018, AlphaZero (Science 362) | Value target = final outcome of self-play games | Winner stays the main target |
| "Lessons from AlphaZero, part 4: improving the training target" (Oracle AI blog, 2018) | Averaging the game result z with the search's value q trained faster/better in Connect Four | Target 0.7 z + 0.3 q, compared with z alone on the same data |
| Vinyals et al. 2019, AlphaStar (Nature 575) | A league of past selves and exploiters keeps self-play from forgetting how to beat older or odd strategies | Opponents: v2 70%, b48/b16 12%, frozen Hard 8%, exploiters 10% |
| Catan phase 3 (ours, `Catan/docs/ai-strength.md` §4e) | League + 0.7z/0.3q retrain: small gain alone (26.5% vs 25% fair in 4p); q and z variants equal | Expect a small gain here too: our net only screens candidates, full playouts still decide |

Data cost (measured 12-16, laptop under load): a v2 v v2 league game ~55 s on the laptop (~17 s on a runner, reasoned from phase 0's 3.3x).

## Phase 3 results (2026-12-16; tuning seeds 41-61, gate seeds 4101+)
**Outcome:** Expert v2.1 shipped on branch expert-phase3 (commit 8e0560f): value nets on USA 3p and Germany 2p, both passing every gate (items 2 and 3). The USA 2p league retrain gained nothing (item 1). The USA 4p net screened well but its default search fails the speed gate (item 4). Stopped at the ~100 Actions job-hour rule (about 100 used; 8.8 h were spent on a 4p gate cancelled for speed).
**Update (extension, item 5):** Germany c3 shipped as v2.2; the 4p net at c4/f24 failed its head to head (25.4%). **Next step (not started):** a stronger 4p net (more data than 40k games, it overfit early) before another 4p gate; c2/f12 is cheaper still and would likely do worse than c4. For USA 2p, more league data (6,000 games was likely too few) or a bigger search budget, not a retrain on the same data.

1. **League data, USA 2p** (net run p3-l1): 12,000 games planned in 4 jobs; **2 jobs hit the 6-hour Actions limit and were lost** (a league game took ~27 s a process on the runners, not ~17). Kept: 6,000 games, 120k records, every one with the search's value q. Fix for later runs: `net-data --maxSec` stops between games (workflow: 5 h). Nets (run p3-l1t, phase-2 data + league x3): held-out log-loss on league positions **v2 net 0.5915, winner-only 0.5944, q3 (0.7 winner + 0.3 q) 0.5803, q3i (q3 warm-started from v2's net) 0.5783**; the search value alone 0.614. Screens vs v2 (Actions, seed 61, 1,000 games each): **q3i 48.3% (45.2-51.4), q3 49.0% (45.9-52.1): no gain, nothing gated** (iteration 1 of the stop rule; matches Catan, where the league retrain gained little alone).
2. **USA 3p net** (net run p3-u3: 60k games, 45% Hard, 45% base policy, 10% b16, 6 positions a game from every seat): held-out log-loss **0.862** (even guess 1.099, hand evaluator 0.993); overfits after epoch 2 (data-limited). Screen vs 2 x b48 (Actions, seed 51, 1,500 games): **37.2% (34.8-39.7)**, fair 33.3%. Cost: Node 1.06x b48 (laptop, 67 positions, interleaved); **WebKit 393 px p95 568 ms (b48 449 ms)**. Runner arena 447 ms a decision (3 Expert seats a game). **Gates (Expert v2.1, all PASS):** head to head vs 2 x b48 (seed 4301, 2,001 games) **38.9% (36.8-41.0)**; vs 2 frozen Hard (4302, 1,500) **70.2% (67.8-72.5)** (b48 64.0%); Hard vs 2 Experts (4303, 1,500) **6.7% (5.6-8.1)** (b48 11.1%); HoardCards vs 2 Experts (4304, 1,002) **13.5% (11.5-15.7)** (b48 18.1%); WebKit 393 px through the shipped worker p95 **603 ms**. Shipped in v2.1.
3. **Germany** (no new data; the phase-2 Germany net with a cheaper screen): 2 short playouts (8 decisions) a candidate, a challenger is verified only if it screens >= 0.04 above the base move, then 12 full games a side (`MAP_KNOBS`). Laptop tuning vs b16 (240 games each): **c2/f12/e-0.04/sd8 60.8% (54.5-66.8)**, c3/f12/e-0.02 64.6% (58.3-70.4). WebKit 393 px (123 positions, interleaved): b16 p95 576 ms, **c2 variant p95 861 ms**, c3 variant 1,085 ms. The cheaper c2 variant is gated (more room under 1.5 s on a real phone). **Gates (all PASS):** head to head vs b16 (seed 4101, 2,000 games) **58.4% (56.2-60.5)**; vs frozen Hard (4102, 1,000) **62.8% (59.8-65.7)** (b16 57.5%); exploiters vs b16 / vs v2.1: HoardCards 44.9 / **39.4%** (4201, 1,000), Blocker 36.4 / **35.2**, LongRoute 27.4 / **18.6**, Hungry 13.4 / **13.4**, Blind 29.2 / **26.4%** (4202-4205, 500 each); WebKit 393 px through the shipped worker p95 **1,151 ms**. Shipped in v2.1.
4. **USA 4p net** (net run p3-u4: 40k games, 5 positions a game): held-out log-loss **1.079** (even 1.386, hand 1.209). b48 WebKit p95 425 ms (74 positions). Screen vs 3 x b48 (seed 52, 800 games): **29.1% (26.0-32.3)**, fair 25%. **Speed FAIL at c6/f32:** WebKit 393 px through the worker (3 games, 114 positions, interleaved): b48 p95 1,240 ms (the earlier 425 ms used fewer, earlier positions), net c6/f32 **1,698 ms**, c4/f24/e-0.02 1,198 ms, c3/f16/e-0.04/sd10 1,206 ms, c2/f12/e-0.04/sd8 807 ms. Gate p3-g4a (c6/f32) was cancelled after 8.8 job-hours because it could not ship; not shipped. The cheaper variants are not strength-tested.
5. **Extension (coordinator, +~40 job-hours, 12-16/17).** **USA 4p c4/f24/e-0.02** (WebKit p95 696-1,198 ms, always below b48 interleaved): gate p3-g4b, **head to head vs 3 x b48 25.4% (23.5-27.4), FAIL** (fair 25%); the other tables passed (vs 3 Hard 61.2%, b48 56.7%; Hard vs 3 Experts 4.0%; HoardCards vs new / vs b48 12.9 / 13.8%). The cheaper screen gives back what the net adds; c6/f32 re-timed p95 2,143 ms vs b48 1,809 ms (loaded laptop), so it fails speed and was not gated. Iteration 2 without a passing gate. USA 4p stays on b48 (its own p95 swings 814-3,011 ms with laptop load; under 1.5 s on a quiet laptop). **Germany c3/f12/e-0.02 (full-depth screen):** gate p3-gde4, **all PASS**: head to head vs v2.1 (seed 4501, 2,000 games) **53.9% (51.8-56.1)**; vs frozen Hard (4502, 1,000) **66.7% (63.7-69.6)** (v2.1 62.8%); HoardCards vs c3 / vs v2.1 same seed 4503: **38.1 / 38.7%**; Blocker / LongRoute / Hungry / Blind (4504-4507, 500 each) **32.0 / 20.2 / 13.4 / 24.4%** vs v2.1's 35.2 / 18.6 / 13.4 / 26.4% (LongRoute +1.6 points, not significant, z 0.65). Speed: WebKit 393 px p95 **1,085 ms** (quiet laptop, 12-16, interleaved with b16 576 / c2 861); on 12-17 the laptop was at 83-92% CPU from other work and every setting was ~7x slower (b16 4,212 / c2 9,440 / c3 7,688 ms p95), c3 no worse than c2. Shipped as v2.2. Extension job-hours: ~16 (4p) + ~10 (Germany).
6. **USA 4p net, second try (12-17, +~30 job-hours budget).** Net run p3-u4b: 180k new games (seed 8401, 2 positions a game a seat) + the 40k old, 2.24M records, 15 epochs keeping the best held-out epoch; variants d1 (wd 1e-4, dropout 0.1) and r1 (wd 1e-3, dropout 0.2). Held-out log-loss **r1 1.035**, d1 1.036 (old net 1.079 on its own split, hand 1.209, even 1.386); held-out loss now falls to epoch 9-10 (no early overfit). Committed as `data/nets/usa4p2-w.js`. Screen at c4/f24/e-0.02 vs 3 x b48 (seed 53, 1,200 games): **26.2% (23.8-28.7)**, not clearly above 25%, so no gate (rule: gate only on a clear screen). A better net did not move the result (old net 25.4% at the same knobs): at 4p the c4/f24 search, not the net, is the limit, and c6/f32 is too slow for the phone. **USA 4p stays on b48.** Job-hours: ~7.9 (data + training) + ~5.6 (screen).
7. **Faster search, then USA 4p at c6/f32 (12-17/18).** Profile (Node, 4p c6/f32): the net was 0.4% of the time; Hard's playout code ~75% (Steiner plan + dijkstra ~30%, legalIn ~15%, ctx ~14%, cardNeed ~10%). Speed-only changes, same moves: dijkstra on a (distance, city) heap that settles the same city as the scan; legalIn reads deck sizes instead of copying the state (the copy made the state a V8 prototype and slowed all reads); hardDraw's 10 card counts without allocations; plan skips the order that repeats its first; payOptions dedupes on the same fields without JSON; the Expert's seat reuses the plan Hard just built. Proof: tests/ai-speed.test.js (20 games on 10 tables, every decision of Hard/Medium/Easy on views and playout worlds, legalIn and Hard's plan vs the frozen tests/ai-ref.js, plus recorded Expert moves; a wrong tie-break fails all 11). Node A/B 54 positions: same move 54/54, time x0.57. WebKit 393 px (quiet laptop, interleaved, 114 positions): **b48 p95 292 ms** (814 ms before), **net 2 c6/f32 p95 357 ms**. Screen c6/f32 vs 3 x b48 (seed 54, 1,200): **29.8% (27.2-32.4)**. **Gates (all PASS):** head to head (4421, 2,000) **28.9% (26.9-30.9)**; vs 3 frozen Hard (4422, 1,000) **63.4%** (b48 56.7%); Hard vs 3 Experts (4423, 800) **3.0%**; HoardCards vs 3 v2.3 / vs 3 b48 (4424, 800 each) **13.1 / 12.5%** (+0.6, z 0.35, within noise). Shipped as v2.3. Job-hours: ~4 (screen) + ~11.6 (gate); the 4p second try in all ~29 of its 30.
8. **Bigger searches with the faster playouts (12-18, new 30 job-hours).** WebKit 393 px, interleaved (laptop 13-40% busy): USA 2p c10/f64 p95 739 ms (c6/f32 405); USA 3p c10/f64 843 ms (c6/f32 465); Germany c6/f24 1,836 ms (too slow), c4/f16 1,244 ms (v2.2 830). Screens (1,200 games each vs the shipped setting): **USA 2p c10/f64 56.3% (53.5-59.1)**, **USA 3p c10/f64 37.3% (34.6-40.0)**, Germany c6/f24 56.6% (too slow), **Germany c4/f16 51.9% (49.1-54.7): no clear gain, not gated**. **Gates, all PASS:** USA 2p head to head (4601, 4,000) **53.2% (51.6-54.7)**; vs frozen Hard 89.9% (v2.0 86.8%); exploiters 22.4 / 9.2 / 2.2 / 2.8 / 5.9% (v2.0 24.3 / 10.6 / 3.1 / 2.8 / 7.2). USA 3p head to head (4611, 2,001) **36.8% (34.7-39.0)**; vs 2 frozen Hard 74.1% (v2.1 70.2%); Hard vs 2 Experts 6.2% (6.7); HoardCards vs 2 Experts 14.1% (13.5, other seed, +0.6 within noise). **But c10/f64 is too slow for a phone:** re-timed through the page worker it measured p95 739-1,702 ms (USA 2p) and 843-1,673 ms (3p) as laptop load varied (always ~1.8x c6/f32); the coordinator's rule: ship a 2p/3p setting only at quiet-laptop p95 <= ~1,100 ms. Middle settings (interleaved, laptop 30-45% busy): USA 2p c6/f32 694, c8/f40 818, **c8/f48 922**, c6/f48 945 ms; USA 3p c6/f32 847, **c8/f40 1,047**, c8/f48 1,288, c6/f48 1,273 ms. Screens vs c6/f32 (1,200 games): **USA 2p c8/f48 51.6% (48.8-54.4): no clear gain, USA 2p stays c6/f32**; **USA 3p c8/f40 36.3% (33.7-39.1): gated** (p4-g3b, seeds 4621-4624): **head to head 35.1% (33.1-37.3), FAIL** (interval not clear of 33.3%); vs 2 frozen Hard 70.6%, Hard / HoardCards vs 2 of it 6.8 / 14.3%. **No v2.4: no mode passed both speed and strength.** The lesson: at 2p/3p the gain needs about 1.8x the search (c10/f64), which a phone cannot afford under load; the next lever is a stronger net (more data, as the 4p net 2 showed) rather than more search.
9. **Stronger 2p/3p nets at the shipped search (12-19/20, cap 30 then 40 job-hours).** Net runs p5-u2 (USA 2p: 240k new games, seed 9101, 3 positions a game a seat, + phase-2 data; 2.72M records) and p5-u3 (USA 3p: 180k new, seed 9201, + the 60k old; 2.16M). Held-out log-loss: **2p d1 0.527** (r1 0.528; shipped net 0.540 on its own split; hand 0.662), **3p r1 0.844** (d1 0.847; shipped 0.862; hand 0.993). Committed as `data/nets/usa2p3-w.js`, `usa3p2-w.js`. Screens at the shipped c6/f32 (1,200 games, seeds 77 / 78): **USA 2p net 3 51.9% (49.1-54.7)**, **USA 3p net 2 35.6% (32.9-38.3)**: neither clearly ahead, no gate, nothing shipped. Better held-out loss again did not turn into a clear win at the same search (as the 4p net 2 at c4/f24); at 2p/3p the shipped nets are already close to what this data recipe gives. Job-hours: data 25.2 (2p 14.2, 3p 11.0) + screens 4.2 = **29.4**. Germany stays at c3/f12; a Germany net retrain did not fit the budget. Job-hours (runner CPU-seconds / 4 cores): screens ~14.6, gates ~34 (USA 2p c10 9.7, USA 3p c10 14.7, USA 3p c8/f40 9.7): **~49 of the 30** (over: the c10/f64 gates passed strength before the stricter speed rule, then the middle settings were added).

## Compute (reasoned; replaced by phase 0's measured numbers)
One Expert seat ≈ 65 decisions a game; at ~0.3 s a decision ≈ 20 s a game. 4,000 games ≈ 22 CPU-hours ≈ 4 job-hours on 4-core runners (~25 min wall on 10 jobs). Phase 1 total (gates 1–4, ~25,000 games, real tables with 2 Experts) ≈ ~250 CPU-hours ≈ 60 job-hours, about one wave of 10 jobs. Laptop only builds and spot-checks (≤ 2 heavy processes).

## Options (ranked)
**D** determinized search with Hard playouts, win-only score (v1, ships alone). **E** = D + evaluator / value net + league (phases 2–3). **C** tune Hard's knobs more: side quest. **A** outside engine/bot (nothing strong; best code unlicensed) and **B** plain PPO (Tufts failed; Yang shrank the map): no.

## Expected strength (reasoned)
Vs Hard at 2p: v1 55–70% (search on the same policy usually gains a few to ~15 points; ticket guessing caps it), higher with the evaluator. The deck adds real luck, so no computer wins every game; "can't keep a winning record" is the target.

## How this could be wrong
- **Strategy fusion / wrong ticket guesses:** worlds with mis-guessed rival tickets make rivals look weaker than they are, so the search can feel safe and drift. Mitigation: deviate from Hard only on a paired lead; an **oracle check** (true rival tickets) shows how much better guessing could gain.
- **Hard as playout policy** hides strategies Hard never plays (hoarding, late tickets); exploiters and later the net are the fix — measured.
- **Speed:** phone timing unmeasured until `speed.html`; WebKit-on-laptop is a stand-in.
- **4–5 players** are noisy: thousands of games per count, so fewer maps at first.
- The 85% HoardCards figure is 100 games vs weak bots, not vs our Hard.

## Deliberately NOT planned
Copying unlicensed code (Silva, dandob1, geckods, ss2cp, JMooreo). Plain PPO from scratch. Kaggle or paid compute. Expert in online rooms (later). Replacing Hard. One net for all maps. House rules in Expert's first gates (Expert plays them, ungated). A 10× copy-free simulator in v1 (measured: not 10×).

## Questions for Tim
a. Name "Expert"? · **answered: yes.**
b. USA 2-player first, then 3–5 players, then other maps one at a time? · **done that way (recommended).**
c. Credits in the repo only (NOTICE: Õunmaa thesis, Silva et al., willdzeng BSD-3)? · **answered: yes.**
d. Free GitHub Actions (public repo, $0), no Kaggle? · **answered: yes.**
e. Go on phases 0–1? · **answered: go given 12-15.**
f. Which knobs/styles reach the menu, and how tracking shows on the site? · open; default nothing new on screen besides "Expert".
