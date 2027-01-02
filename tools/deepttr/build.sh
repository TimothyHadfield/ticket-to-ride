#!/usr/bin/env bash
# tools/deepttr/net.c -> net.wasm (docs/deepttr-plan.md).   bash tools/deepttr/build.sh <out folder>
set -euo pipefail
clang-18 --version | head -1
clang-18 --target=wasm32 -O3 -msimd128 -mbulk-memory -ffreestanding -nostdlib -Wall -Werror -Wl,--no-entry -Wl,--strip-all \
  -Wl,-z,stack-size=65536 -o "$1/net.wasm" tools/deepttr/net.c
