const express = require("express");
const multer = require("multer");
const fs = require("fs");
const cloudinary = require("../config/cloudinary");
const HomeTheme = require("../models/HomeTheme");
const Offer = require("../models/offer");
const { protect, roleCheck } = require("../middleware/authMiddleware");

const router = express.Router();
const SECTION = "community";
const COLORS = { textColor: "#111111", buttonColor: "#38b6f1", buttonTextColor: "#111111" }; // name: default
const TEXTS = {
  barTitle: "Welcome Offer",
  barOffer: "Flat 10% OFF on your first order",
  barCode: "WELCOME10",
  barShipping: "Free Shipping on all orders",
  barPayment: "100% Secure Payment",
};
const MAX_TEXT = 60;

// Is this coupon usable today? The bar hides an offer whose code has ended.
const isLive = async (code) => {
  if (!code) return true;
  const now = new Date();
  return Boolean(await Offer.exists({
    couponCode: { $regex: `^${code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    isActive: { $ne: false },
    startDate: { $lte: now },
    endDate: { $gte: now },
  }));
};

const view = async (theme) => ({
  image: theme?.image || "",
  barEnabled: theme?.barEnabled !== false,
  ...Object.fromEntries(Object.entries(TEXTS).map(([name, fallback]) => [name, theme?.[name] ?? fallback])),
  barCodeLive: await isLive(theme?.barCode ?? TEXTS.barCode),
  ...Object.fromEntries(Object.entries(COLORS).map(([name, fallback]) => [name, theme?.[name] || fallback])),
});

const upload = multer({
  storage: multer.diskStorage({}),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error("Please upload a JPG, PNG or WebP image")),
});
const uploadImage = (req, res, next) =>
  upload.single("image")(req, res, (err) => {
    if (!err) return next();
    res.status(400).json({
      message: err.code === "LIMIT_FILE_SIZE" ? "Image is larger than 10MB. Please upload a smaller file." : err.message,
    });
  });

// @route GET /api/home-theme/community
// @desc Look of the bar above the navbar and of "Join the Raphaaa Community"
// @access Public
router.get("/community", async (req, res) => {
  try {
    res.json(await view(await HomeTheme.findOne({ section: SECTION }).lean()));
  } catch (err) {
    console.error("home theme read error:", err);
    res.status(500).json({ message: "Failed to load the theme" });
  }
});

// @route PUT /api/home-theme/community
// @desc Save it: `image` (file), `removeImage` ("true"), `textColor`, `buttonColor`, `buttonTextColor` (#rrggbb), `barEnabled`, bar texts
// @access Admin
router.put("/community", protect, roleCheck("admin", "merchantise"), uploadImage, async (req, res) => {
  try {
    const body = req.body || {};
    const changes = {};
    for (const name of Object.keys(COLORS)) {
      if (body[name] === undefined) continue;
      if (!/^#[0-9a-f]{6}$/i.test(body[name])) return res.status(400).json({ message: "Colors must look like #111111" });
      changes[name] = body[name].toLowerCase();
    }
    for (const name of Object.keys(TEXTS)) {
      if (body[name] === undefined) continue;
      const text = String(body[name]).trim();
      if (text.length > MAX_TEXT) return res.status(400).json({ message: `Texts can have up to ${MAX_TEXT} letters` });
      changes[name] = name === "barCode" ? text.toUpperCase() : text;
    }
    if (body.barEnabled !== undefined) changes.barEnabled = body.barEnabled === "true";
    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path, { folder: "raphaaa/theme", resource_type: "image" });
      changes.image = result.secure_url;
    } else if (body.removeImage === "true") {
      changes.image = "";
    }
    const theme = await HomeTheme.findOneAndUpdate({ section: SECTION }, { $set: changes }, { upsert: true, new: true, setDefaultsOnInsert: true });
    res.json(await view(theme));
  } catch (err) {
    console.error("home theme save error:", err);
    res.status(500).json({ message: "Failed to save the theme" });
  } finally {
    if (req.file) fs.promises.unlink(req.file.path).catch(() => {});
  }
});

module.exports = router;
