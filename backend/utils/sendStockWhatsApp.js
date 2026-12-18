const axios = require("axios");

/**
 * WhatsApp stock-alert messages via AiSensy API campaigns.
 *
 * Env:
 *   AISENSY_API_KEY                   — same key as OTP / order messages
 *   AISENSY_NOTIFY_CAMPAIGN_NAME      — "we'll notify you" confirmation (sent on Notify Me)
 *   AISENSY_RESTOCK_CAMPAIGN_NAME     — "back in stock" alert (sent on restock)
 *   WHATSAPP_DEFAULT_COUNTRY_CODE     — optional, default 91
 *
 * Both templates use the SAME variables, in this order:
 *   {{1}} customer first name
 *   {{2}} product name
 *   {{3}} size
 *   {{4}} colour
 *   {{5}} price (₹799)
 * Header: IMAGE (product photo).
 * Button (optional): set AISENSY_STOCK_WITH_BUTTON=true ONLY if the template has a
 *   dynamic URL button  https://www.raphaaa.com/{{1}}  → we pass "product/<slug>/p/<sku>".
 *   With no button / a static-URL button, leave it unset (AiSensy rejects button params).
 *
 * Never throws — a subscription or stock update must not fail because WhatsApp did.
 */

const clean = (v, max = 200) =>
  String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max) || "-";

const toDestination = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const cc = process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "91";
  return digits.length === 10 ? `${cc}${digits}` : digits;
};

// Cloudinary may serve WebP, which WhatsApp rejects — force JPG.
const toJpg = (u) =>
  /res\.cloudinary\.com\/.+\/upload\//.test(u) ? u.replace("/upload/", "/upload/f_jpg,q_auto,w_1000/") : u;

/** Size / colour / image / price for the alert's SKU. */
const describeSku = (product, sku) => {
  const skuNorm = String(sku || "").trim().toLowerCase();
  let size = "";
  let colour = "";
  let image = "";
  for (const cv of product?.colorVariants || []) {
    const hit = (cv.sizes || []).find((s) => String(s?.sku || "").trim().toLowerCase() === skuNorm);
    if (hit) {
      size = hit.size || "";
      colour = cv.colorName || cv.color || "";
      image = cv.images?.[0]?.url || "";
      break;
    }
  }
  if (!image) image = product?.colorVariants?.[0]?.images?.[0]?.url || product?.images?.[0]?.url || "";
  const priceNum = Number(product?.discountPrice) > 0 ? product.discountPrice : product?.price;
  return {
    size: size || "-",
    // Hex codes aren't useful to a customer
    colour: /^#/.test(colour) ? "-" : colour || "-",
    image: /^https:\/\//i.test(image) ? toJpg(image) : "",
    price: `₹${Number(priceNum || 0).toLocaleString("en-IN")}`,
  };
};

// Same shape as the site's product links: /product/<slug>/p/<productId>
const productPath = (product) => {
  const slug = String(product?.name || "product").toLowerCase().trim().replace(/\s+/g, "-");
  return `product/${encodeURIComponent(slug)}/p/${product?._id}`;
};

/*
 * Per-template variable layout. Each template can differ, so the order is set
 * per campaign (comma list) — must match the approved template's {{1}}, {{2}}…
 *   name       customer first name        (Rahul)
 *   product    product name               (Oversized Black T-Shirt)
 *   size       size                       (L)
 *   colour     colour name                (Black)
 *   price      price WITH ₹               (₹799)   — template has  Price: {{n}}
 *   amount     price WITHOUT ₹            (799)    — template has  Price: ₹{{n}}
 *   availability                          (In Stock / Out of Stock)
 * Env overrides: AISENSY_NOTIFY_PARAMS, AISENSY_RESTOCK_PARAMS
 * Dynamic URL button: AISENSY_NOTIFY_WITH_BUTTON / AISENSY_RESTOCK_WITH_BUTTON = true
 */
const LAYOUT = {
  AISENSY_NOTIFY_CAMPAIGN_NAME: { params: "AISENSY_NOTIFY_PARAMS", def: "name,product,size,colour,price", button: "AISENSY_NOTIFY_WITH_BUTTON", availability: "Out of Stock" },
  // raphaaa_back_in_stock: Price: ₹{{5}}, "In Stock" is fixed text, and a dynamic
  // "Shop Now" button https://www.raphaaa.com/product/{{n}} → we send "<slug>/p/<sku>"
  AISENSY_RESTOCK_CAMPAIGN_NAME: { params: "AISENSY_RESTOCK_PARAMS", def: "name,product,size,colour,amount", button: "AISENSY_RESTOCK_WITH_BUTTON", buttonDefault: "true", buttonPrefix: "product/", availability: "In Stock" },
};

const send = async (campaignEnv, { phone, name, product, sku }) => {
  try {
    const apiKey = process.env.AISENSY_API_KEY;
    const campaignName = process.env[campaignEnv];
    if (!apiKey || !campaignName) {
      console.warn(`[Stock WhatsApp] AISENSY_API_KEY / ${campaignEnv} not set — skipped`);
      return false;
    }
    const destination = toDestination(phone);
    if (!destination || !product) return false;

    const firstName = String(name || "").trim().split(/\s+/)[0] || "there";
    const d = describeSku(product, sku);
    const L = LAYOUT[campaignEnv];
    const withButton = String(process.env[L.button] || L.buttonDefault || process.env.AISENSY_STOCK_WITH_BUTTON || "false").toLowerCase() === "true";
    const values = {
      name: clean(firstName, 60),
      product: clean(product.name),
      size: clean(d.size, 20),
      colour: clean(d.colour, 40),
      price: clean(d.price, 20),
      amount: clean(d.price.replace(/^₹/, ""), 20),
      availability: L.availability,
      link: clean(productPath(product, sku).replace(/^product\//, ""), 200),
    };
    const keys = String(process.env[L.params] || L.def).split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
    const templateParams = keys.map((k) => values[k] ?? "-");
    const image = d.image || process.env.AISENSY_ORDER_DEFAULT_IMAGE || "";

    await axios.post(
      "https://backend.aisensy.com/campaign/t1/api/v2",
      {
        apiKey,
        campaignName,
        destination,
        userName: clean(firstName, 60),
        templateParams,
        // Only templates with a DYNAMIC URL button accept parameters
        ...(withButton
          ? { buttons: [{ type: "button", sub_type: "url", index: 0, parameters: [{ type: "text", text: productPath(product, sku).replace(new RegExp("^" + (L.buttonPrefix || "")), "") }] }] }
          : {}),
        ...(image ? { media: { url: image, filename: "product.jpg" } } : {}),
      },
      { headers: { "Content-Type": "application/json" }, timeout: 10000 }
    );
    return true;
  } catch (err) {
    console.error(`[Stock WhatsApp] ${campaignEnv} send failed:`, err.response?.data || err.message,
      "— check the variable count/order (AISENSY_*_PARAMS) and button setting against the approved template");
    return false;
  }
};

/** Sent right after the customer taps Notify Me. */
const sendNotifyConfirmWhatsApp = (args) => send("AISENSY_NOTIFY_CAMPAIGN_NAME", args);
/** Sent when the requested size is back in stock. */
const sendBackInStockWhatsApp = (args) => send("AISENSY_RESTOCK_CAMPAIGN_NAME", args);

module.exports = { sendNotifyConfirmWhatsApp, sendBackInStockWhatsApp };
