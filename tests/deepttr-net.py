# DeepTTR's small network as a helper process for tests/deepttr-arena.js (docs/deepttr-plan.md). GitHub runners only.
# Reads packed inputs from stdin (tests/deepttr-bridge.js `pack`), writes 422 float32 logits for each.
import sys

import numpy as np
import torch
from deepttr.net import SMALL, load

PARTS = [("routes", (100, 36), "<f4"), ("cities", (36, 8), "<f4"), ("tickets", (30, 5), "<f4"), ("players", (5, 40), "<f4"),
         ("global", (58,), "<f4"), ("slots", (5,), "<i4"), ("offer", (3,), "<i4"), ("events", (32, 5), "<i4"), ("legal", (422,), "u1")]


def read(stream, size):
    out = b""
    while len(out) < size:
        part = stream.read(size - len(out))
        if not part:
            return None
        out += part
    return out


def unpack(frame):
    obs, at = {}, 0
    for name, shape, kind in PARTS:
        count = int(np.prod(shape))
        a = np.frombuffer(frame, kind, count, at).reshape(1, *shape)
        at += a.nbytes
        obs[name] = torch.from_numpy(a.copy())
    return obs


def main():
    torch.set_num_threads(1)
    net, _ = load(SMALL)
    size = sum(int(np.prod(s)) * (1 if k == "u1" else 4) for _, s, k in PARTS) + 2
    sys.stdout.buffer.write(b"OK\n")
    sys.stdout.buffer.flush()
    with torch.inference_mode():
        while (frame := read(sys.stdin.buffer, size)) is not None:
            logits = net(unpack(frame))["logits"][0].numpy().astype("<f4")
            sys.stdout.buffer.write(logits.tobytes())
            sys.stdout.buffer.flush()


main()
