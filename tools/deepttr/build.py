# Writes js/deepttr/net.bin from DeepTTR's small network (docs/deepttr-plan.md). GitHub runners only.
#   python tools/deepttr/build.py <out file>
# Only the parts a move needs, in the order tools/deepttr/net.c reads them. Big tables become 8-bit numbers with one
# scale per row; the scale is the one of 60 tried that changes the row least.
import sys

import numpy as np
from deepttr.net import SMALL, load


def squeeze(a):
    top = np.maximum(np.abs(a).max(1), 1e-12)
    best, scale = np.full(len(a), np.inf), top / 127
    for k in np.linspace(0.7, 1.0, 60):
        s = top * k / 127
        err = ((np.clip(np.rint(a / s[:, None]), -127, 127) * s[:, None] - a) ** 2).sum(1)
        better = err < best
        best[better], scale[better] = err[better], s[better]
    scale = scale.astype("<f4")
    return scale.tobytes() + np.clip(np.rint(a / scale[:, None].astype("f8")), -127, 127).astype("i1").tobytes()


def main():
    net, _ = load(SMALL)
    w = {k: v.numpy().astype("f8") for k, v in net.state_dict().items()}
    used, out = set(), [b"TTR1"]

    def take(name, *shape):
        used.add(name)
        assert w[name].shape == shape, (name, w[name].shape, shape)
        return w[name]

    def vec(name, *shape):
        out.append(take(name, *shape).astype("<f4").tobytes())

    def table(name, *shape):
        out.append(squeeze(take(name, *shape)))

    def mat(name, outs, ins):
        table(name + ".weight", outs, ins)
        vec(name + ".bias", outs)

    d = 256
    mat("route_in", d, 36), table("route_id.weight", 100, d)
    mat("city_in", d, 8), table("city_id.weight", 36, d)
    mat("ticket_in", d, 5), table("ticket_id.weight", 30, d)
    mat("player_in", d, 40), table("seat_id.weight", 5, d)
    mat("global_in", d, 58)
    table("slot_card.weight", 10, d), table("slot_pos.weight", 5, d)
    for name, rows in (("kind", 10), ("seat", 6), ("card", 10), ("route", 101), ("count", 8), ("pos", 32)):
        table(f"ev_{name}.weight", rows, d)
    vec("rel_bias.weight", 17, 4)
    for i in range(6):
        b = f"blocks.{i}."
        vec(b + "ln1.weight", d), vec(b + "ln1.bias", d), mat(b + "qkv", 3 * d, d), mat(b + "proj", d, d)
        vec(b + "ln2.weight", d), vec(b + "ln2.bias", d), mat(b + "fc1", 4 * d, d), mat(b + "fc2", d, 4 * d)
    vec("ln_f.weight", d), vec("ln_f.bias", d)
    table("claim_color_emb.weight", 8, d), mat("claim_ctx", d, d), mat("claim_out.1", 1, d)
    mat("slot_head", 1, d), mat("global_head", 2, d), mat("keep_ticket.0", d, 2 * d), mat("keep_ticket.2", 1, d)
    vec("keep_size.weight", 4, 1)
    for a, n in ((net.relmat, 209 * 209), (net.claim_route, 408), (net.claim_color, 408)):
        a = a.numpy().reshape(-1)
        assert len(a) == n and a.min() >= 0 and a.max() < 256
        out.append(a.astype("u1").tobytes())
    left = sorted(k.split(".")[0] for k in set(w) - used)
    data = b"".join(out)
    open(sys.argv[1], "wb").write(data)
    print(f"BUILD net.bin {len(data)} bytes; parts a move does not need: {', '.join(dict.fromkeys(left))}")
    assert set(left) <= {"value_head", "score_head", "belief_p", "belief_t", "owner_head", "ticket_head", "hand_head", "path_head", "trail_head", "adv_head"}


main()
