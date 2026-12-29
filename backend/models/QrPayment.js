const mongoose = require("mongoose");

/* A QR shown at checkout. The order itself is only created once it is paid, so
   the checkout details and the agreed price are kept here until then. */
const qrPaymentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    linkId: { type: String, required: true, unique: true }, // Razorpay payment link
    url: { type: String, required: true },
    keyId: { type: String, required: true }, // test and live links can share a database
    amount: { type: Number, required: true }, // paise
    fingerprint: { type: String, required: true },
    details: { type: mongoose.Schema.Types.Mixed, required: true },
    pricing: { type: mongoose.Schema.Types.Mixed, required: true },
    status: { type: String, enum: ["open", "processing", "paid", "closed"], default: "open", index: true },
    claimedAt: Date,
    expiresAt: { type: Date, required: true },
    paymentId: String,
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
  },
  { timestamps: true, minimize: false }
);
qrPaymentSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.models.QrPayment || mongoose.model("QrPayment", qrPaymentSchema);
