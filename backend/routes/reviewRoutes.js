const express = require("express");
const router = express.Router();
const { protect, optionalAuth } = require("../middleware/authMiddleware");
const multer = require("multer");
const {
  createReview,
  getProductReviews,
  getMyReviews,
  getLatestReviews,
  toggleHelpful,
} = require("../controller/reviewController");

const upload = multer({ dest: "uploads/reviews/" }); // adjust destination as needed

router.post("/:productId", protect, upload.array("image", 5), createReview);
router.put("/:reviewId/helpful", protect, toggleHelpful);
router.get("/product/:productId", optionalAuth, getProductReviews);
router.get("/latest", getLatestReviews);
router.get("/my-reviews", protect, getMyReviews);

module.exports = router;
