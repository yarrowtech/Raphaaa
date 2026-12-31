const crypto = require("crypto");
const mongoose = require("mongoose");
const razorpay = require("../config/razorpay");
const CheckoutQr = require("../models/CheckoutQr");
const Payment = require("../models/payment");
const Order = require("../models/Order");
const Cart = require("../models/Cart");
const User = require("../models/User");
const { settleOnlineOrder } = require("./walletService");

const REUSE_MS = 30 * 60 * 1000;
// A scanned QR can still be paid for a while after the page is gone.
const WATCH_MS = 45 * 60 * 1000;
const STUCK_MS = 2 * 60 * 1000;

/* Checkout QR: Razorpay's own UPI QR, shown inside our checkout. `priceCheckout`,
   `buildOrder` and `verifyPayment` come from paymentRoutes, so a QR order is
   priced, stored and confirmed exactly like any other online order. */
module.exports = ({ priceCheckout, buildOrder, verifyPayment }) => {
  const present = (doc) => ({
    id: doc._id,
    status: doc.status === "processing" ? "open" : doc.status,
    orderId: doc.status === "paid" ? doc.orderId : undefined,
    ...(doc.status === "open" && { razorpayOrderId: doc.razorpayOrderId, key: doc.keyId, amount: doc.amount }),
  });

  /* The money has arrived: create the order, then run the normal confirmation. */
  const complete = async (doc, paymentId) => {
    const claimed = await CheckoutQr.findOneAndUpdate(
      {
        _id: doc._id,
        $or: [{ status: { $in: ["open", "closed"] } }, { status: "processing", claimedAt: { $lt: new Date(Date.now() - STUCK_MS) } }],
      },
      { status: "processing", claimedAt: new Date(), paymentId },
      { new: true }
    );
    if (!claimed) return CheckoutQr.findById(doc._id); // another request is on it

    const user = await User.findById(claimed.user).select("-password");
    const { razorpayOrderId } = claimed;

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
      await settleOnlineOrder(order);
      await order.save();
      await Payment.updateOne({ _id: record._id }, { razorpayPaymentId: paymentId, status: "captured", capturedAt: now });
      await Cart.updateOne({ user: user._id }, { $set: { products: [], totalPrice: 0 } });
    }
    return CheckoutQr.findByIdAndUpdate(claimed._id, { status: "paid", orderId: order._id }, { new: true });
  };

  /* Bring our copy up to date with Razorpay. */
  const refresh = async (doc) => {
    if (doc.status === "paid") return doc;
    await CheckoutQr.updateOne({ _id: doc._id }, { checkedAt: new Date() });
    const { items = [] } = await razorpay.orders.fetchPayments(doc.razorpayOrderId);
    const payment = items.find((p) => p.status === "captured") || items.find((p) => p.status === "authorized");
    return payment ? complete(doc, payment.id) : doc;
  };

  /* Stop offering this QR. It is still watched, in case it was already scanned. */
  const close = async (doc) => {
    const now = await refresh(doc);
    if (now.status !== "open") return now;
    return (await CheckoutQr.findOneAndUpdate({ _id: doc._id, status: "open" }, { status: "closed" }, { new: true })) || CheckoutQr.findById(doc._id);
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

    // One live QR per customer: reuse a matching one, close the rest.
    const keyId = process.env.RAZORPAY_KEY_ID;
    let reusable = null;
    for (const old of await CheckoutQr.find({ user: user._id, keyId, status: { $in: ["open", "processing"] } }).sort({ createdAt: -1 })) {
      const fresh = !reusable && old.fingerprint === fingerprint && Date.now() - old.createdAt < REUSE_MS;
      const now = fresh ? await refresh(old) : await close(old);
      if (now.status === "paid" || now.status === "processing") return present(now);
      if (fresh && now.status === "open") reusable = now;
    }
    if (reusable) {
      await CheckoutQr.updateOne({ _id: reusable._id }, { seenAt: new Date() });
      return present(reusable);
    }

    const order = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: `qr_${Date.now()}`,
      notes: { user_id: String(user._id), source: "checkout_qr" },
    });
    return present(await CheckoutQr.create({ user: user._id, razorpayOrderId: order.id, keyId, amount, fingerprint, details, pricing }));
  };

  /* Customers may pay and close the page, so also check without them. */
  const reconcile = async () => {
    const now = Date.now();
    const docs = await CheckoutQr.find({
      keyId: process.env.RAZORPAY_KEY_ID,
      status: { $ne: "paid" },
      seenAt: { $gt: new Date(now - WATCH_MS) },
    }).sort({ checkedAt: 1 }).limit(200);
    // Check less often as time passes, to stay within Razorpay's rate limit.
    const due = docs.filter((d) => now - d.checkedAt > Math.max(50 * 1000, (now - d.seenAt) / 4)).slice(0, 20);
    for (const doc of due) {
      try { await refresh(doc); } catch (err) { console.error("QR payment check failed:", doc.razorpayOrderId, err?.error?.description || err.message); }
    }
  };

  const seen = (doc) => CheckoutQr.updateOne({ _id: doc._id }, { seenAt: new Date() });

  return { create, refresh, close, present, reconcile, seen };
};
