import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { RefreshCw } from "lucide-react";
import { computeGarmentPlacement } from "../../utils/fitGarment";
import "./PhotoFitStage.css";

const REQUEST_TIMEOUT_MS = 310_000;
const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";

let sharedLandmarkerPromise = null;
const getLandmarker = () => {
  if (!sharedLandmarkerPromise) {
    sharedLandmarkerPromise = FilesetResolver.forVisionTasks(WASM_BASE).then((vision) =>
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
        runningMode: "IMAGE",
        numPoses: 1,
      })
    );
  }
  return sharedLandmarkerPromise;
};

// The backend center-crops+resizes the person photo to the AI model's fixed
// aspect ratio (see AI-Services/catvton/utils.py resize_and_crop) before
// generating, so the returned image's framing differs from the original
// photo's. Detecting pose directly on that recrop is less reliable (it can
// clip a shoulder or distort proportions); detecting on the original photo
// — already proven reliable — and remapping the two shoulder landmarks
// through the same crop math gets the best of both.
function remapLandmarksThroughCrop(pose, origW, origH, targetW, targetH) {
  if (!pose) return pose;
  let newW = origW;
  let newH = origH;
  if (origW / origH < targetW / targetH) {
    newH = Math.floor((origW * targetH) / targetW);
  } else {
    newW = Math.floor((origH * targetW) / targetH);
  }
  const cropLeft = Math.floor((origW - newW) / 2);
  const cropTop = Math.floor((origH - newH) / 2);

  return pose.map((lm) => ({
    ...lm,
    x: (lm.x * origW - cropLeft) / newW,
    y: (lm.y * origH - cropTop) / newH,
  }));
}

const HINTS = {
  "no-pose": "We couldn't detect a person in this photo. Try a clearer, well-lit photo facing the camera.",
  "move-closer": "Your shoulders aren't clearly visible. Try a photo where your upper body is closer to the camera.",
  reframe: "Step back a little so your shoulders and upper body are fully in frame.",
};

/**
 * Generates the AI try-on (realistic shape/draping/shadows), then relights
 * the real catalog garment image on top of it: the AI render supplies the
 * per-pixel shading, the catalog cut-out supplies the actual color/pattern.
 * This fixes CatVTON's tendency to flatten busy prints into a solid color
 * while keeping its realistic silhouette and lighting.
 */
export default function HybridTryOnStage({ photoUrl, overlayUrl, productId, color, zoom = 1 }) {
  const canvasRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let aiObjectUrl = "";

    const run = async () => {
      if (!photoUrl || !overlayUrl || !productId) {
        setStatus("error");
        setMessage("A photo and a selected product are required.");
        return;
      }

      setStatus("loading");
      setMessage("");

      try {
        const sourceResponse = await fetch(photoUrl);
        if (!sourceResponse.ok) throw new Error("The selected photo could not be read.");

        const form = new FormData();
        form.append("person", await sourceResponse.blob(), "person-photo.jpg");
        form.append("productId", productId);
        form.append("color", color || "");
        form.append("clothType", "upper");

        const response = await axios.post(
          `${import.meta.env.VITE_BACKEND_URL}/api/virtual-try-on/generate`,
          form,
          { responseType: "blob", timeout: REQUEST_TIMEOUT_MS }
        );
        if (cancelled) return;

        aiObjectUrl = URL.createObjectURL(response.data);

        const [landmarker, aiImg, patternImg, originalImg] = await Promise.all([
          getLandmarker(),
          loadImage(aiObjectUrl),
          loadImage(overlayUrl),
          loadImage(photoUrl),
        ]);
        if (cancelled) return;

        const canvas = canvasRef.current;
        canvas.width = aiImg.naturalWidth;
        canvas.height = aiImg.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(aiImg, 0, 0, canvas.width, canvas.height);

        const originalPose = landmarker.detect(originalImg)?.landmarks?.[0];
        const pose = remapLandmarksThroughCrop(
          originalPose,
          originalImg.naturalWidth,
          originalImg.naturalHeight,
          canvas.width,
          canvas.height
        );
        const placement = computeGarmentPlacement(pose, canvas.width, canvas.height, patternImg.naturalWidth, patternImg.naturalHeight);
        if (cancelled) return;
        if (typeof placement === "string") {
          setStatus("hint");
          setMessage(HINTS[placement] || "We couldn't fit this photo. Please try another.");
          return;
        }

        relightPattern(ctx, placement, patternImg);
        if (cancelled) return;
        setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        setStatus("error");
        setMessage(await readApiError(error));
      }
    };

    run();
    return () => {
      cancelled = true;
      if (aiObjectUrl) URL.revokeObjectURL(aiObjectUrl);
    };
  }, [photoUrl, overlayUrl, productId, color, attempt]);

  return (
    <div className="photo-fit-stage" aria-live="polite">
      <canvas ref={canvasRef} className="photo-fit-result" style={{ transform: `scale(${zoom})`, visibility: status === "loading" ? "hidden" : "visible" }} />
      {status === "loading" && (
        <div className="photo-fit-overlay-msg">
          <span className="photo-fit-spinner" aria-hidden="true" />
          <p>Fitting the complete shirt to your body…</p>
          <small>Creating the shoulder, sleeve and torso mask. This usually takes 15–30 seconds.</small>
        </div>
      )}
      {(status === "error" || status === "hint") && (
        <div className="photo-fit-overlay-msg photo-fit-overlay-msg--hint">
          <p>{message}</p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)}><RefreshCw />Try again</button>
        </div>
      )}
    </div>
  );
}

// Replaces the AI-rendered garment region with the real catalog pattern,
// using the AI render's own pixels (already composited onto `ctx`) as a
// per-pixel lighting map so folds/shadows from the AI generation survive.
function relightPattern(ctx, placement, patternImg) {
  const { shoulderMid, angle, garmentWidth, garmentHeight, visibleHeight, topY } = placement;
  const w = Math.max(1, Math.round(garmentWidth));
  const h = Math.max(1, Math.round(visibleHeight));

  const patternCanvas = document.createElement("canvas");
  patternCanvas.width = patternImg.naturalWidth;
  patternCanvas.height = patternImg.naturalHeight;
  const patternCtx = patternCanvas.getContext("2d");
  patternCtx.drawImage(patternImg, 0, 0);
  const patternData = patternCtx.getImageData(0, 0, patternCanvas.width, patternCanvas.height).data;

  const canvas = ctx.canvas;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const bboxPad = 4;
  const corners = [
    [-garmentWidth / 2, 0],
    [garmentWidth / 2, 0],
    [-garmentWidth / 2, visibleHeight],
    [garmentWidth / 2, visibleHeight],
  ].map(([lx, ly]) => ({
    x: shoulderMid.x + lx * cos - ly * sin,
    y: topY + lx * sin + ly * cos,
  }));
  const bx = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x)) - bboxPad));
  const by = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y)) - bboxPad));
  const bx2 = Math.min(canvas.width, Math.ceil(Math.max(...corners.map((p) => p.x)) + bboxPad));
  const by2 = Math.min(canvas.height, Math.ceil(Math.max(...corners.map((p) => p.y)) + bboxPad));
  const bw = Math.max(1, bx2 - bx);
  const bh = Math.max(1, by2 - by);
  const aiData = ctx.getImageData(bx, by, bw, bh).data;

  const out = ctx.createImageData(w, h);

  const sampleAiLuminance = (x, y) => {
    const ix = Math.round(x - bx);
    const iy = Math.round(y - by);
    if (ix < 0 || iy < 0 || ix >= bw || iy >= bh) return null;
    const i = (iy * bw + ix) * 4;
    return 0.299 * aiData[i] + 0.587 * aiData[i + 1] + 0.114 * aiData[i + 2];
  };

  // First pass: pattern pixels + reference (mean) luminance over opaque area.
  let lumSum = 0;
  let lumCount = 0;
  const samples = new Array(w * h);
  for (let ly = 0; ly < h; ly++) {
    const srcY = Math.min(patternCanvas.height - 1, Math.floor((ly / garmentHeight) * patternCanvas.height));
    for (let lx = 0; lx < w; lx++) {
      const srcX = Math.min(patternCanvas.width - 1, Math.floor((lx / garmentWidth) * patternCanvas.width));
      const pi = (srcY * patternCanvas.width + srcX) * 4;
      const alpha = patternData[pi + 3];
      if (alpha < 16) {
        samples[ly * w + lx] = null;
        continue;
      }
      const localX = lx - garmentWidth / 2;
      const absX = shoulderMid.x + localX * cos - ly * sin;
      const absY = topY + localX * sin + ly * cos;
      const lum = sampleAiLuminance(absX, absY);
      samples[ly * w + lx] = { r: patternData[pi], g: patternData[pi + 1], b: patternData[pi + 2], a: alpha, lum };
      if (lum != null) {
        lumSum += lum;
        lumCount++;
      }
    }
  }
  const refLum = lumCount ? lumSum / lumCount : 128;

  for (let i = 0; i < w * h; i++) {
    const s = samples[i];
    const o = i * 4;
    if (!s) {
      out.data[o + 3] = 0;
      continue;
    }
    const factor = s.lum != null ? s.lum / refLum : 1;
    out.data[o] = clamp255(s.r * factor);
    out.data[o + 1] = clamp255(s.g * factor);
    out.data[o + 2] = clamp255(s.b * factor);
    out.data[o + 3] = s.a;
  }

  const relitCanvas = document.createElement("canvas");
  relitCanvas.width = w;
  relitCanvas.height = h;
  relitCanvas.getContext("2d").putImageData(out, 0, 0);

  ctx.save();
  ctx.translate(shoulderMid.x, topY);
  ctx.rotate(angle);
  ctx.drawImage(relitCanvas, -garmentWidth / 2, 0, w, h);
  ctx.restore();
}

function clamp255(value) {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image failed to load"));
    img.src = src;
  });
}

async function readApiError(error) {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text());
      if (body?.message) return body.message;
    } catch {
      // The upstream response was not JSON; use the fallback below.
    }
  }
  if (error?.code === "ECONNABORTED") {
    return "The try-on took too long. Please try again with a clear, front-facing photo.";
  }
  return error?.message || "The realistic try-on could not be generated. Please try again.";
}
