"""
CatVTON virtual try-on inference service.

A thin FastAPI wrapper around the official CatVTON pipeline (mask-based,
not the Flux variant) — bf16 weights, CUDA only. No Gradio UI, no HF
Spaces-specific decorators; this is meant to be called from the Raphaaa
Node backend as an internal service.

POST /tryon
  multipart form fields:
    person        - image file, the shopper's photo
    cloth         - image file, flat garment photo
    cloth_type    - one of "upper" | "lower" | "overall" (default "upper")
    num_inference_steps - optional int (default 50)
    guidance_scale       - optional float (default 2.5)
    seed                 - optional int (-1 = random)
  returns: image/png of the composited result.

GET /health
  returns {"status": "ok", "device": "cuda", ...} once the models are loaded.
"""
import io
import os

import numpy as np
import torch
from scipy import ndimage
from diffusers.image_processor import VaeImageProcessor
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from huggingface_hub import snapshot_download
from PIL import Image

from model.cloth_masker import AutoMasker
from model.pipeline import CatVTONPipeline
from utils import init_weight_dtype, resize_and_crop, resize_and_padding

BASE_MODEL_PATH = os.environ.get("CATVTON_BASE_MODEL", "booksforcharlie/stable-diffusion-inpainting")
CATVTON_REPO = os.environ.get("CATVTON_REPO", "zhengchong/CatVTON")
WIDTH = int(os.environ.get("CATVTON_WIDTH", "768"))
HEIGHT = int(os.environ.get("CATVTON_HEIGHT", "1024"))
WEIGHT_DTYPE = os.environ.get("CATVTON_DTYPE", "bf16")  # bf16 | fp16 | no

if not torch.cuda.is_available():
    raise RuntimeError(
        "CatVTON service requires a CUDA GPU. No GPU was detected — "
        "check your driver/CUDA install and that torch was installed from "
        "the CUDA wheel index (see pyproject.toml)."
    )

app = FastAPI(title="CatVTON Service")

_state = {}


def open_rgb_image(data: bytes, *, white_background: bool = False) -> Image.Image:
    image = Image.open(io.BytesIO(data))
    if white_background and image.mode in ("RGBA", "LA"):
        rgba = image.convert("RGBA")
        background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        background.alpha_composite(rgba)
        return background.convert("RGB")
    return image.convert("RGB")


def open_garment_images(data: bytes) -> tuple[Image.Image, Image.Image]:
    """Return CatVTON's white-backed RGB input and an RGBA texture source."""
    image = Image.open(io.BytesIO(data))
    rgba = image.convert("RGBA")

    # Catalogue JPEG/RGB images normally use a white studio background.
    # Derive an alpha channel so the identity pass transfers the garment,
    # not its white backdrop. Native transparent PNGs keep their own alpha.
    if image.mode not in ("RGBA", "LA"):
        rgb = np.asarray(image.convert("RGB"), dtype=np.uint8)
        distance_from_white = 255 - rgb.min(axis=2)
        alpha = np.clip((distance_from_white.astype(np.float32) - 4) * 8, 0, 255).astype(np.uint8)
        rgba.putalpha(Image.fromarray(alpha, mode="L"))

    background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
    background.alpha_composite(rgba)
    return background.convert("RGB"), rgba


def preserve_garment_identity(
    generated: Image.Image,
    garment: Image.Image,
    body_mask: Image.Image,
    strength: float = 0.64,
) -> Image.Image:
    """Warp the real product texture into the fitted upper-body silhouette.

    CatVTON supplies the pose, folds and garment silhouette, while this pass
    restores low-level catalogue details (prints, buttons and seam colours)
    that diffusion can simplify. Each source row is mapped to the matching
    row of the body mask, so the result follows shoulders, sleeves and torso
    rather than behaving like a rectangular image overlay.
    """
    base = np.asarray(generated.convert("RGB"), dtype=np.float32)
    target_mask = np.asarray(body_mask.convert("L"), dtype=np.float32) / 255.0
    source = np.asarray(garment.convert("RGBA"), dtype=np.uint8)
    source_alpha = source[:, :, 3]

    # Human parsing can leave isolated mask islands on furniture/background.
    # Retain only the largest connected upper-body component so catalogue
    # texture can never leak outside the shopper's torso and sleeves.
    labels, component_count = ndimage.label(target_mask > 0.12)
    if component_count:
        component_sizes = np.bincount(labels.ravel())
        component_sizes[0] = 0
        torso_component = int(component_sizes.argmax())
        target_mask *= labels == torso_component

    # Remove thin upward parsing trails around hair, glasses or background.
    # The real upper garment begins where the mask expands to shoulder width,
    # not at the first isolated pixels of the connected component.
    row_widths = (target_mask > 0.12).sum(axis=1)
    widest_row = int(row_widths.max())
    if widest_row:
        shoulder_rows = row_widths >= widest_row * 0.32
        run = np.convolve(shoulder_rows.astype(np.uint8), np.ones(12, dtype=np.uint8), mode="same")
        stable_rows = np.flatnonzero(run >= 9)
        if stable_rows.size:
            garment_top = max(0, int(stable_rows[0]) - 6)
            target_mask[:garment_top] = 0

    source_points = np.argwhere(source_alpha > 8)
    target_points = np.argwhere(target_mask > 0.04)
    if source_points.size == 0 or target_points.size == 0:
        return generated.convert("RGB")

    sy0, sx0 = source_points.min(axis=0)
    sy1, sx1 = source_points.max(axis=0)
    ty0, tx0 = target_points.min(axis=0)
    ty1, tx1 = target_points.max(axis=0)

    texture = np.zeros_like(base)
    texture_alpha = np.zeros(target_mask.shape, dtype=np.float32)
    source_height = max(1, sy1 - sy0)
    target_height = max(1, ty1 - ty0)

    for target_y in range(ty0, ty1 + 1):
        target_x = np.flatnonzero(target_mask[target_y] > 0.04)
        if target_x.size < 2:
            continue

        normalized_y = (target_y - ty0) / target_height
        source_y = min(sy1, sy0 + round(normalized_y * source_height))
        source_x = np.flatnonzero(source_alpha[source_y] > 8)
        if source_x.size < 2:
            continue

        target_left, target_right = int(target_x[0]), int(target_x[-1])
        source_left, source_right = int(source_x[0]), int(source_x[-1])
        target_width = target_right - target_left + 1

        rgb_row = Image.fromarray(source[source_y : source_y + 1, source_left : source_right + 1, :3])
        alpha_row = Image.fromarray(source_alpha[source_y : source_y + 1, source_left : source_right + 1], mode="L")
        texture[target_y, target_left : target_right + 1] = np.asarray(
            rgb_row.resize((target_width, 1), Image.Resampling.BICUBIC), dtype=np.float32
        )[0]
        texture_alpha[target_y, target_left : target_right + 1] = (
            np.asarray(alpha_row.resize((target_width, 1), Image.Resampling.BILINEAR), dtype=np.float32)[0] / 255.0
        )

    # Retain the fitted result's illumination so the restored print inherits
    # body curvature and folds instead of looking uniformly lit.
    luminance = base[:, :, 0] * 0.2126 + base[:, :, 1] * 0.7152 + base[:, :, 2] * 0.0722
    active = (target_mask > 0.04) & (texture_alpha > 0.04)
    mean_luminance = float(luminance[active].mean()) if active.any() else 128.0
    shade = np.clip(luminance / max(mean_luminance, 1.0), 0.62, 1.28)
    texture *= shade[:, :, None]

    alpha = np.clip(texture_alpha * target_mask * strength, 0.0, 1.0)[:, :, None]
    restored = base * (1.0 - alpha) + texture * alpha
    return Image.fromarray(np.clip(restored, 0, 255).astype(np.uint8), mode="RGB")


@app.on_event("startup")
def load_models():
    weight_dtype = init_weight_dtype(WEIGHT_DTYPE)

    repo_path = snapshot_download(repo_id=CATVTON_REPO)

    pipeline = CatVTONPipeline(
        base_ckpt=BASE_MODEL_PATH,
        attn_ckpt=repo_path,
        attn_ckpt_version="mix",
        weight_dtype=weight_dtype,
        use_tf32=True,
        device="cuda",
    )

    automasker = AutoMasker(
        densepose_ckpt=os.path.join(repo_path, "DensePose"),
        schp_ckpt=os.path.join(repo_path, "SCHP"),
        device="cuda",
    )

    mask_processor = VaeImageProcessor(
        vae_scale_factor=8, do_normalize=False, do_binarize=True, do_convert_grayscale=True
    )

    _state["pipeline"] = pipeline
    _state["automasker"] = automasker
    _state["mask_processor"] = mask_processor
    _state["weight_dtype"] = WEIGHT_DTYPE


@app.get("/health")
def health():
    ready = "pipeline" in _state
    return {
        "status": "ok" if ready else "loading",
        "device": "cuda",
        "gpu": torch.cuda.get_device_name(0),
        "dtype": _state.get("weight_dtype"),
    }


@app.post("/tryon")
async def tryon(
    person: UploadFile = File(...),
    cloth: UploadFile = File(...),
    cloth_type: str = Form("upper"),
    num_inference_steps: int = Form(50),
    guidance_scale: float = Form(2.5),
    seed: int = Form(-1),
):
    if cloth_type not in ("upper", "lower", "overall", "inner", "outer"):
        raise HTTPException(400, "cloth_type must be one of upper|lower|overall|inner|outer")
    if "pipeline" not in _state:
        raise HTTPException(503, "Models are still loading, try again shortly.")

    pipeline = _state["pipeline"]
    automasker = _state["automasker"]
    mask_processor = _state["mask_processor"]

    try:
        person_image = open_rgb_image(await person.read())
        # Catalogue cutouts are commonly transparent PNGs. CatVTON expects
        # an RGB garment photograph, so composite transparency over white
        # instead of turning transparent pixels black during RGB conversion.
        cloth_image, cloth_texture = open_garment_images(await cloth.read())
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(400, f"Could not read uploaded images: {exc}") from exc

    person_image = resize_and_crop(person_image, (WIDTH, HEIGHT))
    cloth_image = resize_and_padding(cloth_image, (WIDTH, HEIGHT))

    # Build a body-region mask for the selected garment type. CatVTON uses
    # it as the inpainting area; everything outside it must remain the
    # shopper's original photograph.
    body_mask = automasker(person_image, cloth_type)["mask"]
    body_mask = mask_processor.blur(body_mask, blur_factor=9)

    generator = None
    if seed != -1:
        generator = torch.Generator(device="cuda").manual_seed(seed)

    try:
        result_image = pipeline(
            image=person_image,
            condition_image=cloth_image,
            mask=body_mask,
            num_inference_steps=num_inference_steps,
            guidance_scale=guidance_scale,
            generator=generator,
        )[0]

        result_image = preserve_garment_identity(result_image, cloth_texture, body_mask)

        # Diffusion can introduce small changes outside its intended region.
        # Composite through the same feathered body mask so only the garment
        # area is replaced while face, hair, arms and background stay intact.
        result_image = Image.composite(
            result_image.convert("RGB"),
            person_image,
            body_mask.convert("L"),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(500, f"Inference failed: {exc}") from exc

    buf = io.BytesIO()
    result_image.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")
