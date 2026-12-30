const Review = require("../models/Review");
const Product = require("../models/Product");
const Order = require("../models/Order");
const { getJson, setJson } = require("../utils/redisCache");
const cloudinary = require("../config/cloudinary");
const fs = require("fs");

exports.createReview = async (req, res) => {
  const { productId } = req.params;
  const { rating, comment } = req.body;

  try {
    const existingReview = await Review.findOne({
      product: productId,
      user: req.user._id,
    });

    if (existingReview) {
      return res.status(400).json({ message: "You already reviewed this product." });
    }

    let imageUrls = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const result = await cloudinary.uploader.upload(file.path, {
          folder: "reviews",
          transformation: [{ width: 500, crop: "scale" }],
        });
        imageUrls.push(result.secure_url);
        fs.unlinkSync(file.path); // Delete local file
      }
    }

    const review = new Review({
      product: productId,
      user: req.user._id,
      rating: Number(rating),
      comment,
      image: imageUrls,
    });

    await review.save();

    // Update product stats
    const reviews = await Review.find({ product: productId });
    const avgRating =
      reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length;

    await Product.findByIdAndUpdate(productId, {
      rating: avgRating,
      numReviews: reviews.length,
    });

    res.status(201).json({ message: "Review added successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error submitting review" });
  }
};

// "user:product" for every reviewed product the reviewer really received
// (a review itself can be sent by any logged-in user).
const deliveredPurchases = async (reviews) => {
  if (!reviews.length) return new Set();
  const orders = await Order.find({
    user: { $in: reviews.map((r) => r.user._id) },
    "orderItems.productId": { $in: reviews.map((r) => r.product) },
    $or: [{ isDelivered: true }, { status: "Delivered" }],
  })
    .select("user orderItems.productId")
    .lean();
  return new Set(orders.flatMap((o) => o.orderItems.map((i) => `${o.user}:${i.productId}`)));
};

exports.getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params;

    const reviews = await Review.find({ product: productId })
      .populate("user", "name photo")
      .sort({ createdAt: -1 })
      .lean();
    const bought = await deliveredPurchases(reviews.filter((r) => r.user));
    const me = String(req.user?._id || "");

    res.status(200).json(
      reviews.map(({ helpful = [], ...r }) => ({
        ...r,
        isVerifiedPurchase: Boolean(r.user && bought.has(`${r.user._id}:${r.product}`)),
        helpfulCount: helpful.length,
        helpfulByMe: Boolean(me) && helpful.some((id) => String(id) === me),
      }))
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
};

// Mark a review as helpful, or take the mark back.
exports.toggleHelpful = async (req, res) => {
  try {
    const { reviewId } = req.params;
    if (!/^[a-f\d]{24}$/i.test(reviewId)) return res.status(400).json({ message: "Invalid review id" });
    const me = req.user._id;

    let helpfulByMe = false;
    let review = await Review.findOneAndUpdate({ _id: reviewId, helpful: me }, { $pull: { helpful: me } }, { new: true });
    if (!review) {
      helpfulByMe = true;
      review = await Review.findByIdAndUpdate(reviewId, { $addToSet: { helpful: me } }, { new: true });
    }
    if (!review) return res.status(404).json({ message: "Review not found" });
    res.json({ helpfulCount: review.helpful.length, helpfulByMe });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Could not save your vote" });
  }
};

// "Anirban Das" -> "Anirban D.": the home page is public, so no full names.
const shortName = (name) => {
  const [first, ...rest] = String(name || "").trim().split(/\s+/);
  const last = rest.at(-1);
  return first ? (last ? `${first} ${last[0].toUpperCase()}.` : first) : "Customer";
};

// Newest reviews for the home page, only from customers who really received the product.
exports.getLatestReviews = async (req, res) => {
  try {
    const cached = await getJson("reviews", "latest");
    if (cached) return res.json(cached);

    const reviews = await Review.find({ comment: /\S/ })
      .sort({ createdAt: -1 })
      .limit(60)
      .populate("user", "name photo")
      .lean();
    const withUser = reviews.filter((r) => r.user);
    const bought = await deliveredPurchases(withUser);

    const latest = withUser
      .filter((r) => bought.has(`${r.user._id}:${r.product}`))
      .slice(0, 10)
      .map((r) => ({
        _id: r._id,
        name: shortName(r.user.name),
        photo: r.user.photo || "",
        rating: r.rating,
        comment: r.comment,
      }));
    await setJson("reviews", "latest", latest, 300);
    res.json(latest);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
};

exports.getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ user: req.user._id }).populate("product", "name");
    res.json(reviews);
  } catch (err) {
    res.status(500).json({ message: "Error fetching your reviews" });
  }
};
