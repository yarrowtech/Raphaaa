const mongoose = require("mongoose");

/* A UPI QR shown at checkout. Our own order is only created once it is paid,
   so the checkout details and the agreed price are kept here until then. */
const checkoutQrSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    razorpayOrderId: { type: String, required: true, unique: true },
    keyId: { type: String, required: true }, // test and live keys can share a database
    amount: { type: Number, required: true }, // paise
    fingerprint: { type: String, required: true },
    details: { type: mongoose.Schema.Types.Mixed, required: true },
    pricing: { type: mongoose.Schema.Types.Mixed, required: true },
    status: { type: String, enum: ["open", "processing", "paid", "closed"], default: "open" },
    seenAt: { type: Date, default: Date.now, index: true }, // last time the page showed it
    checkedAt: { type: Date, default: Date.now },
    claimedAt: Date,
    paymentId: String,
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
  },
  { timestamps: true, minimize: false }
);
checkoutQrSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.models.CheckoutQr || mongoose.model("CheckoutQr", checkoutQrSchema);
