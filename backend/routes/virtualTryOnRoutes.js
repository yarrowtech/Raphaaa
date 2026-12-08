const express = require("express");
const multer = require("multer");
const Product = require("../models/Product");
const logger = require("../utils/logger");

const router = express.Router();
const CATVTON_URL = String(process.env.CATVTON_URL || "http://127.0.0.1:8100").replace(/\/$/, "");
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!String(file.mimetype || "").startsWith("image/")) {
      return callback(new Error("Only image uploads are supported."));
    }
    callback(null, true);
  },
});

const receivePersonPhoto = (req, res, next) => {
  upload.single("person")(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "Photo must be 10 MB or smaller." });
    }
    return res.status(400).json({ message: error.message || "Invalid photo upload." });
  });
};

const resolveClothUrl = (product, selectedColor) => {
  const variant = Array.isArray(product.colorVariants)
    ? product.colorVariants.find((item) => String(item?.color || "") === String(selectedColor || ""))
    : null;
  return (
    product.arOverlayImage?.url ||
    variant?.images?.[0]?.url ||
    product.images?.[0]?.url ||
    ""
  );
};

router.get("/health", async (_req, res) => {
  try {
    const response = await fetch(`${CATVTON_URL}/health`, { signal: AbortSignal.timeout(10_000) });
    const body = await response.json();
    return res.status(response.ok ? 200 : 503).json(body);
  } catch (error) {
    return res.status(503).json({ status: "unavailable", message: error.message });
  }
});

router.post("/generate", receivePersonPhoto, async (req, res) => {
  const startedAt = Date.now();
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({ message: "A person photo is required." });
    }

    const { productId, color, clothType = "upper" } = req.body || {};
    if (!productId) {
      return res.status(400).json({ message: "A product ID is required." });
    }

    const product = await Product.findOne({ _id: productId, isPublished: true }).lean();
    if (!product) {
      return res.status(404).json({ message: "Product not found." });
    }

    const clothUrl = resolveClothUrl(product, color);
    if (!clothUrl || !/^https?:\/\//i.test(clothUrl)) {
      return res.status(422).json({ message: "This product does not have a usable try-on garment image." });
    }

    const clothResponse = await fetch(clothUrl, { signal: AbortSignal.timeout(30_000) });
    if (!clothResponse.ok) {
      return res.status(502).json({ message: "The garment image could not be downloaded." });
    }

    const form = new FormData();
    form.append(
      "person",
      new Blob([req.file.buffer], { type: req.file.mimetype || "image/jpeg" }),
      req.file.originalname || "person.jpg"
    );
    form.append(
      "cloth",
      new Blob([await clothResponse.arrayBuffer()], { type: clothResponse.headers.get("content-type") || "image/png" }),
      "garment.png"
    );
    form.append("cloth_type", clothType);
    form.append("num_inference_steps", String(Number(process.env.CATVTON_STEPS || 35)));
    form.append("guidance_scale", String(Number(process.env.CATVTON_GUIDANCE_SCALE || 2.5)));

    const inferenceResponse = await fetch(`${CATVTON_URL}/tryon`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(Number(process.env.CATVTON_TIMEOUT_MS || 300_000)),
    });

    if (!inferenceResponse.ok) {
      const detail = (await inferenceResponse.text()).slice(0, 1_000);
      logger.error("virtual_try_on_inference_failed", {
        productId: String(productId),
        status: inferenceResponse.status,
        detail,
      });
      return res.status(502).json({ message: "The AI try-on service could not generate this look." });
    }

    const result = Buffer.from(await inferenceResponse.arrayBuffer());
    logger.info("virtual_try_on_generated", {
      productId: String(productId),
      durationMs: Date.now() - startedAt,
      resultBytes: result.length,
    });
    res.set({
      "Content-Type": "image/png",
      "Content-Length": String(result.length),
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    });
    return res.status(200).send(result);
  } catch (error) {
    logger.error("virtual_try_on_request_failed", {
      message: error.message,
      durationMs: Date.now() - startedAt,
    });
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    const serviceUnavailable = error?.cause?.code === "ECONNREFUSED";
    return res.status(timedOut ? 504 : serviceUnavailable ? 503 : 500).json({
      message: timedOut
        ? "The AI try-on request took too long. Please try again."
        : serviceUnavailable
          ? "The realistic try-on service is temporarily unavailable. Please try again shortly."
        : "Virtual try-on could not be completed.",
    });
  }
});

module.exports = router;
