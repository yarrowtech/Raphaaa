const crypto = require("crypto");
const mongoose = require("mongoose");
const QRCode = require("qrcode");
const razorpay = require("../config/razorpay");
const QrPayment = require("../models/QrPayment");
const Payment = require("../models/payment");
const Order = require("../models/Order");
const Cart = require("../models/Cart");
const User = require("../models/User");

const VALID_MINUTES = 20; // Razorpay needs at least 15
const STUCK_MS = 2 * 60 * 1000;

/* Checkout QR: a Razorpay payment link shown as a QR code. `priceCheckout`,
   `buildOrder` and `verifyPayment` come from paymentRoutes, so a QR order is
   priced, stored and confirmed exactly like any other online order. */
module.exports = ({ priceCheckout, buildOrder, verifyPayment }) => {
  const present = async (doc) => ({
    id: doc._id,
    status: doc.status === "processing" ? "open" : doc.status,
    orderId: doc.status === "paid" ? doc.orderId : undefined,
    amount: doc.amount / 100,
    expiresAt: doc.expiresAt,
    ...(doc.status === "open" && { image: await QRCode.toDataURL(doc.url, { margin: 1, width: 280 }) }),
  });

  /* The money has arrived: create the order, then run the normal confirmation. */
  const complete = async (doc, paymentId) => {
    const claimed = await QrPayment.findOneAndUpdate(
      {
        _id: doc._id,
        $or: [{ status: { $in: ["open", "closed"] } }, { status: "processing", claimedAt: { $lt: new Date(Date.now() - STUCK_MS) } }],
      },
      { status: "processing", claimedAt: new Date(), paymentId },
      { new: true }
    );
    if (!claimed) return QrPayment.findById(doc._id); // another request is on it

    const user = await User.findById(claimed.user).select("-password");
    const paid = await razorpay.payments.fetch(paymentId);
    const razorpayOrderId = paid.order_id || claimed.linkId;

    let record = await Payment.findOne({ razorpayOrderId });
    if (!record) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const order = await buildOrder({ ...claimed.details, user, ...claimed.pricing, session });
          await order.save({ session });
          record = new Payment({ orderId: order._id, userId: user._id, razorpayOrderId, amount: claimed.amount / 100, currency: "INR", status: "created" });
          await record.save({ session });
        });
      } finally {
        await session.endSession();
      }
    }

    // Razorpay confirmed this payment to us directly, so sign it as its popup would.
    const razorpaySignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${paymentId}`)
      .digest("hex");
    const res = { headersSent: false, status() { return this; }, json() { this.headersSent = true; return this; } };
    await verifyPayment({ user, body: { razorpayPaymentId: paymentId, razorpayOrderId, razorpaySignature, orderId: String(record.orderId) } }, res);

    const order = await Order.findById(record.orderId);
    if (!order.isPaid) {
      // E.g. sold out while paying. The customer has paid, so never lose the order.
      console.error(`QR order ${order._id} is paid (${paymentId}) but could not be confirmed normally. Check its stock.`);
      const now = new Date();
      Object.assign(order, { isPaid: true, paidAt: now, paymentStatus: "paid", paymentResult: { id: paymentId, status: "captured", update_time: now, email_address: user.email } });
      await order.save();
      await Payment.updateOne({ _id: record._id }, { razorpayPaymentId: paymentId, status: "captured", capturedAt: now });
      await Cart.updateOne({ user: user._id }, { $set: { products: [], totalPrice: 0 } });
    }
    return QrPayment.findByIdAndUpdate(claimed._id, { status: "paid", orderId: order._id }, { new: true });
  };

  /* Bring our copy up to date with Razorpay. */
  const refresh = async (doc) => {
    if (doc.status === "paid" || doc.status === "closed") return doc;
    const link = await razorpay.paymentLink.fetch(doc.linkId);
    if (link.status === "paid") {
      const payment = (link.payments || []).find((p) => p.status === "captured") || link.payments?.[0];
      if (payment?.payment_id) return complete(doc, payment.payment_id);
    }
    if (doc.status === "open" && ["cancelled", "expired"].includes(link.status)) {
      return QrPayment.findOneAndUpdate({ _id: doc._id, status: "open" }, { status: "closed" }, { new: true }).then((d) => d || QrPayment.findById(doc._id));
    }
    return doc;
  };

  const close = async (doc) => {
    if (doc.status !== "open") return refresh(doc);
    try {
      await razorpay.paymentLink.cancel(doc.linkId);
    } catch {
      return refresh(doc); // already paid or expired
    }
    return QrPayment.findByIdAndUpdate(doc._id, { status: "closed" }, { new: true });
  };

  const create = async (user, body) => {
    const { orderItems, shippingAddress, couponCodes, walletRedeem, trackingInfo, orderNote } = body;
    const fail = (message) => { throw Object.assign(new Error(message), { status: 400 }); };
    if (!Array.isArray(orderItems) || !orderItems.length) fail("No order items provided");
    if (!shippingAddress?.address || !shippingAddress.city || !/^\d{6}$/.test(String(shippingAddress.postalCode || "").trim())) fail("A complete delivery address is required");

    const details = { orderItems, shippingAddress, couponCodes, trackingInfo, orderNote };
    const pricing = await priceCheckout({ orderItems, shippingAddress, couponCodes, walletRedeem, userId: user._id });
    const amount = Math.round(pricing.calculatedTotal * 100);
    if (amount < 100) fail("This order is too small for a QR payment");
    const fingerprint = crypto
      .createHash("sha256")
      .update(JSON.stringify([amount, orderItems.map((i) => [i.productId, i.size, i.color, i.sku, i.quantity]), shippingAddress, couponCodes, walletRedeem, orderNote]))
      .digest("hex");

    // One live QR per customer: reuse a matching one, cancel the rest.
    const keyId = process.env.RAZORPAY_KEY_ID;
    let reusable = null;
    for (const old of await QrPayment.find({ user: user._id, keyId, status: { $in: ["open", "processing"] } }).sort({ createdAt: -1 })) {
      const fresh = !reusable && old.fingerprint === fingerprint && old.expiresAt - Date.now() > 5 * 60 * 1000;
      const now = fresh ? await refresh(old) : await close(old);
      if (now.status === "paid" || now.status === "processing") return present(now);
      if (fresh && now.status === "open") reusable = now;
    }
    if (reusable) return present(reusable);

    const expiresAt = new Date(Date.now() + VALID_MINUTES * 60 * 1000);
    const phone = String(shippingAddress.phone || "").replace(/\D/g, "").slice(-10);
    const link = await razorpay.paymentLink.create({
      amount,
      currency: "INR",
      description: "Raphaaa order",
      customer: { name: [shippingAddress.firstName, shippingAddress.lastName].filter(Boolean).join(" ") || user.name, ...(phone && { contact: `+91${phone}` }) },
      notify: { sms: false, email: false },
      reminder_enable: false,
      expire_by: Math.floor(expiresAt / 1000),
      notes: { user_id: String(user._id), source: "checkout_qr" },
      options: { checkout: { name: "Raphaaa", method: { upi: "1", card: "0", netbanking: "0", wallet: "0" } } },
    });
    return present(await QrPayment.create({ user: user._id, linkId: link.id, url: link.short_url, keyId, amount, fingerprint, details, pricing, expiresAt }));
  };

  /* Customers may pay and close the page, so also check without them. */
  const reconcile = async () => {
    const docs = await QrPayment.find({
      keyId: process.env.RAZORPAY_KEY_ID,
      status: { $in: ["open", "processing"] },
      createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    }).limit(50);
    for (const doc of docs) {
      try { await refresh(doc); } catch (err) { console.error("QR payment check failed:", doc.linkId, err?.error?.description || err.message); }
    }
  };

  return { create, refresh, close, present, reconcile };
};
