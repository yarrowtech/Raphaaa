const axios = require("axios");
const mongoose = require("mongoose");
const { invoiceToken } = require("./invoiceLink");
const { helpers } = require("./sendOrderWhatsApp");

const { clean, formatDate, getEstimatedDelivery } = helpers;

/**
 * "Order shipped" and "Order delivered" WhatsApp messages (AiSensy), built like
 * the order-confirmation template. Each is sent once per order, the first time
 * the status moves into that stage (triggered from the Order model's post-save).
 *
 * Env:
 *   AISENSY_API_KEY
 *   AISENSY_SHIPPED_CAMPAIGN_NAME     — API campaign for the shipped template
 *   AISENSY_DELIVERED_CAMPAIGN_NAME   — API campaign for the delivered template
 *   AISENSY_SHIPPED_WITH_BUTTONS      — default true  (button 0 = Track Order)
 *   AISENSY_DELIVERED_WITH_BUTTONS    — default true  (button 0 = Download Invoice, 1 = Track Order)
 *   AISENSY_STATUS_WITH_IMAGE         — default: same as AISENSY_ORDER_WITH_IMAGE
 *
 * SHIPPED template variables:
 *   {{1}} first name   {{2}} product (headline)   {{3}} product   {{4}} quantity
 *   {{5}} order ID     {{6}} delivery address     {{7}} courier   {{8}} tracking (AWB)
 *   {{9}} expected delivery date
 *
 * DELIVERED template variables:
 *   {{1}} first name   {{2}} product (headline)   {{3}} product   {{4}} quantity
 *   {{5}} order ID     {{6}} delivery address     {{7}} payment method
 *   {{8}} total amount {{9}} delivered on
 *
 * PACKED, OUT FOR DELIVERY and DELIVERY PROBLEM (sent from the fulfillment panel): nothing is
 * sent until the name of an approved API campaign is set. For each of PACKED, OUT_FOR_DELIVERY
 * and EXCEPTION:
 *   AISENSY_<X>_CAMPAIGN_NAME   the API campaign
 *   AISENSY_<X>_PARAMS          what the template's {{1}}, {{2}}… are, comma separated, from:
 *                               name, product, quantity, order, address, courier, awb, link
 *                               (default: name,product,order)
 *   AISENSY_<X>_WITH_BUTTON     true when the template has a Track Order button
 *
 * Never throws.
 */
const SHIPPED_STATUSES = new Set(["Shipped", "Transfer", "Picked Up", "In Transit", "Out For Delivery"]);

const truthy = (v, dflt) => String(v ?? dflt).toLowerCase() === "true";

const buildCommon = async (order) => {
  const phone = order?.shippingAddress?.phone;
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const countryCode = process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "91";
  const destination = digits.length === 10 ? `${countryCode}${digits}` : digits;

  let customerName = order.guestName || "";
  if (!customerName && order.user) {
    try {
      const u = order.user?.name
        ? order.user
        : await mongoose.model("User").findById(order.user).select("name").lean();
      customerName = u?.name || "";
    } catch {
      /* ignore */
    }
  }
  const firstName = String(customerName || order.shippingAddress?.name || "").trim().split(/\s+/)[0] || "there";

  const items = order.orderItems || [];
  const names = items.map((it) => it.name).filter(Boolean);
  const productText =
    names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
  const quantity = items.reduce((n, it) => n + Number(it.quantity || 0), 0);
  const addr = order.shippingAddress || {};
  const address = [addr.address, addr.city, addr.postalCode].filter(Boolean).join(", ");

  const rawImage = items.find((it) => /^https:\/\//i.test(String(it.image || "")))?.image;
  const toJpg = (u) =>
    /res\.cloudinary\.com\/.+\/upload\//.test(u) ? u.replace("/upload/", "/upload/f_jpg,q_auto,w_1000/") : u;
  const imageUrl = toJpg(rawImage || process.env.AISENSY_ORDER_DEFAULT_IMAGE || "");

  return { destination, firstName, productText, quantity, address, imageUrl };
};

const post = async ({ campaignName, destination, firstName, templateParams, buttons, imageUrl }) => {
  const withImage = truthy(process.env.AISENSY_STATUS_WITH_IMAGE, process.env.AISENSY_ORDER_WITH_IMAGE);
  await axios.post(
    "https://backend.aisensy.com/campaign/t1/api/v2",
    {
      apiKey: process.env.AISENSY_API_KEY,
      campaignName,
      destination,
      userName: clean(firstName, 60),
      templateParams,
      ...(buttons ? { buttons } : {}),
      ...(withImage && imageUrl ? { media: { url: imageUrl, filename: "product.jpg" } } : {}),
    },
    { headers: { "Content-Type": "application/json" }, timeout: 10000 }
  );
};

const urlButton = (index, text) => ({
  type: "button",
  sub_type: "url",
  index,
  parameters: [{ type: "text", text: String(text) }],
});

const sendShippedWhatsApp = async (order) => {
  const campaignName = process.env.AISENSY_SHIPPED_CAMPAIGN_NAME;
  if (!process.env.AISENSY_API_KEY || !campaignName) {
    console.warn("[Status WhatsApp] AISENSY_SHIPPED_CAMPAIGN_NAME not set — skipped");
    return false;
  }
  const c = await buildCommon(order);
  if (!c) return false;
  const sr = order.shiprocket || {};
  const templateParams = [
    clean(c.firstName, 60), //                     {{1}}
    clean(c.productText), //                       {{2}}
    clean(c.productText), //                       {{3}}
    clean(c.quantity || 1), //                     {{4}}
    clean(`#${order.orderId || order._id}`), //    {{5}}
    clean(c.address), //                           {{6}}
    clean(sr.courierName || "Our courier partner"), // {{7}}
    clean(sr.awbCode || "Will be shared soon"), // {{8}}
    clean(await getEstimatedDelivery(order)), //   {{9}}
  ];
  const buttons = truthy(process.env.AISENSY_SHIPPED_WITH_BUTTONS, "true")
    ? [urlButton(0, order._id)] // Track Order → <FRONTEND>/track/{{1}}
    : undefined;
  await post({ campaignName, templateParams, buttons, ...c });
  return true;
};

const sendDeliveredWhatsApp = async (order) => {
  const campaignName = process.env.AISENSY_DELIVERED_CAMPAIGN_NAME;
  if (!process.env.AISENSY_API_KEY || !campaignName) {
    console.warn("[Status WhatsApp] AISENSY_DELIVERED_CAMPAIGN_NAME not set — skipped");
    return false;
  }
  const c = await buildCommon(order);
  if (!c) return false;
  const paymentLabel = /cash|cod/i.test(String(order.paymentMethod || "")) ? "Cash on Delivery" : order.paymentMethod === "Wallet" ? "Raphaaa Wallet" : "Online Payment";
  const totalAmount = `₹${Number(order.totalPrice || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const templateParams = [
    clean(c.firstName, 60), //                     {{1}}
    clean(c.productText), //                       {{2}}
    clean(c.productText), //                       {{3}}
    clean(c.quantity || 1), //                     {{4}}
    clean(`#${order.orderId || order._id}`), //    {{5}}
    clean(c.address), //                           {{6}}
    clean(paymentLabel), //                        {{7}}
    clean(totalAmount), //                         {{8}}
    clean(formatDate(new Date(order.deliveredAt || Date.now()))), // {{9}}
  ];
  const buttons = truthy(process.env.AISENSY_DELIVERED_WITH_BUTTONS, "true")
    ? [urlButton(0, invoiceToken(order._id)), urlButton(1, order._id)] // Invoice, Track/Order
    : undefined;
  await post({ campaignName, templateParams, buttons, ...c });
  return true;
};

// Atomically claim the "sent" flag so two saves can't send the same message twice.
const claim = async (order, key) => {
  const Order = mongoose.model("Order");
  const res = await Order.updateOne(
    { _id: order._id, [`whatsappStatusSent.${key}`]: { $ne: true } },
    { $set: { [`whatsappStatusSent.${key}`]: true } }
  );
  return res.modifiedCount > 0;
};

const release = (order, key) =>
  mongoose.model("Order").updateOne({ _id: order._id }, { $set: { [`whatsappStatusSent.${key}`]: false } }).catch(() => {});

const notifyOrderStatusWhatsApp = async (order) => {
  try {
    const status = order?.status;
    let key = null;
    let send = null;
    if (status === "Delivered") {
      key = "delivered";
      send = sendDeliveredWhatsApp;
    } else if (SHIPPED_STATUSES.has(status)) {
      key = "shipped";
      send = sendShippedWhatsApp;
    }
    if (!key) return;
    if (!(await claim(order, key))) return; // already sent
    const sent = await send(order);
    if (!sent) await release(order, key); // not configured / no phone → allow a later retry
  } catch (err) {
    console.error("[Status WhatsApp] AiSensy send failed:", err.response?.data || err.message);
  }
};

const FULFILLMENT_MESSAGES = { packed: "PACKED", outForDelivery: "OUT_FOR_DELIVERY", exception: "EXCEPTION" };

/* "key" is packed, outForDelivery or exception. Each goes out once per order. */
const notifyFulfillmentWhatsApp = async (order, key) => {
  try {
    const env = `AISENSY_${FULFILLMENT_MESSAGES[key]}`;
    const campaignName = process.env[`${env}_CAMPAIGN_NAME`];
    if (!process.env.AISENSY_API_KEY || !campaignName) return;
    const c = await buildCommon(order);
    if (!c || !(await claim(order, key))) return;
    const values = {
      name: c.firstName, product: c.productText, quantity: c.quantity || 1, order: `#${order.orderId || order._id}`, address: c.address,
      courier: order.shiprocket?.courierName || "Our courier partner", awb: order.shiprocket?.awbCode || "-",
      link: `${process.env.FRONTEND_URL || "https://raphaaa.com"}/track/${order._id}`,
    };
    const templateParams = (process.env[`${env}_PARAMS`] || "name,product,order").split(",").map((p) => clean(values[p.trim()] ?? "-"));
    const buttons = truthy(process.env[`${env}_WITH_BUTTON`], "false") ? [urlButton(0, order._id)] : undefined;
    await post({ campaignName, templateParams, buttons, ...c });
  } catch (err) {
    console.error("[Fulfillment WhatsApp] AiSensy send failed:", err.response?.data || err.message);
  }
};

module.exports = { notifyFulfillmentWhatsApp, notifyOrderStatusWhatsApp, sendShippedWhatsApp, sendDeliveredWhatsApp };
