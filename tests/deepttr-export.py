# What a web page would load (docs/deepttr-plan.md, "What the site would need"). GitHub runners only.
#   python tests/deepttr-export.py <positions.bin> <out folder>
# Writes full.onnx and int8.onnx (moves only, one position at a time) and expect.json with the original's first choices.
import gzip
import json
import sys
from pathlib import Path

import numpy as np
import torch
from deepttr.net import SMALL, load
from onnxruntime.quantization import QuantType, quantize_dynamic

NAMES = ["routes", "cities", "tickets", "players", "global", "slots", "offer", "events"]
SHAPES = [(100, 36), (36, 8), (30, 5), (5, 40), (58,), (5,), (3,), (32, 5)]
FRAME = 4 * (4296 + 168) + 424


class Moves(torch.nn.Module):
    def __init__(self, net):
        super().__init__()
        self.net = net
        self.register_buffer("legal", torch.ones(1, 422, dtype=torch.uint8), persistent=False)

    def forward(self, *parts):
        return self.net({**dict(zip(NAMES, parts)), "legal": self.legal})["logits"]


def main():
    data, out = Path(sys.argv[1]).read_bytes(), Path(sys.argv[2])
    out.mkdir(exist_ok=True)
    net, _ = load(SMALL)
    model = Moves(net).eval()
    picks, first = [], None
    model.requires_grad_(False)
    with torch.no_grad():
        for at in range(0, len(data), FRAME):
            parts, k = [], at
            for i, shape in enumerate(SHAPES):
                a = np.frombuffer(data, "<f4" if i < 5 else "<i4", int(np.prod(shape)), k)
                k += a.nbytes
                parts.append(torch.from_numpy(a.reshape(1, *shape).copy()))
            legal = np.frombuffer(data, "u1", 422, k)
            logits = np.where(legal == 1, model(*parts)[0].numpy(), -np.inf)
            picks.append(int(421 - np.argmax(logits[::-1])))
            first = first or tuple(parts)
    torch.onnx.export(model, first, str(out / "full.onnx"), input_names=NAMES, output_names=["logits"], opset_version=17, dynamo=False)
    quantize_dynamic(str(out / "full.onnx"), str(out / "int8.onnx"), weight_type=QuantType.QInt8, per_channel=True)
    (out / "expect.json").write_text(json.dumps(picks))
    for name in ("full", "int8"):
        raw = (out / f"{name}.onnx").read_bytes()
        print(f"SITE {name}: {len(raw)} bytes, gzip {len(gzip.compress(raw, 9))}")


main()
