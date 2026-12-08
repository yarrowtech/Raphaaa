#!/usr/bin/env bash
# One-time environment setup for the CatVTON service, using the .venv
# already created at the project root (see README.md if it's missing:
# `uv venv .venv --python 3.11` or `python3 -m venv .venv`).
#
# detectron2 (needed for DensePose human-part segmentation) has no PyPI
# wheel and must be built from source against the torch version already
# installed in the venv — it cannot be listed as a normal dependency in
# requirements.txt, so it's installed here as a second step, matching what
# the official CatVTON demo does at import time.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Activating .venv"
# shellcheck disable=SC1091
source .venv/bin/activate

echo "==> Installing CUDA torch/torchvision first (cu128 — edit this if your"
echo "    GPU/driver needs a different CUDA version, see README.md)"
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128

echo "==> Installing the rest of requirements.txt"
pip install -r requirements.txt

echo "==> Installing detectron2 from source (requires torch already installed above)"
# The CUDA toolkit's nvcc enforces a maximum supported host-compiler
# version (e.g. CUDA 12.4 caps at gcc/g++ <14). Distros often default to a
# much newer gcc, which fails the build with an opaque version-mismatch
# error — pin an older one here if one is available, instead of relying on
# whatever `g++` resolves to system-wide.
CC_OVERRIDE=""
CXX_OVERRIDE=""
for ver in 13 12 11; do
  if command -v "gcc-$ver" >/dev/null && command -v "g++-$ver" >/dev/null; then
    CC_OVERRIDE="$(command -v "gcc-$ver")"
    CXX_OVERRIDE="$(command -v "g++-$ver")"
    echo "    using $CXX_OVERRIDE as host compiler"
    break
  fi
done


# The system's nvcc may also predate your GPU's own architecture (e.g. CUDA
# 12.4 has no idea "compute_120"/Blackwell exists, even if torch itself was
# built against CUDA 12.8 which does). Rather than require a matching
# system CUDA toolkit, build PTX for an older, compatible architecture —
# the driver JIT-compiles PTX up to whatever GPU is actually present, so it
# still runs correctly (first load does a one-time JIT compile).
export TORCH_CUDA_ARCH_LIST="${TORCH_CUDA_ARCH_LIST:-8.0+PTX}"

CC="${CC_OVERRIDE:-$(command -v gcc)}" CXX="${CXX_OVERRIDE:-$(command -v g++)}" \
  pip install --no-build-isolation --no-deps \
  "git+https://github.com/facebookresearch/detectron2.git"

echo "==> Done. Start the service with:"
echo "    source .venv/bin/activate && uvicorn app.main:app --reload"
echo "    (first request downloads several GB of model weights, cached after that)"
