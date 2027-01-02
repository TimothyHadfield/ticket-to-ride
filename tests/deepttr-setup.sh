#!/usr/bin/env bash
# GitHub runners only (docs/deepttr-plan.md): fetch DeepTTR at one commit, build its engine and install it with PyTorch.
#   bash tests/deepttr-setup.sh <folder> [mirror]     mirror = also build our comparison program against its engine
set -euo pipefail
DIR="$1"; COMMIT=ab7ef0e79acdd714862ad9e6ee23dea77ba215a6
git init -q "$DIR"
git -C "$DIR" fetch -q --depth 1 https://github.com/ivan-gorbadei/DeepTTR "$COMMIT"
git -C "$DIR" checkout -q FETCH_HEAD
test "$(git -C "$DIR" rev-parse HEAD)" = "$COMMIT"
python -m pip install -q torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -q "$DIR"
if [ "${2:-}" = mirror ]; then
  mkdir -p "$DIR/engine/core/examples"
  cp tests/deepttr-mirror.rs "$DIR/engine/core/examples/mirror.rs"
  (cd "$DIR/engine" && cargo build -q --release --locked -p deepttr-core --example mirror)
fi
