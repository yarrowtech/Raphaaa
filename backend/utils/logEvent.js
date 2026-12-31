const mongoose = require("mongoose");
const SiteEvent = require("../models/SiteEvent");

const STAFF_ROLES = new Set(["admin", "merchantise", "marketing", "delivery_boy", "fulfillment_executive"]);

/**
 * Record a server-side commerce event (add to cart, wishlist, …) for the
 * analytics reports. Fire-and-forget: never throws, never blocks the request.
 */
const logEvent = ({ type, user = null, visitorId = "", product = null, quantity = 0, value = 0 }) => {
  try {
    if (user && STAFF_ROLES.has(user.role)) return;
    const userId = user?._id || null;
    const vid = String(visitorId || userId || "").slice(0, 64);
    if (!vid) return;
    const productId = product && mongoose.isValidObjectId(product) ? product : null;
    SiteEvent.create({
      type,
      visitorId: vid,
      user: userId,
      path: "",
      product: productId,
      quantity: Number(quantity) || 0,
      value: Math.round(Number(value) || 0),
    }).catch((e) => console.error("logEvent failed:", e.message));
  } catch (e) {
    console.error("logEvent failed:", e.message);
  }
};

module.exports = { logEvent };
