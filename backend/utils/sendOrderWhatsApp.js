const axios = require("axios");
const { checkDeliveryServiceability } = require("./shiprocket");
const { invoiceToken } = require("./invoiceLink");

/**
 * Sends the "order confirmed" WhatsApp message through an AiSensy API campaign.
 *
 * Env:
 *   AISENSY_API_KEY                 — same key used for OTP
 *   AISENSY_ORDER_CAMPAIGN_NAME     — API campaign linked to the order template
 *   ORDER_ESTIMATED_DELIVERY_DAYS   — optional, default 7
 *   WHATSAPP_DEFAULT_COUNTRY_CODE   — optional, default 91
 *
 * Template variables, in this exact order (must match the approved template):
 *   {{1}} customer first name
 *   {{2}} product name(s) — headline
 *   {{3}} product name(s) — details
 *   {{4}} total quantity
 *   {{5}} order ID
 *   {{6}} delivery address
 *   {{7}} payment method (Cash on Delivery / Online Payment)
 *   {{8}} total amount (₹799)
 *   {{9}} estimated delivery date
 * Buttons: [0] Download Invoice (signed link), [1] Track Order (/track/:id)
 * Optional IMAGE header: AISENSY_ORDER_WITH_IMAGE=true sends the product photo.
 *
 * {{9}} comes from Shiprocket's serviceability API (pickup → delivery pincode);
 * falls back to order date + ORDER_ESTIMATED_DELIVERY_DAYS if Shiprocket fails.
 *
 * Never throws: an order must not fail because WhatsApp did.
 */
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const formatDeliveryDate = (from = new Date(), days = Number(process.env.ORDER_ESTIMATED_DELIVERY_DAYS || 7)) => {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return formatDate(d);
};

const formatDate = (d) => {
  const month = d.toLocaleString("en-IN", { month: "long", timeZone: "Asia/Kolkata" });
  return `${ordinal(d.getDate())} ${month}`;
};

// Estimated delivery from Shiprocket; never throws.
const getEstimatedDelivery = async (order) => {
  const fallback = formatDeliveryDate(order.createdAt || new Date());
  try {
    const pin = String(order?.shippingAddress?.postalCode || "").trim();
    if (!/^\d{6}$/.test(pin)) return fallback;
    const isCod = /cash|cod/i.test(String(order.paymentMethod || ""));
    const sr = await checkDeliveryServiceability({ deliveryPostcode: pin, cod: isCod ? 1 : 0 });
    if (!sr?.serviceable) return fallback;
    if (sr.estimatedDate) {
      const d = new Date(sr.estimatedDate);
      return Number.isNaN(d.getTime()) ? String(sr.estimatedDate) : formatDate(d);
    }
    const days = Number(sr.estimatedDays);
    if (Number.isFinite(days) && days > 0) return formatDeliveryDate(new Date(), days);
    return fallback;
  } catch (err) {
    console.warn("[Order WhatsApp] Shiprocket ETA failed, using fallback:", err.response?.data?.message || err.message);
    return fallback;
  }
};

const clean = (v, max = 200) =>
  // WhatsApp template params may not contain newlines/tabs or 4+ spaces.
  String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max) || "-";

const sendOrderWhatsApp = async (order, customerName) => {
  try {
    const apiKey = process.env.AISENSY_API_KEY;
    const campaignName = process.env.AISENSY_ORDER_CAMPAIGN_NAME;
    if (!apiKey || !campaignName) {
      console.warn("[Order WhatsApp] AISENSY_API_KEY / AISENSY_ORDER_CAMPAIGN_NAME not set — skipped");
      return;
    }

    const phone = order?.shippingAddress?.phone;
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length < 10) return;
    const countryCode = process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "91";
    const destination = digits.length === 10 ? `${countryCode}${digits}` : digits;

    const items = order.orderItems || [];
    const names = items.map((it) => it.name).filter(Boolean);
    const productText =
      names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
    const quantity = items.reduce((n, it) => n + Number(it.quantity || 0), 0);
    const addr = order.shippingAddress || {};
    const address = [addr.address, addr.city, addr.postalCode].filter(Boolean).join(", ");
    const firstName = String(customerName || "").trim().split(/\s+/)[0] || "there";

    const paymentLabel = /cash|cod/i.test(String(order.paymentMethod || ""))
      ? "Cash on Delivery"
      : order.paymentMethod === "Wallet" ? "Raphaaa Wallet" : "Online Payment";
    const totalAmount = `₹${Number(order.paymentMethod === "Wallet" ? order.walletApplied : order.totalPrice || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

    // Image header (AISENSY_ORDER_WITH_IMAGE=true). WhatsApp needs a public
    // https JPG/PNG; fall back to a default image if the product has none.
    const withImage = String(process.env.AISENSY_ORDER_WITH_IMAGE).toLowerCase() === "true";
    const rawImage = items.find((it) => /^https:\/\//i.test(String(it.image || "")))?.image;
    // Cloudinary may serve WebP, which WhatsApp rejects — force JPG, max 1000px.
    const toJpg = (u) =>
      /res\.cloudinary\.com\/.+\/upload\//.test(u) ? u.replace("/upload/", "/upload/f_jpg,q_auto,w_1000/") : u;
    const imageUrl = toJpg(rawImage || process.env.AISENSY_ORDER_DEFAULT_IMAGE || "");

    const templateParams = [
      clean(firstName, 60), //                       {{1}}
      clean(productText), //                         {{2}} headline
      clean(productText), //                         {{3}} Product
      clean(quantity || 1), //                       {{4}} Quantity
      clean(`#${order.orderId || order._id}`), //    {{5}} Order ID
      clean(address), //                             {{6}} Delivery Address
      clean(paymentLabel), //                        {{7}} Payment Method
      clean(totalAmount), //                         {{8}} Total Amount
      clean(await getEstimatedDelivery(order)), //   {{9}} Estimated Delivery
    ];

    // Two dynamic URL buttons. In the template:
    //   button 0 "Download Invoice" → <BACKEND>/api/orders/public-invoice/{{1}}
    //   button 1 "Track Order"      → <FRONTEND>/track/{{1}}
    const withButtons = String(process.env.AISENSY_ORDER_WITH_BUTTONS ?? "true").toLowerCase() === "true";
    const buttons = withButtons
      ? [
          { type: "button", sub_type: "url", index: 0, parameters: [{ type: "text", text: invoiceToken(order._id) }] },
          { type: "button", sub_type: "url", index: 1, parameters: [{ type: "text", text: String(order._id) }] },
        ]
      : undefined;

    await axios.post(
      "https://backend.aisensy.com/campaign/t1/api/v2",
      {
        apiKey,
        campaignName,
        destination,
        userName: clean(firstName, 60),
        templateParams,
        ...(buttons ? { buttons } : {}),
        // Template with an IMAGE header: send the first product's photo.
        ...(withImage && imageUrl ? { media: { url: imageUrl, filename: "product.jpg" } } : {}),
      },
      { headers: { "Content-Type": "application/json" }, timeout: 10000 }
    );
  } catch (err) {
    console.error("[Order WhatsApp] AiSensy send failed:", err.response?.data || err.message);
  }
};

module.exports = sendOrderWhatsApp;
// Shared with sendOrderStatusWhatsApp.js
module.exports.helpers = { clean, formatDate, getEstimatedDelivery };
