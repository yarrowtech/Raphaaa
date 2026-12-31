const mongoose = require("mongoose");
const crypto = require("crypto");
const { fulfillment, shipment } = require("./fulfillmentFields");

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    size: String,
    color: String,
    quantity: {
      type: Number,
      required: true,
    },
    sku: {
      type: String, // ✅ Added SKU field
      // required: true,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      unique: true,
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    guestEmail: { type: String, default: null },
    guestName: { type: String, default: null },
    attribution: {
      source: { type: String, default: "direct" },
      referrer: { type: String, default: "" },
      landingPage: { type: String, default: "" },
      campaignId: { type: String, default: "" },
      campaignClickId: { type: String, default: "" },
      utmSource: { type: String, default: "" },
      utmMedium: { type: String, default: "" },
      utmCampaign: { type: String, default: "" },
      utmContent: { type: String, default: "" },
      utmTerm: { type: String, default: "" },
      capturedAt: { type: Date, default: null },
      customerName: { type: String, default: "" },
      customerEmail: { type: String, default: "" },
      customerPhone: { type: String, default: "" },
    },
    orderNote: { type: String, default: "" },
    orderItems: [orderItemSchema],
    shippingAddress: {
      address: { type: String, required: true },
      city: { type: String, required: true },
      postalCode: { type: String, required: true },
      country: { type: String, required: true },
      phone: { type: Number, required: true },
    },
    paymentMethod: {
      type: String,
      required: true,
    },
    totalPrice: {
      type: Number,
      required: true,
    },
    walletApplied: {
      type: Number,
      default: 0,
      min: 0,
    },
    couponSnapshot: {
      codes: [{ type: String, trim: true }],
      appliedOffers: [{ type: String, trim: true }],
      personalCouponApplied: { type: Boolean, default: false },
      personalCouponCode: { type: String, trim: true, default: "" },
      totalDiscount: { type: Number, default: 0, min: 0 },
    },
    isPaid: {
      type: Boolean,
      default: false,
    },
    paidAt: {
      type: Date,
    },
    isDelivered: {
      type: Boolean,
      default: false,
    },
    deliveredAt: {
      type: Date,
    },
    paymentStatus: {
      type: String,
      default: "pending",
    },
    paymentResult: {
      id: { type: String },
      status: { type: String },
      update_time: { type: Date },
      email_address: { type: String },
    },
    status: {
      type: String,
      enum: [
        "Processing",
        "Packed",
        "Transfer",
        "Pickup Scheduled",
        "Picked Up",
        "Shipped",
        "In Transit",
        "Out For Delivery",
        "Delivered",
        "RTO Initiated",
        "RTO Delivered",
        "Refunded",
        "Cancelled",
      ],
      default: "Processing",
    },
    shiprocket: {
      shipmentId: { type: Number },
      shiprocketOrderId: { type: Number },
      awbCode: { type: String },
      courierName: { type: String },
      trackingStatus: { type: String },
      trackingStatusCode: { type: Number },
      trackingUpdatedAt: { type: Date },
      channel: { type: String, default: "shiprocket" },
      lastSyncAt: { type: Date },
      rawTracking: { type: mongoose.Schema.Types.Mixed },
    },
    cancellation: {
      isCancelledByUser: { type: Boolean, default: false },
      reason: { type: String, default: "" },
      cancelledAt: { type: Date },
    },
    refundTimeline: {
      status: {
        type: String,
        enum: ["none", "initiated", "processed", "completed"],
        default: "none",
      },
      initiatedAt: { type: Date },
      processedAt: { type: Date },
      completedAt: { type: Date },
      expectedDate: { type: Date },
      note: { type: String, default: "" },
    },
    // Set on the free order that replaces an exchanged item.
    replacement: {
      returnRequest: { type: mongoose.Schema.Types.ObjectId, ref: "ReturnRequest" },
      originalOrder: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
      value: { type: Number }, // worth of the goods, for the courier
    },
    refundStartedAt: { type: Date }, // while the refund of a cancelled order is being sent
    // Saved tax invoice — number/date are assigned once and never change.
    invoice: {
      number: { type: String, unique: true, sparse: true },
      date: { type: Date },
      url: { type: String },
      publicId: { type: String },
    },
    // WhatsApp status messages already sent (each goes out once per order)
    whatsappStatusSent: {
      shipped: { type: Boolean, default: false },
      delivered: { type: Boolean, default: false },
      packed: { type: Boolean },
      outForDelivery: { type: Boolean },
      exception: { type: Boolean },
    },
    fulfillment, // written by the fulfillment panel only
    shipment,
    guestCheckoutKey: { type: String, unique: true, sparse: true },
    idempotencyKey: {
      type: String,
      index: true,
      sparse: true,
    },
  },
  { timestamps: true }
);
orderSchema.index({ "fulfillment.status": 1, "shipment.status": 1 }, { sparse: true });
orderSchema.pre("validate", async function (next) {
  if (!this.orderId) {
    let uniqueId = "";
    let exists = true;

    while (exists) {
      // Generate random 6-character alphanumeric ID
      uniqueId = crypto.randomBytes(3).toString("hex").toUpperCase(); // 6 characters

      // Check if it already exists
      const existingOrder = await mongoose.models.Order.findOne({ orderId: uniqueId });
      if (!existingOrder) exists = false;
    }

    this.orderId = uniqueId;
  }

  next();
});
// Shipped / Delivered WhatsApp — fires whichever route changes the status
// (admin panel, Shiprocket tracking sync, order routes). Only on a status change.
orderSchema.pre("save", function (next) {
  this.$locals.statusChanged = !this.isNew && this.isModified("status");
  next();
});
orderSchema.post("save", function (doc) {
  if (!doc.$locals?.statusChanged) return;
  // Lazy require avoids a circular import (the util requires models)
  const { notifyOrderStatusWhatsApp } = require("../utils/sendOrderStatusWhatsApp");
  notifyOrderStatusWhatsApp(doc).catch(() => {});
});

module.exports = mongoose.model("Order", orderSchema);


