// Short, shareable product links with rich previews.
//
//   POST /api/share/product/:id  -> { url: "https://<base>/s/Ab3xK9" }
//   GET  /s/:code                -> link-preview HTML for WhatsApp / Facebook /
//                                   Telegram / X crawlers (image + name + price),
//                                   302 redirect to the product page for people.
//
// The preview has to come from the server: the storefront is a single-page app,
// so crawlers that fetch the product URL itself only see the empty index.html.
const express = require("express");
const crypto = require("crypto");
const Product = require("../models/Product");
const { isPreviewBot } = require("../utils/campaignTracking");

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const newCode = (len = 6) => {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
};

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const frontendBase = () =>
  String(process.env.FRONTEND_URL || "https://www.raphaaa.com").split(",")[0].trim().replace(/\/$/, "");

const shortBase = (req) =>
  String(process.env.SHORT_LINK_BASE || frontendBase()) // share links live on the storefront domain.replace(/\/$/, "");

const slugify = (name) =>
  String(name || "product")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "product";

// WhatsApp only shows images that are small JPEG/PNGs; ask Cloudinary for one.
const previewImage = (product) => {
  const raw =
    product?.colorVariants?.find((cv) => cv?.images?.length)?.images?.[0]?.url ||
    product?.images?.[0]?.url ||
    `${frontendBase()}/favicon-512x512.png`;
  return /res\.cloudinary\.com\/.+\/upload\//.test(raw)
    ? raw.replace("/upload/", "/upload/f_jpg,q_70,c_fill,g_north,w_600,h_600/")
    : raw;
};

const inr = (n) => `₹${Math.floor(Number(n) || 0).toLocaleString("en-IN")}`;

const api = express.Router();

// Create (or reuse) the short code for a product.
api.post("/product/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[0-9a-fA-F]{24}$/.test(id)) return res.status(400).json({ message: "Invalid product id" });
    let product = await Product.findById(id).select("shortCode name").lean();
    if (!product) return res.status(404).json({ message: "Product not found" });

    let code = product.shortCode;
    for (let attempt = 0; !code && attempt < 5; attempt += 1) {
      const candidate = newCode();
      try {
        const updated = await Product.findOneAndUpdate(
          { _id: id, $or: [{ shortCode: { $exists: false } }, { shortCode: null }, { shortCode: "" }] },
          { $set: { shortCode: candidate } },
          { new: true, projection: { shortCode: 1 } }
        ).lean();
        // Someone else may have set it meanwhile; read whatever is stored.
        code = updated?.shortCode || (await Product.findById(id).select("shortCode").lean())?.shortCode;
      } catch (err) {
        if (err?.code !== 11000) throw err; // duplicate code -> try another
      }
    }
    if (!code) return res.status(500).json({ message: "Could not create a share link" });
    return res.json({ code, url: `${shortBase(req)}/s/${code}` });
  } catch (err) {
    console.error("Share link error:", err.message);
    return res.status(500).json({ message: "Could not create a share link" });
  }
});

// Resolve a code to the product path — used by the storefront /s/:code page
// when the short link is opened directly on the frontend domain.
api.get("/resolve/:code", async (req, res) => {
  const code = String(req.params.code || "").trim();
  if (!/^[A-Za-z0-9]{4,12}$/.test(code)) return res.status(404).json({ message: "Link not found" });
  const product = await Product.findOne({ shortCode: code }).select("name").lean().catch(() => null);
  if (!product) return res.status(404).json({ message: "Link not found" });
  res.json({ path: `/product/${slugify(product.name)}/p/${product._id}` });
});

// Public short link.
const open = express.Router();
open.get("/s/:code", async (req, res) => {
  const code = String(req.params.code || "").trim();
  const home = frontendBase();
  if (!/^[A-Za-z0-9]{4,12}$/.test(code)) return res.redirect(302, home);

  const product = await Product.findOne({ shortCode: code })
    .select("name brand description price discountPrice images colorVariants isPublished")
    .lean()
    .catch(() => null);
  if (!product) return res.redirect(302, home);

  const target = new URL(`${home}/product/${slugify(product.name)}/p/${product._id}`);
  target.searchParams.set("utm_source", String(req.query.src || "share").slice(0, 30));
  target.searchParams.set("utm_medium", "social");
  target.searchParams.set("utm_campaign", "product_share");

  // People: straight to the product page.
  if (!isPreviewBot(req.get("user-agent") || "")) {
    res.set("Cache-Control", "no-store");
    return res.redirect(302, target.toString());
  }

  // Crawlers: Open Graph card.
  const price = Number(product.discountPrice) > 0 && Number(product.discountPrice) < Number(product.price)
    ? Number(product.discountPrice)
    : Number(product.price);
  const off = Number(product.price) > price ? Math.round((1 - price / Number(product.price)) * 100) : 0;
  const title = product.name || "Raphaaa";
  const description = [
    `${inr(price)}${off ? ` (${off}% OFF)` : ""}`,
    product.brand || "Raphaaa",
    "Shop now on Raphaaa",
  ].join(" · ");
  const image = previewImage(product);
  const selfUrl = `${shortBase(req)}/s/${code}`;

  res.set("Content-Type", "text/html; charset=utf-8");
  res.set("Cache-Control", "public, max-age=600");
  return res.send(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<meta property="og:site_name" content="Raphaaa" />
<meta property="og:type" content="product" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${esc(image)}" />
<meta property="og:image:secure_url" content="${esc(image)}" />
<meta property="og:image:type" content="image/jpeg" />
<meta property="og:image:width" content="600" />
<meta property="og:image:height" content="600" />
<meta property="og:url" content="${esc(selfUrl)}" />
<meta property="product:price:amount" content="${esc(price)}" />
<meta property="product:price:currency" content="INR" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${esc(image)}" />
<link rel="canonical" href="${esc(target.toString())}" />
</head><body>
<a href="${esc(target.toString())}">${esc(title)}</a>
</body></html>`);
});

module.exports = { shareApiRoutes: api, shortLinkRoutes: open };
