# Plan: a near-unbeatable Ticket to Ride computer (2026-12-15)

## Tim's words
- 2026-12-14: "I don't necessarily mean perfect, I mean virtually as good as you can reasonably get them, and being nearly impossible to have a winning record against in the long run, no matter the human."
- 2026-12-15: "that's awesome. Let's start with Catan and then do Ticket to Ride ans Skull king. Make a even more in-depth plan for each of them. Maybe look much more into if anyone has done any work with them and if we can use any of it. Really start to thing about how we can build the AI and what we should do with each step."
- Earlier: "using other github code is a useful process for going very far without much more."

**Status:** NOTHING IS BUILT. Game #9 of `manager-data/board-games-ai-plan.md`; its shared rule applies (ship only on a clear measured win, ≤ 1–2 s a move on a phone in a Web Worker, hole check, new top level "Expert", Easy/Medium/Hard untouched).

## Answer
Build a search computer in our own JS engine: each turn it re-deals what it can't see (rivals' hands and tickets, guessed from what they drew and built), plays every good candidate move out to the end many times, and picks the move that **wins** most often; then sharpen it with a small value network fed raw state plus the numbers the site already computes, trained on self-play run free on GitHub Actions. No outside project is strong enough to copy; two give sparring partners, and one gives a warning: a simple "hoard cards, then grab long routes" bot beat every other computer ~85% of the time.

## What others have done (and what we take)
| Who / what | Method | Measured result | License | What we take |
|---|---|---|---|---|
| Õunmaa, Leiden MSc 2022 ([pdf](https://theses.liacs.nl/pdf/2021-2022-OunmaaM.pdf)), in the TAG framework | MCTS (40,000 model calls, random playouts, score heuristic) + 3 hand bots, 4p | 100 games a map: **HoardCards** (draw ~20 turns, then longest routes) won **85% USA, 79% Europe, 80% Germany, 75–86% other USA decks**; MCTS **0–6%**, ~10 s a move. HoardCards beat 6 of 8 first-time humans | TAG is MIT (Java), but its Ticket to Ride code is **not in TAG's main branch** (tree checked 12-15). No stations/tunnels | **HoardCards as an exploiter** (rewritten from the description). **Warning:** random playouts + score heuristic fail |
| de Mesentier Silva et al. (NYU), FDG 2017 + 2018 ([pdf](https://pcgworkshop.com/archive/silva2018evolving.pdf)); [engine](https://github.com/fernandomsilva/Ticket-to-Ride-Engine) | 4 hand bots: Hungry, Path, One-Step Thinker, Long-Route Junkie | Design analysis only; often **> 100 legal moves, average > 60** | **None** (Python 2) | The 4 styles as sparring partners, **rewritten** (ideas only) |
| Yang et al., IEEE Access 2023 ([doi](https://doi.org/10.1109/ACCESS.2023.3287100)) | PPO self-play | Beat heuristic bots **on a scaled-down game** (abstract; full text not read) | Paper | Self-play works small; ours is full size |
| Zhou, MIT MEng 2022 ([dspace](https://dspace.mit.edu/handle/1721.1/147529)) | Policy gradient vs evolution strategies | Training with cards visible first helped hidden-card play (abstract) | Thesis | "Warm up with full information" (cheap phase-3 try) |
| Tufts report ([pdf](https://www.eecs.tufts.edu/~jsinapov/teaching/comp150_RL/reports/Nguyen_Dinjian_report.pdf)); JMooreo (DQN); mcandocia (Keras) | Plain RL | Tufts **could not get an agent to learn**; others report no numbers | none | Confirms: don't start with plain RL (Bank lesson) |
| [willdzeng/ticket_to_ride](https://github.com/willdzeng/ticket_to_ride) | Cost-function bots + an "Adversarial" path blocker | No numbers | **BSD-3**, Python | Blocker idea as an exploiter |
| dandob1 (MCTS, random playouts), geckods (Go, GA-tuned), ss2cp (Java), Kiryushin-Andrey (MIT web game) | Hand bots / naive MCTS | No head-to-head numbers | none / none / none / MIT | Nothing |
| Official app (Asmodee/Marmalade) | "learnings from over one hundred master players" (store text) | Reviews: 2011 "horrible", Engadget "beatable more often than not", Xbox: easy 1v1 | Closed | The bar is low |
| Huchler, Maastricht MSc 2015 (cited by Õunmaa) | MCTS + progressive unpruning | Only vs other MCTS | Not found online | Widen candidates gradually |

Searches (12-15): web — Silva agents, "Ticket to Ride reinforcement learning github", "…Monte Carlo tree search bot paper", app reviews, Huchler, Zhou; GitHub — "ticket to ride" (top 30 by stars), "ticket to ride ai", "…reinforcement learning", "ticket-to-ride mcts", "ttr bot", "tickettoride agent", "…alphazero". **No published Ticket to Ride computer is proven strong against strong opposition; no open trained net.**

## Evidence (graded)
| Fact | Grade |
|---|---|
| Engine, Node, 1 process, Hard vs Hard USA 2p: **23.5 games/s** (130 decisions a game); Easy 25.6; Europe 2p 17.4; USA 4p **9.1** | measured 12-15, scratchpad script, 10–15 s a row |
| One Hard decision (incl. `view`): **0.23 ms mean, 22 ms max** (2p); 0.32 / 100 ms (4p) | measured, same run |
| One `apply` = **90–130 µs**, mostly the JSON copy of the state (`engine.js` `clone`) → a mid-game Hard playout ≈ 20 ms, so ~50 playouts per laptop-second. A copy-free simulator is needed (10–30× expected) | measured + reasoned |
| GitHub Actions, public repo: 4 vCPU / 16 GB runners, free, 20 jobs at once, 6 h a job; `TimothyHadfield/ticket-to-ride` is **PUBLIC** (`gh repo view` 12-15) | documented ([docs](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)) + checked |
| Hard beats Medium 64–79% by map; arena old-vs-old fair (49.4%, 49.5%); EV ticket draws and blocking were tried for Hard and lost | measured 10-27 / 12-01 |

## What exists today
Six maps (USA + 4 ticket decks, Europe, Nordic, India, Switzerland, Germany), 2–5 players, house rules. Pure seeded engine. Hard = Steiner-style plan + tuned ticket knobs. `tests/arena.js` (vs frozen `tests/baseline-ai.js`, 95% intervals). `js/odds.js` already computes ticket chances, keep advice, route heat; the page guesses rivals' tickets (`Play.guess`).

## Options
| | Option | Cost | How it fails |
|---|---|---|---|
| A | Reuse an outside engine/bot | Ports, licenses | Nothing strong exists; best code unlicensed; rules differ |
| B | Plain self-play RL (PPO) | Weeks of Actions | Full map too big (Tufts failed, Yang shrank it); the Bank failure |
| C | Tune Hard's knobs more | 1 session | Already mined; HoardCards-type holes stay |
| **D** | **Determinized search, Hard playouts, win-only score** | 2–3 sessions | Inherits Hard's blind spots; too few playouts without a fast simulator |
| **E** | **D + value net (raw + derived inputs) + league** | 3–5 sessions, free compute | Net plateaus; inputs differ between training and page |

**Ranked:** 1. D then E (D ships alone if it wins). 2. D alone if the net never beats playouts. Never A or B as the main path.

## The build, step by step
**What it sees (only through `view`):** routes and owners, face-up cards, deck/discard sizes, my hand and tickets, rivals' hand counts. **Card counting:** face-up cards a rival takes are known until spent. **Rival tickets:** weight every possible ticket by how well the rival's claims fit its cheapest path (`Play.guess` made Bayesian: an ignored path loses weight each turn); near-uniform early.

**Decisions:** draw (each face-up colour, locomotive, blind), claim (route + payment), draw tickets and which to keep, station, tunnel pay. Blocking isn't separate: a claim that cuts a rival's likely path scores well in playouts.

**Search (Expert v1):** candidates = Hard's top ~6 claims, every distinct draw, tickets (when Hard's knobs allow), each keep-set. For each of N re-deals (unseen cards shuffled into rival hands and deck, rival tickets sampled from the weights), play each candidate to the end with lightly randomized Hard for every seat; score **1 win, ½ tie, 0 loss**. Successive halving drops bad candidates early; a two-card draw is one combined choice.

**Fast simulator:** copy-free engine for playouts (typed arrays, undo instead of copy), checked move-for-move against `engine.js`.

**Value net (Expert v2):** small per-map net (~50–150k weights, ≤ 0.5 MB int8), output = win chance per seat; cuts playouts after ~10 turns. Label = the final **win/loss**, never points.

**League:** self 70%; older Experts, frozen Hard, HoardCards, Long-Route, Hungry, Blocker 30%.

**Compute (reasoned from measured speed, runner core ≈ laptop core):** 20 jobs × 4 cores. Plain Hard self-play ≈ 1,900 games/s (1 M games in ~10 min). Expert vs Expert at 0.3 s a decision ≈ 40 s a game → ~7,000 games/hour, ~40,000 per 6 h run. A 4,000-game arena vs Hard ≈ 20 min. Laptop only builds and spot-checks (≤ 3 processes).

**Phone:** Worker with a fixed 1 s budget; laptop Node first, then WebKit at 393 px.

**First:** **USA 2p**, then USA 3–5p (fair share 33/25/20%), then Europe (stations, tunnels, ferries), then the rest.

## Derived inputs (hand-made features)
Decision (12-15): the net gets **raw state and derived numbers**, computed by the site's own code (`js/graph.js`, `js/odds.js`, `js/ai.js`) so training and page match exactly. Costs measured 12-15 on 40 USA 2p mid-game positions (after 60 moves, 2.4 tickets held), laptop Node; phone assumed 2–3× slower.

| Feature (per seat where it applies) | Kind | Code | Cost per eval |
|---|---|---|---|
| Cars still needed per ticket (cheapest path on the current board), done flag | exact | `G.shortest` + `O.costFn` | **82 µs** (all held tickets) |
| Cars + claims for my whole ticket plan | exact | `G.plan` | **157 µs** |
| Ticket finish chance | estimate | `O.ticketChances` | **1.4 ms** at 20 samples, 9.2 ms at the site's 200 → too slow per leaf; use at the root only, or a 0-sample turns-vs-turns-left ratio (≈ the 82 µs above) |
| Cards needed per colour vs held | exact | `ai.js cardNeed` on the plan | ~10 µs (reasoned, arithmetic) |
| Face-up / deck colour odds from card counting | exact | new, small (counts) | ~5 µs (reasoned) |
| Rivals' likely tickets (top weights + their remaining cars) | estimate | `Play.guess` logic, moved into `odds.js` | **1.6 ms** per rival for every deck ticket → once per turn, updated incrementally, not per leaf |
| Cars left, turns left, last-round flag | exact | state | ~0 |
| Longest-route length and standing | exact | `G.longestTrail` | **29 µs** (both seats) |
| Hard's opinion: its chosen move + plan cost | opinion (net may override) | `AI.choose` | **99 µs** |

Per-leaf set (all but the two slow ones) ≈ **0.4 ms** laptop → ~1 ms phone → ~1,000 leaves per phone-second: enough. The two slow ones are computed once per real turn and passed down.

**Ablation (part of phase 3):** train two nets on the same compute and data — raw only vs raw + derived — and compare arena strength (4,000 games each vs frozen Hard and head-to-head) and how fast each reaches its plateau. Keep what measures better; drop any single feature whose removal costs nothing measurable.

## Phases (each ships on its own, or ships nothing)
**0. Bench.** HoardCards, Long-Route, Hungry, Blocker rewritten in `tests/partners.js`; arena gets mixed tables (3–5p) and an Actions workflow per map. *Done when:* frozen Hard vs each partner per map is in `docs/ai-strength.md`, repeatable from one command, workflow green. If Hard loses to HoardCards, that alone is a finding for Tim.

**1. Fast simulator + guesser.** *Done when:* 10,000 seeded games identical move-for-move to `engine.js`; playouts ≥ 10× faster (measured); the guesser has a rival's real ticket in its top 5 more often than the coverage-only guess (2,000 games).

**2. Expert v1 (search, USA 2p).** *Done when:* ≥ 4,000 games vs frozen Hard, 95% interval clear of 50%; ≥ 1,000 vs each partner, all clear of 50%; ≤ 1.5 s a move in WebKit at 393 px (Worker); hole check (HoardCards, Blocker, always-blind) passes. Same test at 3–5p (clear of fair share) and per map before each map is switched on.

**3. Value net (USA 2p) + derived-inputs ablation.** *Done when:* the net's win prediction beats a score-only baseline on held-out games; the ablation above is run and reported; net-cut search beats v1 over 4,000 games at the same phone time; download ≤ 1 MB.

**4. League + other maps.** Repeat 3 per map/player count. *Done when:* each passes phase 2's test vs frozen Hard and vs the previous Expert.

**5. Real world.** Tim's challenge log vs Expert; any game he wins is replayed to find the losing move.

## Expected strength (reasoned)
Vs Hard at 2p: 65–80% for v1, higher with the net. The deck adds real luck, so no computer wins every game; "can't keep a winning record" is the realistic target.

## How this could be wrong
- **Hard as playout policy** may hide strategies Hard never plays (hoarding, late tickets); the partners and the net are the fix — measure.
- **Ticket guessing** may mislead early; sample near-uniform until rivals have built.
- **Speed:** the 10× simulator and phone speed are guesses until measured; with ~50 playouts a move v1 may not beat Hard. Runner core speed is assumed.
- **Derived inputs** could make the net copy Hard's opinion; the ablation catches it.
- **4–5 players** are noisy: thousands of games per count, so fewer maps at first.
- The 85% HoardCards figure is 100 games vs weak bots, not vs our Hard.

## Deliberately NOT planned
Copying unlicensed code (Silva, dandob1, geckods, ss2cp, JMooreo). Plain PPO from scratch. Kaggle or paid compute. Expert in online rooms (later). Replacing Hard. One net for all maps. House rules in Expert's first release.

## Questions for Tim (recommended answers)
a. Name for the new top level? · recommended: **"Expert"** (yours to change).
b. USA 2-player first, then 3–5 players, then other maps one at a time? · recommended: **yes**.
c. Credit line for ideas (Õunmaa thesis, Silva et al., willdzeng BSD-3)? · recommended: **yes, in the repo only** (a NOTICE file).
d. Train on free GitHub Actions (public repo, $0)? · recommended: **yes**; no Kaggle.
e. Go on phases 0–1? · waiting for your "go".
