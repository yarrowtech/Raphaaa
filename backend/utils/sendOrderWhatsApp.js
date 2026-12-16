const axios = require("axios");
const { checkDeliveryServiceability } = require("./shiprocket");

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
 *   {{2}} product name(s)
 *   {{3}} total quantity
 *   {{4}} order ID
 *   {{5}} delivery address
 *   {{6}} estimated delivery date
 *   {{7}} short product name ("your new …")
 *   {{8}} brand name (AISENSY_ORDER_BRAND_NAME, default "RAPHAAA")
 *
 * {{6}} comes from Shiprocket's serviceability API (pickup → delivery pincode);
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

    const templateParams = [
      clean(firstName, 60),
      clean(productText),
      clean(quantity || 1),
      clean(`#${order.orderId || order._id}`),
      clean(address),
      clean(await getEstimatedDelivery(order)),
      clean(names.length === 1 ? names[0] : "Raphaaa outfits", 80),
      clean(process.env.AISENSY_ORDER_BRAND_NAME || "RAPHAAA", 60),
    ];

    await axios.post(
      "https://backend.aisensy.com/campaign/t1/api/v2",
      { apiKey, campaignName, destination, userName: clean(firstName, 60), templateParams },
      { headers: { "Content-Type": "application/json" }, timeout: 10000 }
    );
  } catch (err) {
    console.error("[Order WhatsApp] AiSensy send failed:", err.response?.data || err.message);
  }
};

module.exports = sendOrderWhatsApp;
