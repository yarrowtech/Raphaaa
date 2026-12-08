import { useEffect, useRef, useState } from "react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { RefreshCw } from "lucide-react";
import { fitGarmentToPose } from "../../utils/fitGarment";
import "./PhotoFitStage.css";

const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
// A static single-photo detection isn't latency-sensitive like the live AR
// view, so we trade the "lite" model's speed for "full"'s accuracy — lite
// noticeably underestimates shoulder width on seated/occluded poses.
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

const HINTS = {
  "no-pose": "We couldn't detect a person in this photo. Try a clearer, well-lit photo facing the camera.",
  "move-closer": "Your shoulders aren't clearly visible. Try a photo where your upper body is closer to the camera.",
  reframe: "Step back a little so your shoulders and upper body are fully in frame.",
};

export default function PhotoFitStage({ photoUrl, overlayUrl, zoom = 1 }) {
  const canvasRef = useRef(null);
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!photoUrl || !overlayUrl) {
        setStatus("error");
        setMessage("A photo and a selected product are required.");
        return;
      }

      setStatus("loading");
      setMessage("");

      try {
        const [landmarker, photoImg, overlayImg] = await Promise.all([
          getLandmarker(),
          loadImage(photoUrl),
          loadImage(overlayUrl),
        ]);
        if (cancelled) return;

        const canvas = canvasRef.current;
        canvas.width = photoImg.naturalWidth;
        canvas.height = photoImg.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(photoImg, 0, 0, canvas.width, canvas.height);

        const result = landmarker.detect(photoImg);
        const pose = result?.landmarks?.[0];
        const outcome = fitGarmentToPose(ctx, pose, canvas.width, canvas.height, overlayImg);
        if (cancelled) return;
        if (outcome === "ok") {
          setStatus("ready");
        } else {
          setStatus("hint");
          setMessage(HINTS[outcome] || "We couldn't fit this photo. Please try another.");
        }
      } catch {
        if (cancelled) return;
        setStatus("error");
        setMessage("The try-on preview could not be generated. Please try again.");
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [photoUrl, overlayUrl, attempt]);

  return (
    <div className="photo-fit-stage" aria-live="polite">
      <canvas ref={canvasRef} className="photo-fit-result" style={{ transform: `scale(${zoom})`, visibility: status === "loading" ? "hidden" : "visible" }} />
      {status === "loading" && (
        <div className="photo-fit-overlay-msg">
          <span className="photo-fit-spinner" aria-hidden="true" />
          <p>Fitting the garment to your photo…</p>
        </div>
      )}
      {(status === "error" || status === "hint") && (
        <div className="photo-fit-overlay-msg photo-fit-overlay-msg--hint">
          <p>{message}</p>
          <button onClick={() => setAttempt((value) => value + 1)}><RefreshCw />Try again</button>
        </div>
      )}
    </div>
  );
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
