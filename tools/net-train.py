# Train Expert's value net (docs/expert-computer-plan.md, phase 2) on tools/net-data.js records.
#   python tools/net-train.py DATA_DIR_OR_FILES... [--derived 1|0] [--epochs 10] [--out out/net-d1] [--threads 4]
# Same maths as js/expert-eval.js netForward(): per player (viewer first, then the seats after it)
#   a = relu(g @ Wg + f @ Wf + mine @ Wm + theirs @ Wo + [viewer only] tickets @ Wt + b1)       (h1)
#   h = relu(W2 a + b2)                                                                          (h2)
#   s = w4 . relu(W3 [h, mean of the other players' h] + b3) + b4
# softmax over the players = each seat's chance to win; loss = log-loss against the final win shares.
# f = the seat's raw numbers (and with --derived 1 the derived ones); mine / theirs = route owned by this player /
# by another; tickets = the viewer's held tickets (the only private thing in the input).
# Held out: every game whose id % 10 == 0 (whole games). Writes:
#   <out>.json        metrics (held-out log-loss: net, hand evaluator, even guess; by game stage), sizes, time
#   <out>-w.js        weights for the page (float16, base64; TTRExpertNets[map]) -> js/expert-net-<map>.js
#   <out>-check.json  20 held-out records (base64) + this net's chances, for tests/expert-net.test.js
import argparse, base64, glob, json, math, os, time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as Fn


def load(paths):
    files = []
    for p in paths:
        files += sorted(glob.glob(os.path.join(p, '**', '*.bin'), recursive=True)) if os.path.isdir(p) else [p]
    metas, arrs = [], []
    for f in files:
        m = json.load(open(f[:-4] + '.json'))
        a = np.fromfile(f, dtype=np.uint8)
        if a.size == 0:
            continue
        a = a.reshape(-1, m['recBytes'])
        if 'q' not in m:  # version 1 records (no search value): append q = NaN per seat, same offsets otherwise
            pad = np.tile(np.full(m['P'], np.nan, dtype='<f2').view(np.uint8), (a.shape[0], 1))
            a = np.concatenate([a, pad], 1)
            m = dict(m, q=m['nf16'], nf16=m['nf16'] + m['P'], recBytes=m['recBytes'] + 2 * m['P'])
        arrs.append(a); metas.append(m)
    m0 = max(metas, key=lambda m: m.get('version', 1))
    for m in metas:
        assert m['recBytes'] == m0['recBytes'] and m['map'] == m0['map'] and m['P'] == m0['P'] and m['q'] == m0['q'], 'mixed data layouts'
    return np.concatenate(arrs), m0, metas


class Data:
    def __init__(self, R, L):
        H = R[:, :16].copy().view('<u4')
        B = R[:, 16:].copy().view('<f2')
        self.gid = H[:, 0].astype(np.int64)
        self.n = (H[:, 1] & 15).astype(np.int64)
        self.kind = ((H[:, 1] >> 8) & 15).astype(np.int64)
        self.turn = H[:, 2].astype(np.int64)
        P, NR, ND = L['P'], L['NR'], L['ND']
        self.P = P
        self.win = B[:, L['win']:L['win'] + P].astype(np.float32)
        self.g = B[:, L['g']:L['g'] + L['NG']]
        self.f = B[:, L['f']:L['f'] + P * (NR + ND)].reshape(-1, P, NR + ND)
        self.est = B[:, L['est']:L['est'] + P].astype(np.float32) * 100
        self.own = B[:, L['own']:L['own'] + L['routes']].astype(np.int64)
        self.tix = B[:, L['tix']:L['tix'] + L['ntix']].astype(np.int64)
        self.q = B[:, L['q']:L['q'] + P].astype(np.float32)          # search value per relative seat (NaN = none)
        self.hasq = np.isfinite(self.q).all(1)
        self.N = R.shape[0]

    def target(self, qmix):
        # training target: the winner, mixed with the search's own value where every seat has one (Catan phase 3)
        y = self.win.copy()
        if qmix > 0:
            s = self.hasq
            y[s] = (1 - qmix) * y[s] + qmix * self.q[s]
        return y


def batch(D, idx, L, derived, Y=None):
    P, NR, ND, Rn, Tn = D.P, L['NR'], L['ND'], L['routes'], L['tickets']
    g = torch.from_numpy(D.g[idx].astype(np.float32))
    f = torch.from_numpy(D.f[idx].astype(np.float32))
    if not derived:
        f = f[:, :, :NR]
    own = torch.from_numpy(D.own[idx])                       # (B, R): 0 free, 1 + relative seat
    j = torch.arange(P).view(1, P, 1)
    o = own.unsqueeze(1)
    mine = (o == 1 + j).float()                               # (B, P, R)
    theirs = ((o > 0) & (o != 1 + j)).float()
    tix = torch.from_numpy(D.tix[idx])
    t1 = torch.zeros(len(idx), Tn + 1)
    t1.scatter_(1, torch.where(tix < 0, torch.full_like(tix, Tn), tix), 1.0)
    t1 = t1[:, :Tn]
    y = torch.from_numpy((D.win if Y is None else Y)[idx])
    return g, f, mine, theirs, t1, y


class Net(nn.Module):
    def __init__(self, ng, nf, R, Tn, h1=64, h2=32, h3=32, drop=0.0):
        super().__init__()
        self.drop = nn.Dropout(drop)
        s = 0.05
        self.h1, self.h2, self.h3 = h1, h2, h3
        self.wg = nn.Parameter(torch.randn(ng, h1) * s)
        self.wf = nn.Parameter(torch.randn(nf, h1) * s)
        self.wm = nn.Parameter(torch.randn(R, h1) * s)
        self.wo = nn.Parameter(torch.randn(R, h1) * s)
        self.wt = nn.Parameter(torch.randn(Tn, h1) * s)
        self.b1 = nn.Parameter(torch.zeros(h1))
        self.l2 = nn.Linear(h1, h2)
        self.l3 = nn.Linear(2 * h2, h3)
        self.l4 = nn.Linear(h3, 1)

    def forward(self, g, f, mine, theirs, t1):
        P = f.shape[1]
        a = (g @ self.wg).unsqueeze(1) + f @ self.wf + mine @ self.wm + theirs @ self.wo + self.b1
        a[:, 0] = a[:, 0] + t1 @ self.wt
        h = torch.relu(self.l2(self.drop(torch.relu(a))))  # dropout only while training
        c = (h.sum(1, keepdim=True) - h) / (P - 1)
        z = torch.relu(self.l3(torch.cat([h, c], 2)))
        return self.l4(z).squeeze(2)                         # (B, P) logits


def evaluate(net, D, idx, L, derived, bs=8192):
    net.eval(); out = []
    with torch.no_grad():
        for i in range(0, len(idx), bs):
            g, f, mi, th, t1, y = batch(D, idx[i:i + bs], L, derived)
            out.append(torch.log_softmax(net(g, f, mi, th, t1), 1).numpy())
    return np.concatenate(out) if out else np.zeros((0, D.P))


def ll(logp, y):  # log-loss against win shares
    return float(-(y * logp).sum(1).mean()) if len(y) else float('nan')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('data', nargs='+')
    ap.add_argument('--derived', type=int, default=1)
    ap.add_argument('--epochs', type=int, default=10)
    ap.add_argument('--bs', type=int, default=512)
    ap.add_argument('--lr', type=float, default=2e-3)
    ap.add_argument('--wd', type=float, default=1e-4)
    ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--h1', type=int, default=64)
    ap.add_argument('--drop', type=float, default=0.1)
    ap.add_argument('--out', default='out/net')
    ap.add_argument('--qmix', type=float, default=0.0)   # target = (1 - qmix) x winner + qmix x search value (where known)
    ap.add_argument('--lw', type=int, default=1)         # league records (kind 3) seen this many times an epoch
    ap.add_argument('--init', default='')                # start from these weights (an earlier <out>-w.js)
    a = ap.parse_args()
    torch.set_num_threads(a.threads); torch.manual_seed(a.seed); np.random.seed(a.seed)
    t0 = time.time()
    R, L, metas = load(a.data)
    D = Data(R, L)
    nf = L['NR'] + (L['ND'] if a.derived else 0)
    hold = (D.gid % 10) == 0
    tr, te = np.where(~hold)[0], np.where(hold)[0]
    va = tr[(D.gid[tr] % 10) == 5]; tr = tr[(D.gid[tr] % 10) != 5]
    print(f'records {D.N} train {len(tr)} val {len(va)} test {len(te)} nf {nf} load {time.time() - t0:.1f}s', flush=True)
    net = Net(L['NG'], nf, L['routes'], L['tickets'], h1=a.h1, drop=a.drop)
    if a.init:
        txt = open(a.init).read(); W0 = json.loads(txt[txt.index('const W = ') + 10:txt.index(';\n')])
        def tw(k):
            shp, b = W0['t'][k]; return torch.from_numpy(np.frombuffer(base64.b64decode(b), dtype='<f2').astype(np.float32).reshape(shp))
        with torch.no_grad():
            for k, p in [('wg', net.wg), ('wf', net.wf), ('wm', net.wm), ('wo', net.wo), ('wt', net.wt), ('b1', net.b1), ('w2', net.l2.weight), ('b2', net.l2.bias),
                         ('w3', net.l3.weight), ('b3', net.l3.bias), ('b4', net.l4.bias)]:
                p.copy_(tw(k))
            net.l4.weight.copy_(tw('w4').view(1, -1))
        print('init from', a.init, flush=True)
    nparams = sum(p.numel() for p in net.parameters())
    Y = D.target(a.qmix)
    lg = tr[D.kind[tr] == 3]
    print(f'league train records {len(lg)} with q {int(D.hasq[tr].sum())} qmix {a.qmix} lw {a.lw}', flush=True)
    ntr = len(tr) + (a.lw - 1) * len(lg)
    opt = torch.optim.AdamW(net.parameters(), lr=a.lr, weight_decay=a.wd)
    steps = a.epochs * math.ceil(ntr / a.bs)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps, pct_start=0.1)
    best, best_state, hist = 1e9, None, []
    t1 = time.time()
    for ep in range(a.epochs):
        net.train(); perm = np.random.permutation(np.concatenate([tr] + [lg] * (a.lw - 1))); tot = 0.0; k = 0
        for i in range(0, len(perm), a.bs):
            g, f, mi, th, tt, y = batch(D, perm[i:i + a.bs], L, a.derived, Y)
            loss = -(y * torch.log_softmax(net(g, f, mi, th, tt), 1)).sum(1).mean()
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
            tot += loss.item() * len(y); k += len(y)
        vl = ll(evaluate(net, D, va, L, a.derived), D.win[va])
        hist.append({'epoch': ep + 1, 'train': round(tot / k, 4), 'val': round(vl, 4), 'sec': round(time.time() - t1, 1)})
        print(json.dumps(hist[-1]), flush=True)
        if vl < best:
            best = vl; best_state = {kk: vv.clone() for kk, vv in net.state_dict().items()}
    net.load_state_dict(best_state)
    with torch.no_grad():  # the page gets float16 weights: measure THAT net
        for p in net.parameters(): p.copy_(p.half().float())
    train_sec = time.time() - t1
    lp = evaluate(net, D, te, L, a.derived)
    y = D.win[te]
    # baselines: the hand evaluator (full information, softmax of expected points / temp fitted on training games)
    def hand(T, idx):
        s = D.est[idx] / T; s = s - s.max(1, keepdims=True); return s - np.log(np.exp(s).sum(1, keepdims=True))
    Ts = [8, 10, 12, 15, 20, 25, 30, 40, 50]
    sub = tr[:200000]
    Tb = min(Ts, key=lambda T: ll(hand(T, sub), D.win[sub]))
    hl = hand(Tb, te)
    uni = np.full_like(lp, -np.log(D.P))
    def split(sel):
        return {'positions': int(sel.sum()), 'net': round(ll(lp[sel], y[sel]), 4), 'hand': round(ll(hl[sel], y[sel]), 4), 'uniform': round(ll(uni[sel], y[sel]), 4)}
    tn = D.turn[te]
    res = {
        'derived': bool(a.derived), 'nf': nf, 'params': nparams, 'records': int(D.N), 'train': int(len(tr)), 'val': int(len(va)), 'test': int(len(te)),
        'games': int(len(np.unique(D.gid))), 'epochs': a.epochs, 'trainSeconds': round(train_sec, 1), 'threads': a.threads, 'handTemp': Tb,
        'history': hist, 'h1': a.h1, 'drop': a.drop, 'lr': a.lr, 'wd': a.wd, 'map': L['map'], 'players': L['P'], 'seeds': sorted(set(m['seed'] for m in metas)),
        'all': split(np.ones(len(te), bool)), 'early': split(tn < 30), 'mid': split((tn >= 30) & (tn < 60)), 'late': split(tn >= 60),
        'expertGames': split(D.kind[te] == 2), 'baseGames': split(D.kind[te] == 1), 'hardGames': split(D.kind[te] == 0),
        'leagueGames': split(D.kind[te] == 3), 'qmix': a.qmix, 'lw': a.lw, 'init': a.init,
    }
    sq = D.hasq[te]
    if sq.any():  # how well the search value alone predicts the winner, on the same positions
        qv = np.clip(D.q[te][sq], 1e-4, 1); qv = qv / qv.sum(1, keepdims=True)
        res['searchValueOnly'] = {'positions': int(sq.sum()), 'q': round(ll(np.log(qv), y[sq]), 4), 'net': round(ll(lp[sq], y[sq]), 4)}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(res, open(a.out + '.json', 'w'), indent=1)
    print(json.dumps({k: res[k] for k in ['all', 'early', 'mid', 'late', 'trainSeconds', 'params']}, indent=1))
    W = {'wg': net.wg, 'wf': net.wf, 'wm': net.wm, 'wo': net.wo, 'wt': net.wt, 'b1': net.b1, 'w2': net.l2.weight, 'b2': net.l2.bias,
         'w3': net.l3.weight, 'b3': net.l3.bias, 'w4': net.l4.weight.view(-1), 'b4': net.l4.bias}
    t = {k: [list(v.shape), base64.b64encode(v.detach().half().numpy().astype('<f2').tobytes()).decode()] for k, v in W.items()}
    out = {'meta': {'map': L['map'], 'players': L['P'], 'NG': L['NG'], 'NR': L['NR'], 'ND': L['ND'], 'nf': nf, 'derived': bool(a.derived),
                    'routes': L['routes'], 'tickets': L['tickets'], 'h1': net.h1, 'h2': net.h2, 'h3': net.h3, 'dtype': 'f16',
                    'heldOutLogLoss': res['all']['net'], 'records': int(D.N), 'dataSeeds': res['seeds']}, 't': t}
    with open(a.out + '-w.js', 'w') as fo:
        fo.write('// GENERATED by tools/net-train.py: Expert value net weights (float16, base64). Never hand-edit.\n')
        fo.write('(function (root) { const W = ' + json.dumps(out) + ';\n')
        # page key: the map id (2 players), else <map>-<n>p
        fo.write("  if (typeof module !== 'undefined' && module.exports) module.exports = W; else (root.TTRExpertNets = root.TTRExpertNets || {})[W.meta.map + (W.meta.players === 2 ? '' : '-' + W.meta.players + 'p')] = W;\n")
        fo.write("})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);\n")
    pick = te[:20]
    lp20 = evaluate(net, D, pick, L, a.derived)
    chk = {'layout': {k: L[k] for k in ['P', 'NG', 'NR', 'ND', 'ntix', 'headBytes', 'recBytes', 'win', 'g', 'f', 'est', 'own', 'tix', 'routes', 'tickets']},
           'records': [base64.b64encode(R[i].tobytes()).decode() for i in pick], 'chances': np.exp(lp20).tolist()}
    json.dump(chk, open(a.out + '-check.json', 'w'))
    print('done', round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
