// routes/wishlistRoutes.js
const express = require("express");
const { logEvent } = require("../utils/logEvent");
const router = express.Router();
const Wishlist = require("../models/Wishlist");
const Product = require("../models/Product");
const { protect } = require("../middleware/authMiddleware");

// Get wishlist for current users
router.get("/", protect, async (req, res) => {
  try {
    const wishlist = await Wishlist.findOne({ user: req.user._id }).populate("products");
    const choices = new Map((wishlist?.choices || []).map((c) => [String(c.product), { color: c.color, size: c.size }]));
    res.json((wishlist?.products || []).map((p) => ({ ...p.toJSON(), wishlisted: choices.get(String(p._id)) || null })));
  } catch (err) {
    res.status(500).json({ error: "Failed to load wishlist" });
  }
});

// Add product to wishlist
router.post("/add/:productId", protect, async (req, res) => {
  try {
    const { productId } = req.params;
    let wishlist = await Wishlist.findOne({ user: req.user._id });

    if (!wishlist) {
      wishlist = new Wishlist({ user: req.user._id, products: [productId] });
    } else if (!wishlist.products.includes(productId)) {
      wishlist.products.push(productId);
    }

    const text = (v) => (typeof v === "string" ? v.trim().slice(0, 60) : "");
    const color = text(req.body?.color);
    const size = text(req.body?.size);
    if (color || size) {
      wishlist.choices = wishlist.choices.filter((c) => String(c.product) !== productId);
      wishlist.choices.push({ product: productId, color, size });
    }

    await wishlist.save();
    logEvent({ type: "wishlist_add", user: req.user, product: productId });
    res.status(200).json({ message: "Product added to wishlist" });
  } catch (err) {
    res.status(500).json({ error: "Failed to add product to wishlist" });
  }
});

// Remove product from wishlist
router.delete("/remove/:productId", protect, async (req, res) => {
  try {
    const { productId } = req.params;
    const wishlist = await Wishlist.findOne({ user: req.user._id });

    if (!wishlist) return res.status(404).json({ error: "Wishlist not found" });

    wishlist.products = wishlist.products.filter(
      (id) => id.toString() !== productId
    );
    wishlist.choices = wishlist.choices.filter((c) => String(c.product) !== productId);
    await wishlist.save();
    logEvent({ type: "wishlist_remove", user: req.user, product: productId });

    res.status(200).json({ message: "Product removed from wishlist" });
  } catch (err) {
    res.status(500).json({ error: "Failed to remove product" });
  }
});

module.exports = router;
