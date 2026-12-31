const express = require("express");
const multer = require("multer");
const fs = require("fs");
const mongoose = require("mongoose");
const cloudinary = require("../config/cloudinary");
const ReturnRequest = require("../models/ReturnRequest");
const Order = require("../models/Order");
const { protect, roleCheck } = require("../middleware/authMiddleware");
const { getTrackingByAwb, mapTrackingToLocalStatus } = require("../utils/shiprocket");
const returns = require("../services/returnService");

const router = express.Router();
const staff = roleCheck("admin", "merchantise", "marketing");
const adminOnly = roleCheck("admin"); // money

const photos = multer({
  dest: "uploads/returns/",
  limits: { files: 5, fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, done) => done(file.mimetype.startsWith("image/") ? null : returns.fail("Only photos can be added"), true),
}).array("evidence", 5);
const readPhotos = (req, res, next) =>
  photos(req, res, (err) => (err ? res.status(400).json({ message: err.code === "LIMIT_FILE_SIZE" ? "Each photo can be up to 8 MB" : err.message }) : next()));

const route = (action) => async (req, res) => {
  try {
    if (req.params.id && !mongoose.isValidObjectId(req.params.id)) throw returns.fail("Not found", 404);
    res.json(await action(req));
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error("Return request error:", error);
    res.status(status).json({ message: status === 500 ? "Something went wrong. Please try again." : error.message });
  }
};

const ownOrder = async (id, userId) => {
  const order = mongoose.isValidObjectId(id) && (await Order.findOne({ _id: id, user: userId }));
  if (!order) throw returns.fail("Order not found", 404);
  return order;
};
const withDetails = (query) =>
  query
    .populate("order", "orderId totalPrice walletApplied status createdAt deliveredAt paymentMethod shippingAddress")
    .populate("user", "name email mobile")
    .populate("replacementOrder", "orderId status")
    .select("-shiprocketReverse.rawResponse -shiprocketReverse.rawTracking");

/* ── Customer ──────────────────────────────────────────── */

// What can be returned or exchanged from an order
router.get("/eligibility/:id", protect, route(async (req) => returns.getEligibility(await ownOrder(req.params.id, req.user._id))));

// Ask for a return or an exchange. "items" and "refundAccount" are sent as JSON text.
router.post("/", protect, readPhotos, route(async (req) => {
  const files = req.files || [];
  try {
    const parse = (value) => { try { return JSON.parse(value || "null"); } catch { return null; } };
    const body = { ...req.body, items: parse(req.body.items), refundAccount: parse(req.body.refundAccount) };
    const order = await ownOrder(body.orderId, req.user._id);
    const doc = await returns.prepareRequest({ order, user: req.user, body, photoCount: files.length });
    const uploads = await Promise.all(files.map((file) => cloudinary.uploader.upload(file.path, { folder: "returns", transformation: [{ width: 1000, crop: "limit" }] })));
    doc.evidenceImages = uploads.map((u) => u.secure_url);
    return await returns.saveRequest(doc, order);
  } finally {
    files.forEach((file) => fs.unlink(file.path, () => {}));
  }
}));

router.get("/my", protect, route((req) =>
  ReturnRequest.find({ user: req.user._id })
    .select("-shiprocketReverse.rawResponse -shiprocketReverse.rawTracking -shiprocketReverse.syncError -timeline.by")
    .populate("order", "orderId totalPrice status createdAt")
    .populate("replacementOrder", "orderId status")
    .sort({ createdAt: -1 })
));

router.post("/:id/cancel", protect, route((req) => returns.cancelByCustomer(req.params.id, req.user._id)));

/* ── Admin ─────────────────────────────────────────────── */

router.get("/", protect, staff, route(async () => {
  await returns.syncReplacements();
  return withDetails(ReturnRequest.find({})).sort({ createdAt: -1 }).limit(500);
}));

// Cancelled orders that were paid and still wait for their refund
router.get("/cancelled-orders", protect, staff, route(() => returns.cancelledToRefund()));
router.post("/cancelled-orders/:id/refund", protect, adminOnly, route((req) => returns.refundCancelledOrder(req.params.id, req.body)));

const reply = (action) => route(async (req) => {
  await action(req);
  return withDetails(ReturnRequest.findById(req.params.id));
});
for (const action of Object.keys(returns.STEPS)) {
  router.post(`/:id/${action}`, protect, staff, reply((req) => returns.step(req.params.id, action, req.body, req.user._id)));
}
router.post("/:id/book-pickup", protect, staff, reply((req) => returns.bookPickup(req.params.id, req.user._id)));
router.post("/:id/replacement", protect, staff, reply((req) => returns.createReplacement(req.params.id, req.user._id)));
router.post("/:id/refund", protect, adminOnly, reply((req) => returns.refundRequest(req.params.id, req.body, req.user._id)));
router.post("/:id/sync-shiprocket", protect, staff, reply(async (req) => {
  const doc = await ReturnRequest.findById(req.params.id);
  if (!doc) throw returns.fail("Return request not found", 404);
  if (!doc.shiprocketReverse?.awbCode) throw returns.fail("This return has no tracking number yet");
  await syncPickup(doc).catch((err) => { throw returns.fail(`Shiprocket: ${err.response?.data?.message || err.message}`, 502); });
}));

/* ── Courier updates ───────────────────────────────────── */

const PICKUP_ORDER = ["approved", "pickup_scheduled", "picked_up", "in_transit_to_warehouse", "received_at_warehouse"];
const PICKUP_STATUS = {
  "Pickup Scheduled": "pickup_scheduled",
  "Picked Up": "picked_up",
  Shipped: "in_transit_to_warehouse",
  "In Transit": "in_transit_to_warehouse",
  "Out For Delivery": "in_transit_to_warehouse",
  Delivered: "received_at_warehouse",
};

const syncPickup = async (doc) => {
  const tracking = (await getTrackingByAwb(doc.shiprocketReverse.awbCode))?.tracking_data || {};
  const current = tracking.shipment_track?.[0]?.current_status || tracking.current_status || "";
  const now = new Date();
  await ReturnRequest.updateOne({ _id: doc._id }, { $set: {
    "shiprocketReverse.trackingStatus": current,
    "shiprocketReverse.trackingUpdatedAt": now,
    "shiprocketReverse.lastSyncAt": now,
    "shiprocketReverse.rawTracking": tracking,
    "shiprocketReverse.syncError": "",
  } });
  // Only ever forwards: a late update must not undo a step the admin took.
  const next = /undeliver|not deliver/i.test(current) ? "" : PICKUP_STATUS[mapTrackingToLocalStatus(current)];
  const at = PICKUP_ORDER.indexOf(next);
  if (at < 1 || at <= PICKUP_ORDER.indexOf(doc.status) || !PICKUP_ORDER.includes(doc.status)) return;
  const moved = await returns.move(doc._id, PICKUP_ORDER.slice(0, at), next, { note: `Courier update: ${current}` });
  await returns.notify(moved, next);
};

// Run by the scheduler in server.js
const syncShiprocketStatusesForOpenReturns = async (limit = 100) => {
  await returns.syncReplacements();
  const docs = await ReturnRequest.find({
    status: { $in: PICKUP_ORDER.slice(0, -1) },
    "shiprocketReverse.awbCode": { $nin: ["", null] },
  }).sort({ "shiprocketReverse.lastSyncAt": 1 }).limit(limit);
  for (const doc of docs) {
    try {
      await syncPickup(doc);
    } catch (error) {
      await ReturnRequest.updateOne({ _id: doc._id }, { $set: { "shiprocketReverse.syncError": error?.message || "Sync failed", "shiprocketReverse.lastSyncAt": new Date() } });
    }
  }
};

module.exports = router;
module.exports.syncShiprocketStatusesForOpenReturns = syncShiprocketStatusesForOpenReturns;
