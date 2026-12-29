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

// reviewController.js
exports.getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params;

    const reviews = await Review.find({ product: productId })
      .populate("user", "name") // get user's name
      .sort({ createdAt: -1 });

    res.status(200).json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
};


// "Anirban Das" -> "Anirban D.": the home page is public, so no full names.
const shortName = (name) => {
  const [first, ...rest] = String(name || "").trim().split(/\s+/);
  const last = rest.at(-1);
  return first ? (last ? `${first} ${last[0].toUpperCase()}.` : first) : "Customer";
};

// Newest reviews for the home page, only from customers who really received
// the product (a review itself can be sent by any logged-in user).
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
    const orders = withUser.length
      ? await Order.find({
          user: { $in: withUser.map((r) => r.user._id) },
          "orderItems.productId": { $in: withUser.map((r) => r.product) },
          $or: [{ isDelivered: true }, { status: "Delivered" }],
        })
          .select("user orderItems.productId")
          .lean()
      : [];
    const bought = new Set(orders.flatMap((o) => o.orderItems.map((i) => `${o.user}:${i.productId}`)));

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
