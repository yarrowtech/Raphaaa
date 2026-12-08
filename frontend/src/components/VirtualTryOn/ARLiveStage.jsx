import { useEffect, useRef, useState } from "react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { X, Camera } from "lucide-react";
import { fitGarmentToPose } from "../../utils/fitGarment";
import "./ARLiveStage.css";

const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export default function ARLiveStage({ overlayUrl, onClose }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayImgRef = useRef(null);
  const landmarkerRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [status, setStatus] = useState("loading"); // loading | ready | no-pose | error
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const overlayImg = new Image();
    overlayImg.crossOrigin = "anonymous";
    overlayImg.src = overlayUrl;
    overlayImgRef.current = overlayImg;
  }, [overlayUrl]);

  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(WASM_BASE);
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
          runningMode: "VIDEO",
          numPoses: 1,
        });
        if (cancelled) { landmarker.close(); return; }
        landmarkerRef.current = landmarker;

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;

        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        setStatus("ready");
        tick();
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(
          err?.name === "NotAllowedError"
            ? "Camera access was denied. Allow camera permission to use live AR try-on."
            : "Live AR try-on couldn't start on this device/browser."
        );
      }
    };

    const tick = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !canvas || !landmarker || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");

      const result = landmarker.detectForVideo(video, performance.now());

      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const pose = result?.landmarks?.[0];
      const outcome = fitGarmentToPose(ctx, pose, canvas.width, canvas.height, overlayImgRef.current);
      setStatus(outcome === "ok" ? "ready" : outcome);
      ctx.restore();

      rafRef.current = requestAnimationFrame(tick);
    };

    start();

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      landmarkerRef.current?.close();
    };
  }, [overlayUrl]);

  return (
    <div className="ar-live-stage">
      <video ref={videoRef} className="ar-live-video" muted playsInline />
      <canvas ref={canvasRef} className="ar-live-canvas" />
      {status === "loading" && (
        <div className="ar-live-overlay-msg"><Camera /><p>Starting camera & pose tracking…</p></div>
      )}
      {status === "no-pose" && (
        <div className="ar-live-overlay-msg ar-live-overlay-msg--hint"><p>Step back so your shoulders are fully in frame.</p></div>
      )}
      {status === "move-closer" && (
        <div className="ar-live-overlay-msg ar-live-overlay-msg--hint"><p>Move a little closer so your shoulders are clearly visible.</p></div>
      )}
      {status === "reframe" && (
        <div className="ar-live-overlay-msg ar-live-overlay-msg--hint"><p>Step back a bit so your upper body fits in frame.</p></div>
      )}
      {status === "error" && (
        <div className="ar-live-overlay-msg"><p>{errorMessage}</p></div>
      )}
      <button className="ar-live-close" aria-label="Close live AR try-on" onClick={onClose}><X /></button>
    </div>
  );
}
