# CatVTON Service

A standalone virtual try-on inference service built on
[CatVTON](https://huggingface.co/zhengchong/CatVTON) (mask-based variant,
not the Flux one) — bf16 weights, CUDA-only. Sourced from the official
[zhengchong/CatVTON Space](https://huggingface.co/spaces/zhengchong/CatVTON);
`app/main.py` is our own FastAPI wrapper replacing its Gradio UI.

This is an internal service, not a public-facing API — the Raphaaa backend
(`backend/`) calls it over HTTP rather than embedding it directly, since
it needs its own GPU-equipped Python environment, totally separate from the
Node.js stack.

## Layout

```
catvton/
  app/
    main.py        <- FastAPI app (uvicorn app.main:app)
  model/            <- vendored CatVTON pipeline + AutoMasker (DensePose/SCHP)
  densepose/        <- vendored detectron2 DensePose project (not a PyPI package)
  utils.py          <- vendored CatVTON image pre/post-processing helpers
  requirements.txt
  pyproject.toml     <- optional: for uv users, pins the CUDA torch index
  scripts/install.sh / run.sh
```

## Requirements

- An NVIDIA GPU with CUDA.
- Python 3.10 or 3.11.
- ~15GB free disk for model weights (downloaded on first request, cached
  under `~/.cache/huggingface`) plus the venv itself.

## Setup

A `.venv` already exists at the project root. Activate it and install
everything into it:

```bash
cd AI-Services/catvton
source .venv/bin/activate

# CUDA torch first — cu128 covers current-gen GPUs (e.g. RTX 50-series).
# If your driver/CUDA runtime is older, pick the right index from
# https://pytorch.org/get-started/locally/ (e.g. cu121, cu124).
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128

pip install -r requirements.txt

# detectron2 has no PyPI wheel — build it from source against the torch
# version just installed. Needs a C++ compiler + matching CUDA toolkit.
#
# If this fails with something like "the current installed version of
# g++ (15.x) is greater than the maximum required version by CUDA 12.4",
# your distro's default g++ is newer than what your CUDA toolkit's nvcc
# supports as a host compiler. Install an older one (e.g.
# `sudo apt install gcc-13 g++-13`) and point the build at it explicitly:
#   CC=/usr/bin/gcc-13 CXX=/usr/bin/g++-13 pip install --no-build-isolation --no-deps \
#     "git+https://github.com/facebookresearch/detectron2.git"
#
# If it instead fails with "nvcc fatal : Unsupported gpu architecture
# 'compute_120'" (or similar), your system CUDA toolkit predates your GPU's
# architecture (e.g. CUDA 12.4 doesn't know Blackwell/"compute_120" exists,
# even though a cu128 torch build does). Build PTX for an older, compatible
# arch instead of a native binary for yours — the driver JIT-compiles PTX up
# to whatever GPU is actually present at load time:
#   TORCH_CUDA_ARCH_LIST="8.0+PTX" CC=/usr/bin/gcc-13 CXX=/usr/bin/g++-13 \
#     pip install --no-build-isolation --no-deps \
#     "git+https://github.com/facebookresearch/detectron2.git"
pip install --no-build-isolation --no-deps \
  "git+https://github.com/facebookresearch/detectron2.git"
```

(`./scripts/install.sh` runs all of the above for you, including the
compiler-version workaround — it auto-detects an installed gcc-13/12/11
and uses that instead of whatever `g++` resolves to by default.)

If you don't have a `.venv` yet, create one first — either
`python3 -m venv .venv` or `uv venv .venv --python 3.11` (the `pyproject.toml`
is there for `uv sync`/`uv lock` if you'd rather manage it that way instead
of plain pip; both target the same `.venv`).

## Running

```bash
source .venv/bin/activate
uvicorn app.main:app --reload
```

Defaults to `http://localhost:8000`. Override host/port the normal uvicorn
way, e.g. `uvicorn app.main:app --reload --host 0.0.0.0 --port 8100`, or just
run `./scripts/run.sh` (reads `CATVTON_PORT`, defaults to 8100).

The first request triggers a one-time download of the CatVTON attention
weights (`zhengchong/CatVTON`) and the base Stable Diffusion inpainting
checkpoint (`booksforcharlie/stable-diffusion-inpainting`) — several GB,
cached afterward. `GET /health` reports `"loading"` until the models are in
GPU memory, then `"ok"`.

Note: `--reload` watches for file changes and restarts the whole process,
which means it reloads the GPU models from scratch too — fine for editing
`app/main.py`, but expect each reload to take as long as a fresh startup.

## API

```
GET /health
  -> {"status": "ok", "device": "cuda", "gpu": "...", "dtype": "bf16"}

POST /tryon  (multipart/form-data)
  person              - image file, the shopper's photo (required)
  cloth               - image file, flat garment photo (required)
  cloth_type          - "upper" | "lower" | "overall" | "inner" | "outer" (default "upper")
  num_inference_steps - int, default 50
  guidance_scale      - float, default 2.5
  seed                - int, default -1 (random)
  -> image/png of the composited result
```

Example:

```bash
curl -s -X POST http://localhost:8000/tryon \
  -F "person=@/path/to/person.jpg" \
  -F "cloth=@/path/to/shirt.jpg" \
  -F "cloth_type=upper" \
  -o result.png
```

## Notes

- `densepose/` and `model/DensePose`, `model/SCHP` are vendored directly
  from the CatVTON Space (not pip packages) — they're required by
  `AutoMasker` to build the person-agnostic mask the diffusion model
  inpaints into. Don't delete them.
- `model/flux/` and the Gradio `app.py` from the upstream Space were
  dropped — this service only exposes the mask-based CatVTON pipeline, not
  the separate Flux-based variant, per what was asked for.
- Precision/device are intentionally not configurable per-request — this
  service always runs bf16 on CUDA (`CATVTON_DTYPE`/device are env-level
  config in `app/main.py` if you need to override them).
