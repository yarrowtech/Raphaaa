// Image proxy: serves Cloudinary images from our own domain so the Cloudinary
// account name never appears in the browser.
//   GET /api/img/<everything after "/image/upload/">
//   e.g. /api/img/f_auto,q_auto/v1712345/products/abc.webp
const express = require("express");
const { Readable } = require("stream");

const router = express.Router();
const CLOUD = process.env.CLOUDINARY_CLOUD_NAME;
const SAFE_PATH = /^[\w\-.,:/%]+$/;

router.get(/.*/, async (req, res) => {
  try {
    const rest = decodeURIComponent(req.path.replace(/^\/+/, ""));
    if (!CLOUD || !rest || rest.includes("..") || !SAFE_PATH.test(rest)) {
      return res.status(400).end();
    }

    const upstream = await fetch(`https://res.cloudinary.com/${CLOUD}/image/upload/${rest}`);
    if (!upstream.ok || !upstream.body) return res.status(upstream.status === 404 ? 404 : 502).end();

    const type = upstream.headers.get("content-type") || "";
    if (!type.startsWith("image/")) return res.status(415).end();

    res.set({
      "Content-Type": type,
      "Cache-Control": "public, max-age=604800, immutable", // 7 days — files are versioned
      "Cross-Origin-Resource-Policy": "cross-origin",
      ...(upstream.headers.get("content-length") ? { "Content-Length": upstream.headers.get("content-length") } : {}),
    });
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (e) {
    console.error("image proxy error:", e.message);
    if (!res.headersSent) res.status(502).end();
  }
});

module.exports = router;
