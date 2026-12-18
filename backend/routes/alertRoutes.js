const express = require("express");
const ProductAlert = require("../models/ProductAlert");
const Product = require("../models/Product");
const { protect, optionalAuth } = require("../middleware/authMiddleware");
const { sendNotifyConfirmWhatsApp } = require("../utils/sendStockWhatsApp");

const router = express.Router();

const isEmail = (s) => /.+@.+\..+/.test(String(s || "").trim());

// @route POST /api/alerts/subscribe
// @desc Subscribe to back-in-stock or price-drop alert for a SKU
// @access Public (email-based); links can later be upgraded to user-based
router.post("/subscribe", optionalAuth, async (req, res) => {
  try {
    const { type, productId, sku, targetPrice } = req.body || {};
    // WhatsApp number: body first, else the logged-in user's login mobile
    const phone = String(req.body?.phone || req.user?.mobile || "").replace(/\D/g, "").slice(-10);
    const realEmail = isEmail(req.body?.email) ? String(req.body.email).trim().toLowerCase() : "";
    const email = realEmail || (phone.length === 10 ? `wa:${phone}` : "");
    const name = String(req.body?.name || req.user?.name || "").trim();
    if (!["back_in_stock", "price_drop"].includes(type)) {
      return res.status(400).json({ message: "Invalid type" });
    }
    if (!productId) return res.status(400).json({ message: "productId required" });
    if (!email) return res.status(400).json({ message: "A WhatsApp number or email is required" });

    const product = await Product.findById(productId).select("_id name sku isPublished price discountPrice colorVariants images");
    if (!product || !product.isPublished) return res.status(404).json({ message: "Product not found" });

    const doc = await ProductAlert.findOneAndUpdate(
      { type, productId, sku: String(sku || "").trim(), email },
      {
        $set: {
          isActive: true,
          triggeredAt: null,
          targetPrice: type === "price_drop" ? Number(targetPrice || 0) : null,
          ...(phone.length === 10 ? { phone } : {}),
          ...(name ? { name } : {}),
          ...(req.user?._id ? { user: req.user._id } : {}),
        },
      },
      { upsert: true, new: true }
    );

    // "We'll notify you" WhatsApp confirmation (fire-and-forget)
    let whatsapp = false;
    if (type === "back_in_stock" && phone.length === 10) {
      whatsapp = await sendNotifyConfirmWhatsApp({ phone, name, product, sku });
    }

    res.status(201).json({ success: true, alert: doc, whatsapp });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(200).json({ success: true, message: "Already subscribed" });
    }
    console.error("alert subscribe error:", err);
    res.status(500).json({ message: "Failed to subscribe" });
  }
});

// @route POST /api/alerts/unsubscribe
// @desc Disable an alert subscription
// @access Public
router.post("/unsubscribe", async (req, res) => {
  try {
    const { type, productId, sku, email } = req.body || {};
    if (!type || !productId || !email) return res.status(400).json({ message: "type, productId, email required" });

    await ProductAlert.updateOne(
      { type, productId, sku: String(sku || "").trim(), email: String(email).trim().toLowerCase() },
      { $set: { isActive: false } }
    );
    res.json({ success: true });
  } catch (err) {
    console.error("alert unsubscribe error:", err);
    res.status(500).json({ message: "Failed to unsubscribe" });
  }
});

// @route GET /api/alerts/my
// @desc List alerts for logged-in user (by email)
// @access Private
router.get("/my", protect, async (req, res) => {
  try {
    // Match by account, email, or WhatsApp-only key ("wa:<mobile>")
    const email = String(req.user.email || "").trim().toLowerCase();
    const mobile = String(req.user.mobile || "").replace(/\D/g, "").slice(-10);
    const or = [{ user: req.user._id }];
    if (email) or.push({ email });
    if (mobile.length === 10) or.push({ email: `wa:${mobile}` }, { phone: mobile });
    const filter = { isActive: true, triggeredAt: null, $or: or };
    if (req.query.productId) filter.productId = req.query.productId;
    const items = await ProductAlert.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json(items);
  } catch (err) {
    console.error("alert list error:", err);
    res.status(500).json({ message: "Failed to fetch alerts" });
  }
});

module.exports = router;

