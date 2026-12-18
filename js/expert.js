// Expert computer (docs/expert-computer-plan.md, phase 1): determinized Monte Carlo search on top of Hard.
// It sees only its seat's view (T.view). For each real decision it lists a few candidate moves (Hard's own move,
// Hard's best claims, a blind draw, more tickets, every way to keep tickets), deals several "worlds" that agree
// with everything this seat has seen (rivals' hands from the unseen cards, rivals' tickets weighted by how well
// their claims fit them, the decks in random order), plays each candidate to the end of the game in each world
// with Hard for every seat, and keeps the move that wins most often (ties: share; equal shares: bigger margin;
// still equal: Hard's move). Same worlds for every candidate, so only the move differs.
// Knobs: budget = playouts per decision (fixed, so a phone plays exactly what the arena measured);
// slip = chance of taking the runner-up when it is close; style = which extra candidates are considered.
// Browser: window.TTRExpert. Node: require('./expert.js').
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const T = isNode ? require('./engine.js') : root.TTR;
  const AI = isNode ? require('./ai.js') : root.TTRAI;
  const X = AI._x;
  const { COLORS, LOCO } = T;
  // v2.0 (phase 2): where a value net exists for the map and player count (USA 2p), screen then verify (c6/f32);
  // everywhere else exactly v1's search (b48; Germany b16)
  // v2.1 (phase 3): Germany 2p screens with its own net and cheaper knobs (MAP_KNOBS); USA 3p has its own net (c6/f32)
  // v2.2 (phase 3): Germany screens 3 candidates (c3/f12/e-0.02, full-depth screen), gated vs v2.1's c2
  // v2.3 (phase 3): USA 4p has its own net (c6/f32), affordable since Hard's playout code got ~1.7x faster (same moves)
  const VERSION = 'v2.3';
  const STYLES = ['neutral', 'blocker', 'long'];
  const DEFAULT = Object.freeze({ budget: 48, slip: 0, style: 'neutral', maxMs: 0, lead: 0.02, z: 2, sigma: 12, beta: 6, base: 'hoard', hoard: 22, model: 1, depth: 0, temp: 12, leaf: 'net', net: '', screen: 6, verify: 32, gap: 0, top: 1 });
  const HOARDER = Object.freeze({ base: 'hoard', hoard: 22 }); // how a rival that looks like a hoarder is played out
  // maps where the default budget would break the speed limit (p95 <= 1.5 s, WebKit 393 px): their own gated budget.
  // Used only when the knobs don't name a budget (the page); arena tables always name theirs.
  // Phase 3: such a map also gets its own screen-then-verify knobs (used only when its net is loaded; without it the
  // plain search with that budget, exactly as before).
  const MAP_BUDGET = Object.freeze({ germany: 16 });
  const MAP_KNOBS = Object.freeze({ germany: Object.freeze({ budget: 16, screen: 3, verify: 12, gap: -0.02 }) });
  const budgetFor = (o, mapId) => (o.budgetSet || !MAP_KNOBS[mapId] ? o : Object.assign({}, o, MAP_KNOBS[mapId]));

  function mulberry(a) { a = a >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function shuffle(rnd, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  const keyOf = a => JSON.stringify([a.type, a.route, a.from, a.city, a.keep && a.keep.slice().sort((x, y) => x - y), a.long]);

  // "b48/s0/neutral" -> knobs (unknown parts keep the default)
  function parseKnobs(k) {
    const o = Object.assign({}, DEFAULT, { budgetSet: false });
    // an object from parseKnobs carries budgetSet; a hand-made object names a budget only if it has one
    if (k && typeof k === 'object') return Object.assign(o, k, { budgetSet: 'budgetSet' in k ? !!k.budgetSet : k.budget != null });
    for (const part of String(k || '').split('/').filter(Boolean)) {
      if (/^b\d+$/.test(part)) { o.budget = +part.slice(1); o.budgetSet = true; }
      else if (/^s[\d.]+$/.test(part)) o.slip = +part.slice(1);
      else if (/^t\d+$/.test(part)) o.maxMs = +part.slice(1);
      else if (/^l[\d.]+$/.test(part)) o.lead = +part.slice(1);
      else if (/^k[\d.]+$/.test(part)) o.beta = +part.slice(1);
      else if (/^z[\d.]+$/.test(part)) o.z = +part.slice(1);
      else if (/^g[\d.]+$/.test(part)) o.sigma = +part.slice(1);
      else if (/^h\d+$/.test(part)) { o.base = 'hoard'; o.hoard = +part.slice(1); }
      else if (part === 'hard') o.base = 'hard';
      else if (/^m[01]$/.test(part)) o.model = +part.slice(1);
      else if (/^d\d+$/.test(part)) o.depth = +part.slice(1);
      else if (/^q[\d.]+$/.test(part)) o.temp = +part.slice(1);
      else if (/^v(hand|net|mix)$/.test(part)) o.leaf = part.slice(1);
      else if (/^c\d+$/.test(part)) o.screen = +part.slice(1);
      else if (/^f\d+$/.test(part)) o.verify = +part.slice(1);
      else if (/^e-?[\d.]+$/.test(part)) o.gap = +part.slice(1);
      else if (/^p\d+$/.test(part)) o.top = +part.slice(1);
      else if (/^w[\w-]+$/.test(part)) o.net = part.slice(1);
      else if (STYLES.includes(part)) o.style = part;
    }
    return o;
  }
  const tagOf = o => 'expert@' + VERSION + '/b' + o.budget + '/s' + o.slip + '/' + o.style + (o.lead !== DEFAULT.lead ? '/l' + o.lead : '') + (o.beta !== DEFAULT.beta ? '/k' + o.beta : '') + (o.z !== DEFAULT.z ? '/z' + o.z : '') + (o.sigma !== DEFAULT.sigma ? '/g' + o.sigma : '') + (o.base === 'hard' ? '/hard' : o.hoard !== DEFAULT.hoard ? '/h' + o.hoard : '') + (o.model !== DEFAULT.model ? '/m' + o.model : '') + (o.depth ? '/d' + o.depth : '') + (o.temp !== DEFAULT.temp ? '/q' + o.temp : '') + (o.leaf !== DEFAULT.leaf ? '/v' + o.leaf : '') + (o.net ? '/w' + o.net : '') +
    (o.screen !== DEFAULT.screen || o.verify !== DEFAULT.verify || o.gap !== DEFAULT.gap || o.top !== DEFAULT.top ? '/c' + o.screen + '/f' + o.verify + '/e' + o.gap + '/p' + o.top : '') + (o.sdepth ? '/sd' + o.sdepth : '');

  const INPLACE = Object.freeze({ inPlace: true }); // playouts change their own throwaway copy of a world
  function seatToMove(s) { return s.phase === 'setup' ? s.players.findIndex(p => p.pending) : s.turn; }
  // what Hard sees in a playout: the full world with deck sizes as numbers (Hard reads only its own seat)
  function lite(s) { return Object.assign({}, s, { trainDeck: s.trainDeck.length, ticketDeck: s.ticketDeck.length, longDeck: s.longDeck.length }); }
  function hardMove(v, seat) { return AI.choose(v, seat, 'hard', () => 0.5); }
  const HALF = () => 0.5;

  // Hard's context with its plan filled in (what Hard's choose builds before it picks a claim or a card)
  function hardCtx(v, seat) {
    const c = X.ctx(v, seat, 'hard');
    const cn = id => c.ix.cityById[id].name;
    c.tname = t => cn(c.tickets[t].a) + '–' + cn(c.tickets[t].b);
    c.rname = r => cn(c.m.map.routes[r].a) + '–' + cn(c.m.map.routes[r].b);
    c.plan = X.plan(c, c.openT); c.need = X.cardNeed(c, c.plan.routes);
    return c;
  }
  const firstAction = (v, seat) => v.phase === 'main' && v.drew === 0 && !v.pendingTunnel && !v.players[seat].pending;
  // Expert's own base policy (what its seat plays in playouts, and the move it keeps unless search finds better).
  // 'hoard': Hard, but for its first `hoard` turns it collects cards instead of claiming (unless a rival is nearly out
  // of trains), then claims the longest ready routes of its plan first. Measured 12-15 (USA 2p, 600 games, tuning
  // seed 5): 20-25 turns beat frozen Hard 62-65%; 12 turns 52%, 30 turns 44%. 'hard': plain Hard.
  // c0 (v2.3 speed): Hard's context from the AI.choose that gave h, reused unless Hard set a points target on it
  // (drawCard reads c.target; hardCtx starts without one)
  function baseMove(v, seat, o, h, c0) {
    h = h || hardMove(v, seat);
    if (o.base !== 'hoard' || !h || !firstAction(v, seat)) return h;
    const n = v.players.length, myTurns = Math.floor(Math.max(0, (v.turnNo || 1) - 1) / n);
    let minTrains = Infinity; for (const p of v.players) if (p.trains < minTrains) minTrains = p.trains;
    const me = v.players[seat];
    const hoarding = v.lastRound == null && myTurns < o.hoard && minTrains > 12 && T.handSize(me.hand) < 45 && (v.trainDeck > 0 || v.discard.length > 0 || v.faceUp.some(Boolean));
    if (hoarding && (h.type === 'draw' || h.type === 'drawTickets')) return h;
    const c = c0 && c0.target === undefined ? c0 : hardCtx(v, seat);
    if (hoarding) return X.drawCard(c, 'hard', HALF, false) || h;
    let best = -1;
    for (const r of c.plan.routes) if (X.claimable(c, r) && (best < 0 || c.m.len[r] > c.m.len[best])) best = r;
    if (best >= 0) { const pay = X.bestPay(c, best); if (pay) return { type: 'claim', seat, route: c.m.idOf[best], pay, why: 'longest route on my plan' }; }
    return h;
  }

  // ---------------------------------------------------------------- beliefs about rivals' tickets
  // weight of each unseen ticket for one rival: how much of its cheapest path the rival has already built
  // (exp(beta * share built)); beta grows with the rival's claims, so early on the guess is near uniform.
  function ticketWeights(v, rival, cand, m, dk, beta0) {
    const routes = v.players[rival].routes || [];
    const beta = (beta0 == null ? DEFAULT.beta : beta0) * Math.min(1, routes.length / 6);
    const w = new Float64Array(cand.length).fill(1);
    if (!beta) return w;
    const owner = new Int8Array(m.R).fill(-1);
    for (const id in v.owner) { const i = m.idxOf[id]; if (i != null) owner[i] = v.owner[id]; }
    const base = new Float64Array(m.R), mine = new Float64Array(m.R);
    for (let i = 0; i < m.R; i++) {
      const o = owner[i];
      base[i] = o < 0 || o === rival ? m.len[i] : Infinity;
      mine[i] = o === rival ? 0 : o < 0 ? m.len[i] : Infinity;
    }
    cand.forEach((t, k) => {
      const a = dk.ta[t], b = dk.tb[t];
      if (a == null || b == null) return;
      const d0 = X.dijkstra(m, base, a, b);
      if (d0 <= 0) return;
      const d1 = X.dijkstra(m, mine, a, b);
      if (d1 < 0) { w[k] = 0.3; return; } // can't be finished any more: rarely kept, sometimes held anyway
      w[k] = Math.exp(beta * Math.max(0, (d0 - d1) / d0));
    });
    return w;
  }

  // ---------------------------------------------------------------- one sampled world (a full state)
  // Built from the seat's view only: every card and ticket this seat can't see is dealt at random among the
  // places it could be, with the known counts (rival hand sizes, ticket counts, deck sizes) kept exactly.
  function prepare(v, seat, o) {
    const map = T.mapOf(v), m = X.compile(map), dk = X.deckData(m, v.deckId);
    const tickets = T.deckFor(map, v).tickets, R = T.rules(v);
    // train cards nobody at this seat can see: the whole deck minus my hand, the face-up row and the discards
    const unseen = {};
    for (const c of COLORS) unseen[c] = map.deck.colors[c] || 0;
    unseen[LOCO] = map.deck.loco;
    const me = v.players[seat];
    for (const c in me.hand) unseen[c] -= me.hand[c];
    for (const c of v.faceUp) if (c) unseen[c]--;
    for (const c of v.discard) unseen[c]--;
    for (const c in unseen) unseen[c] = Math.max(0, unseen[c]);
    // tickets I can't see: every ticket of the deck except mine (held or being chosen)
    const known = new Set(me.tickets.concat(me.pending ? me.pending.tickets : []));
    const unseenT = tickets.map((_, i) => i).filter(i => !known.has(i));
    const rivals = v.players.map((p, i) => i).filter(i => i !== seat);
    const weights = {};
    for (const r of rivals) weights[r] = I.ticketWeights(v, r, unseenT, m, dk, o && o.beta);
    return { map, tickets, R, unseen, unseenT, rivals, weights };
  }

  function sampleWorld(v, seat, P, rnd) {
    const s = JSON.parse(JSON.stringify(v));
    delete s.viewer; s.log = [];
    s.rng = Math.floor(rnd() * 4294967295) + 1; // fresh seed per world (the view has none)
    // rivals' hands: first the cards everyone saw them take face up and not yet spend (p.seen), then random
    const left = Object.assign({}, P.unseen), need = {};
    for (const r of P.rivals) {
      const p = s.players[r], n = p.handCount || 0;
      p.hand = T.emptyHand(); need[r] = n;
      for (const c in (p.seen || {})) { const k = Math.min(p.seen[c] || 0, left[c] || 0, need[r]); if (k > 0) { p.hand[c] += k; left[c] -= k; need[r] -= k; } }
    }
    const cards = [];
    for (const c in left) for (let k = 0; k < left[c]; k++) cards.push(c);
    shuffle(rnd, cards);
    let ci = 0;
    for (const r of P.rivals) {
      const p = s.players[r];
      for (let k = 0; k < need[r] && ci < cards.length; k++) p.hand[cards[ci++]]++;
      delete p.handCount;
    }
    s.trainDeck = cards.slice(ci, ci + v.trainDeck);
    // rivals' tickets: weighted draw without replacement; a rival holds at most as many long tickets as it was dealt
    const taken = new Uint8Array(P.tickets.length);
    const maxLong = P.R.setup.mix ? 99 : (P.R.setup.long || 0);
    for (const r of P.rivals) {
      const p = s.players[r], w = P.weights[r];
      const need = (p.ticketCount || 0), pend = p.pending ? (p.pending.count || 0) : 0;
      let long = 0;
      const pick = () => {
        let tot = 0;
        for (let k = 0; k < P.unseenT.length; k++) { const t = P.unseenT[k]; if (!taken[t] && !(P.tickets[t].long && long >= maxLong)) tot += w[k]; }
        if (tot <= 0) return -1;
        let x = rnd() * tot;
        for (let k = 0; k < P.unseenT.length; k++) {
          const t = P.unseenT[k]; if (taken[t] || (P.tickets[t].long && long >= maxLong)) continue;
          x -= w[k]; if (x <= 0) return t;
        }
        for (let k = P.unseenT.length - 1; k >= 0; k--) { const t = P.unseenT[k]; if (!taken[t] && !(P.tickets[t].long && long >= maxLong)) return t; }
        return -1;
      };
      p.tickets = [];
      for (let k = 0; k < need; k++) { const t = pick(); if (t < 0) break; taken[t] = 1; if (P.tickets[t].long) long++; p.tickets.push(t); }
      delete p.ticketCount;
      if (p.pending) {
        // a rival still choosing (start of the game): its offered tickets are unseen too, drawn uniformly
        const offer = [];
        const free = P.unseenT.filter(t => !taken[t]);
        shuffle(rnd, free);
        for (let k = 0; k < pend && k < free.length; k++) { taken[free[k]] = 1; offer.push(free[k]); }
        p.pending = { tickets: offer, min: p.pending.min, setup: p.pending.setup };
        if (v.players[r].pending.mix) p.pending.mix = true;
      }
    }
    const restShort = shuffle(rnd, P.unseenT.filter(t => !taken[t] && !P.tickets[t].long));
    const restLong = shuffle(rnd, P.unseenT.filter(t => !taken[t] && P.tickets[t].long));
    s.ticketDeck = restShort.slice(0, v.ticketDeck);
    s.longDeck = restLong.slice(0, v.longDeck);
    return s;
  }

  // ---------------------------------------------------------------- candidates
  function subsets(pend, min) {
    const out = [];
    for (let mask = 1; mask < (1 << pend.length); mask++) {
      const keep = pend.filter((_, i) => mask & (1 << i));
      if (keep.length >= min) out.push(keep);
    }
    return out;
  }

  // h = the base policy's move (always candidate 0); hard = Hard's own move (added when it differs)
  function candidates(v, seat, h, o, hard) {
    const out = [h], seen = new Set([keyOf(h)]);
    const push = a => { if (a && a.type) { const k = keyOf(a); if (!seen.has(k)) { seen.add(k); out.push(a); } } };
    if (hard) push(hard);
    const legal = X.legalIn(v, seat);
    if (legal.includes('keepTickets')) {
      const pend = v.players[seat].pending, min = Math.min(pend.min, pend.tickets.length);
      let sets = subsets(pend.tickets, min);
      if (sets.length > 12) { // many offered tickets (some setups): the 11 best by Hard's own ticket sum, plus Hard's pick
        const c = X.ctx(v, seat, 'hard');
        sets = sets.map(k => ({ k, s: X.holdScore(c, k, c.turnsLeft).score })).sort((a, b) => b.s - a.s).slice(0, 11).map(x => x.k);
      }
      for (const keep of sets) push({ type: 'keepTickets', seat, keep, why: 'kept the set that won most often in look-ahead' });
      return out;
    }
    if (!(legal.includes('claim') && v.drew === 0)) return out; // second card, tunnel pay, ticket mix: Hard's move
    const c = hardCtx(v, seat), p = c.plan;
    const onPlan = [], off = [];
    for (let r = 0; r < c.m.R; r++) {
      if (!X.claimable(c, r)) continue;
      if (p.routes.includes(r)) onPlan.push({ r, s: X.claimRank(c, r, 'hard') });
      else off.push({ r, s: X.claimValue(c, r) + (o.style === 'long' ? c.m.len[r] : 0) });
    }
    onPlan.sort((a, b) => b.s - a.s); off.sort((a, b) => b.s - a.s);
    const claim = (r, why) => { const pay = X.bestPay(c, r); if (pay) push({ type: 'claim', seat, route: c.m.idOf[r], pay, why }); };
    for (const x of onPlan.slice(0, 3)) claim(x.r, 'on the way to my tickets');
    for (const x of off.slice(0, o.style === 'long' ? 3 : 2)) claim(x.r, 'points now');
    if (o.style === 'blocker') { const b = blockClaim(v, seat, c); if (b != null) claim(b, 'blocks a rival'); }
    // Waiting instead of claiming is never searched: sampled worlds under-rate how often a rival takes the route
    // first (its real tickets and cards fit the routes it wants; sampled ones mostly don't), so "draw now, claim
    // later" always looks safe there. Measured 12-15: with draw alternatives Expert won 10-20% vs Hard.
    if (legal.includes('draw') && h.type !== 'claim') {
      push(X.drawCard(c, 'hard', () => 0.5, false));
      if (v.trainDeck > 0 || v.discard.length > 0) push({ type: 'draw', seat, from: 'deck', why: 'blind draw' });
    }
    if (legal.includes('drawTickets') && v.lastRound == null && h.type !== 'claim') push({ type: 'drawTickets', seat, long: X.mixLong(c, 'hard', () => 0.5, false), why: 'more tickets' });
    return out;
  }

  // style 'blocker': the claimable route whose loss most lengthens a rival's cheapest path between its own built cities
  function blockClaim(v, seat, c) {
    const m = c.m; let best = null, bv = 0;
    for (let r = 0; r < m.R; r++) {
      if (!X.claimable(c, r)) continue;
      for (const end of [m.ra[r], m.rb[r]]) for (const x of m.adjR[end]) {
        const o = c.owner[x]; if (o >= 0 && o !== seat && m.len[r] > bv) { bv = m.len[r]; best = r; }
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- search
  // pol[i]: knobs of the policy seat i plays in the playout (null = Hard)
  function playout(s, seat, pol, o) {
    let steps = 0;
    const depth = (o && o.depth) || 0;
    while (s.phase !== 'over') {
      // truncated playout (phase 2): after `depth` decisions, at the next turn start, the evaluator scores the world
      if (depth && steps >= depth && s.phase === 'main' && s.drew === 0 && !s.pendingTunnel && !s.players[s.turn].pending)
        return { leaf: true, value: leafValue(s, seat, o), win: 0, margin: 0, steps };
      if (++steps > 4000) break;
      const p = seatToMove(s), v = lite(s);
      const out = pol && pol[p] ? {} : null;
      let a = AI.choose(v, p, 'hard', null, out);
      if (pol && pol[p]) a = baseMove(v, p, pol[p], a, out.c);
      s = T.apply(s, a, INPLACE);
      s.log.length = 0;
    }
    if (s.phase !== 'over') return { win: 0, margin: 0, steps };
    const res = s.result, tied = res.tied || [res.winner];
    const mine = res.rows[seat].total;
    let other = -Infinity; for (const r of res.rows) if (r.seat !== seat && r.total > other) other = r.total;
    return { win: tied.includes(seat) ? 1 / tied.length : 0, margin: mine - other, steps };
  }

  // choose(view, seat, level, rand, ctx) — same call shape as TTRAI.choose; ctx.knobs (or withKnobs) sets the knobs
  function choose(v, seat, level, rand, ctx) {
    const o = budgetFor((ctx && ctx.knobs) ? parseKnobs(ctx.knobs) : this && this.knobs ? this.knobs : Object.assign({}, DEFAULT), v.mapId);
    rand = rand || Math.random;
    const t0 = now();
    lastStats = null; // stats() describes this decision only
    const hard = hardMove(v, seat);
    if (!hard || v.phase === 'over') return hard;
    const h = baseMove(v, seat, o, hard);
    const cands = candidates(v, seat, h, o, hard);
    const stats = { candidates: cands.length, playouts: 0, steps: 0, ms: 0 };
    if (cands.length < 2 || o.budget < cands.length) { stats.ms = now() - t0; lastStats = stats; return h; }
    // who plays what in the playouts: my seat its base policy; a rival that looks like a hoarder (public: big hand,
    // hardly any track after several turns) hoards, the others play Hard
    const n = v.players.length, turns = Math.floor(Math.max(0, (v.turnNo || 1) - 1) / n);
    const pol = v.players.map((p, i) => i === seat ? (o.base === 'hard' ? null : o)
      : (o.model && turns >= 5 && (p.handCount || 0) >= 10 && (p.routes || []).length <= 1 ? HOARDER : null));
    const P = I.prepare(v, seat, o);
    const rnd = mulberry(Math.floor(rand() * 4294967295) + 1);
    const worlds = [];
    const world = i => { while (worlds.length <= i) worlds.push(I.sampleWorld(v, seat, P, rnd)); return worlds[i]; };
    const C = cands.map((a, i) => ({ a, i, n: 0, win: 0, val: 0, margin: 0, res: [], dead: false }));
    // screening needs the map's net (or the hand evaluator, if asked for); without one, the plain search
    if (o.screen && (o.leaf === 'hand' || netFor(o, v))) return screenThenVerify(o, v, seat, h, C, world, pol, stats, t0, rand);
    let alive = C.slice();
    const rounds = Math.max(1, Math.ceil(Math.log2(C.length)));
    const perRound = Math.floor(o.budget / rounds);
    const deadline = o.maxMs ? t0 + o.maxMs : Infinity;
    let timeUp = false;
    for (let round = 0; round < rounds && !timeUp; round++) {
      const w = Math.max(1, Math.floor(perRound / alive.length));
      for (const x of alive) {
        for (let k = 0; k < w; k++) {
          if (now() > deadline) { timeUp = true; break; }
          let s;
          try { s = T.apply(world(x.n), x.a); } catch (e) { x.dead = true; break; } // move not possible in this world
          s.log.length = 0;
          const r = playout(s, seat, pol, o);
          const val = valueOf(r, o.sigma);
          x.n++; x.win += r.win; x.val += val; x.margin += r.margin; x.res.push(val); stats.playouts++; stats.steps += r.steps;
        }
        if (timeUp) break;
      }
      alive = alive.filter(x => !x.dead && x.n > 0);
      if (!alive.length) break;
      alive.sort(cmp);
      if (round < rounds - 1) {
        // halve, but Hard's move always stays in (every deviation is judged against it on the same worlds)
        const keep = alive.slice(0, Math.max(2, Math.ceil(alive.length / 2)));
        if (!keep.some(x => x.i === 0)) { const hx = alive.find(x => x.i === 0); if (hx) keep.push(hx); }
        alive = keep;
      }
    }
    stats.ms = now() - t0; lastStats = stats;
    const hx = C[0];
    if (!alive.length || hx.dead || !hx.n) return h;
    // deviate from Hard only on a clear paired lead in win chance on the same worlds: mean lead >= `lead` and
    // >= `z` standard errors (picking the best of several noisy candidates otherwise drifts away from Hard on noise)
    let pick = hx, best = 0;
    for (const x of alive) {
      if (x === hx || x.n < hx.n || x.n < 4) continue;
      let d = 0, d2 = 0;
      for (let k = 0; k < x.n; k++) { const e = x.res[k] - hx.res[k]; d += e; d2 += e * e; }
      const mean = d / x.n, sd = Math.sqrt(Math.max(0, d2 / x.n - mean * mean) * x.n / (x.n - 1));
      const zs = sd > 0 ? mean / (sd / Math.sqrt(x.n)) : (mean > 0 ? Infinity : 0);
      if (mean >= o.lead && zs >= o.z && mean > best) { best = mean; pick = x; }
    }
    if (o.slip > 0 && rand() < o.slip) { const alt = alive.filter(x => x !== pick).sort(cmp)[0]; if (alt && alt.val / alt.n >= pick.val / pick.n - 0.15) pick = alt; }
    const a = Object.assign({}, pick.a);
    stats.pick = pick.i; stats.value = +(pick.val / pick.n).toFixed(3); stats.hardValue = +(hx.val / hx.n).toFixed(3); stats.winRate = +(pick.win / pick.n).toFixed(3);
    return a;
  }
  // Screen, then verify (phase 2, knobs c<k>/f<F>/e<gap>/t<top>): every candidate gets k cheap playouts cut short
  // after `depth` decisions and scored by the evaluator; the best `top` challengers whose screened value is within
  // `gap` of the base move (or above it) then meet the base move in F full playouts each on fresh worlds (no
  // selection bias), and the usual paired-lead rule decides. Nothing close after screening: the base move, at once.
  // The evaluator only chooses what to verify; every deviation is still decided by full games.
  function screenThenVerify(o, v, seat, h, C, world, pol, stats, t0, rand) {
    const deadline = o.maxMs ? t0 + o.maxMs : Infinity;
    const so = Object.assign({}, o, { depth: o.sdepth || o.depth || 20 }), fo = Object.assign({}, o, { depth: 0 });
    const one = (x, wi, opts, into) => {
      let s;
      try { s = T.apply(world(wi), x.a); } catch (e) { x.dead = true; return false; }
      s.log.length = 0;
      const r = playout(s, seat, pol, opts);
      into.push(valueOf(r, o.sigma)); stats.playouts++; stats.steps += r.steps;
      if (!r.leaf) { x.n++; x.win += r.win; x.margin += r.margin; }
      return true;
    };
    const k = o.screen;
    for (const x of C) { x.scr = []; for (let i = 0; i < k && !x.dead; i++) { if (now() > deadline) break; one(x, i, so, x.scr); } }
    const mean = a => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : -1);
    const hx = C[0];
    stats.screen = C.map(x => +mean(x.scr).toFixed(3));
    const base = mean(hx.scr);
    const ch = C.slice(1).filter(x => !x.dead && x.scr.length === hx.scr.length && mean(x.scr) >= base - o.gap)
      .sort((x, y) => mean(y.scr) - mean(x.scr)).slice(0, o.top);
    if (!ch.length || hx.dead) { stats.ms = now() - t0; lastStats = stats; return h; }
    // verify on worlds k .. k + F - 1
    const F = o.verify;
    hx.res = []; for (const x of ch) x.res = [];
    for (let i = 0; i < F; i++) {
      if (now() > deadline) break;
      if (!one(hx, k + i, fo, hx.res)) break;
      for (const x of ch) if (!x.dead && x.res.length === i) one(x, k + i, fo, x.res);
    }
    let pick = hx, best = 0;
    for (const x of ch) {
      const m = Math.min(x.res.length, hx.res.length);
      if (x.dead || m < 4) continue;
      let d = 0, d2 = 0;
      for (let i = 0; i < m; i++) { const e = x.res[i] - hx.res[i]; d += e; d2 += e * e; }
      const mu = d / m, sd = Math.sqrt(Math.max(0, d2 / m - mu * mu) * m / (m - 1));
      const zs = sd > 0 ? mu / (sd / Math.sqrt(m)) : (mu > 0 ? Infinity : 0);
      if (mu >= o.lead && zs >= o.z && mu > best) { best = mu; pick = x; }
    }
    stats.ms = now() - t0; lastStats = stats;
    stats.pick = pick.i; stats.value = +mean(pick.res).toFixed(3); stats.hardValue = +mean(hx.res).toFixed(3); stats.winRate = pick.n ? +(pick.win / pick.n).toFixed(3) : 0;
    return Object.assign({}, pick.a);
  }
  // a playout's worth: the win chance its final margin implies, 1 / (1 + e^(-margin / sigma)) (sigma 0 = win/tie/loss
  // only). A shared win (equal after every tie-break) is worth the share. Margin = my total - best rival's total.
  function valueOf(r, sigma) {
    if (r.leaf) return r.value;
    if (!sigma) return r.win;
    if (r.margin === 0) return r.win;
    return 1 / (1 + Math.exp(-r.margin / sigma));
  }
  // the evaluator's win chance for `seat` in a (full, sampled) world cut short: 'hand' = expected final points
  // per seat (js/expert-eval.js), softmax with temperature o.temp
  const EVAL = () => (isNode ? require('./expert-eval.js') : root.TTRExpertEval);
  // 'net' = the map's value net from this seat's side (js/expert-net-<map>.js; o.net names another weights file in
  // data/nets/, Node only, for experiments); 'mix' = the mean of the two. null = no net for this map.
  const netW = {};
  // a net is trained for one map and one player count: js/expert-net-<map>.js (2 players) or -<map>-<n>p.js
  // (page: TTRExpertNets[<map>] or [<map>-<n>p])
  function weights(name, mapId, players) {
    const key = mapId + (players === 2 ? '' : '-' + players + 'p'), k = (name || '') + '@' + key;
    if (k in netW) return netW[k];
    let W = null;
    if (isNode) { try { W = require(name ? '../data/nets/' + name + '-w.js' : './expert-net-' + key + '.js'); } catch (e) { W = null; } }
    else W = (root.TTRExpertNets || {})[key] || null;
    if (W && (W.meta.map !== mapId || W.meta.players !== players)) W = null;
    return (netW[k] = W);
  }
  const netFor = (o, v) => weights(o.net, v.mapId, v.players.length);
  function leafValue(s, seat, o) {
    const E = EVAL();
    if (o.leaf === 'hand') return E.handValue(s, seat, o.temp);
    const v = E.netValue(weights(o.net, s.mapId, s.players.length), s, seat);
    return o.leaf === 'mix' ? 0.5 * (v + E.handValue(s, seat, o.temp)) : v;
  }
  // higher value first, then Hard's move (index 0), then list order
  function cmp(x, y) { return (y.val / y.n - x.val / x.n) || (x.i - y.i); }

  let lastStats = null;
  // the parts, reached through one object so tests can watch or replace them
  const I = { prepare, sampleWorld, candidates, playout, ticketWeights };
  function withKnobs(k) {
    const knobs = parseKnobs(k);
    return { choose: (v, seat, level, rand, ctx) => choose.call({ knobs }, v, seat, level, rand, ctx), tag: mapId => tagOf(budgetFor(knobs, mapId)), knobs, version: VERSION, stats: () => lastStats };
  }
  const api = { VERSION, DEFAULT, STYLES, choose: (v, seat, level, rand, ctx) => choose.call(null, v, seat, level, rand, ctx), withKnobs, parseKnobs, tag: mapId => tagOf(budgetFor(DEFAULT, mapId)), MAP_BUDGET, stats: () => lastStats, _x: I };
  if (isNode) module.exports = api; else root.TTRExpert = api;
})(typeof window !== 'undefined' ? window : globalThis);
