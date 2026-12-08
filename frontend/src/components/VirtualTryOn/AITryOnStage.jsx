import { useEffect, useState } from "react";
import axios from "axios";
import { RefreshCw } from "lucide-react";
import "./PhotoFitStage.css";

const REQUEST_TIMEOUT_MS = 310_000;

export default function AITryOnStage({ photoUrl, productId, color, zoom = 1 }) {
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let generatedUrl = "";

    const generate = async () => {
      if (!photoUrl || !productId) {
        setStatus("error");
        setMessage("A photo and a selected product are required.");
        return;
      }

      setStatus("loading");
      setMessage("");
      setResultUrl("");

      try {
        const sourceResponse = await fetch(photoUrl, { signal: controller.signal });
        if (!sourceResponse.ok) throw new Error("The selected photo could not be read.");

        const form = new FormData();
        form.append("person", await sourceResponse.blob(), "person-photo.jpg");
        form.append("productId", productId);
        form.append("color", color || "");
        form.append("clothType", "upper");

        const response = await axios.post(
          `${import.meta.env.VITE_BACKEND_URL}/api/virtual-try-on/generate`,
          form,
          {
            responseType: "blob",
            signal: controller.signal,
            timeout: REQUEST_TIMEOUT_MS,
          }
        );

        generatedUrl = URL.createObjectURL(response.data);
        setResultUrl(generatedUrl);
        setStatus("ready");
      } catch (error) {
        if (controller.signal.aborted) return;
        setStatus("error");
        setMessage(await readApiError(error));
      }
    };

    generate();
    return () => {
      controller.abort();
      if (generatedUrl) URL.revokeObjectURL(generatedUrl);
    };
  }, [photoUrl, productId, color, attempt]);

  return (
    <div className="photo-fit-stage" aria-live="polite">
      <img
        src={status === "ready" ? resultUrl : photoUrl}
        className={`photo-fit-result ${status === "loading" ? "is-generating" : ""}`}
        style={{ transform: `scale(${zoom})` }}
        alt={status === "ready" ? "AI-generated full-shirt virtual try-on" : "Your uploaded photo"}
      />

      {status === "loading" && (
        <div className="photo-fit-overlay-msg">
          <span className="photo-fit-spinner" aria-hidden="true" />
          <p>Fitting the complete shirt to your body…</p>
          <small>Creating the shoulder, sleeve and torso mask. This usually takes 15–30 seconds.</small>
        </div>
      )}

      {status === "error" && (
        <div className="photo-fit-overlay-msg photo-fit-overlay-msg--hint">
          <p>{message}</p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            <RefreshCw />Generate again
          </button>
        </div>
      )}
    </div>
  );
}

async function readApiError(error) {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text());
      if (body?.message) return body.message;
    } catch {
      // The response was not JSON; use the fallback below.
    }
  }
  if (error?.code === "ECONNABORTED") {
    return "The try-on took too long. Please retry with a clear, front-facing photo.";
  }
  return error?.message || "The realistic try-on could not be generated. Please try again.";
}
