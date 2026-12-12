// routes/suggestionRoutes.js
const express = require("express");
const router = express.Router();
const Product = require("../models/Product");
const { analyseSearch, termsFilter } = require("../utils/searchAssist");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// @route   GET /api/suggestions?search=term
// @desc    Get product name suggestions by search term
// @access  Public
router.get("/", async (req, res) => {
  try {
    const search = String(req.query.search || "").trim().slice(0, 100);
    if (!search) {
      return res.status(400).json({ message: "Search query is required" });
    }

    let suggestions = await Product.find({
      isPublished: true,
      name: { $regex: escapeRegex(search), $options: "i" },
    }).select("name _id images").limit(10);

    // Typo or synonym ("shig", "tee", "frock") — suggest the closest catalogue match.
    if (!suggestions.length) {
      const { terms } = await analyseSearch(search);
      if (terms.length) {
        suggestions = await Product.find({ isPublished: true, ...termsFilter(terms) })
          .select("name _id images")
          .limit(10);
      }
    }

    res.json(suggestions);
  } catch (err) {
    console.error("🔴 Error in /api/suggestions:", err);
    res.status(500).json({ message: "Failed to fetch suggestions" });
  }
});

module.exports = router;
