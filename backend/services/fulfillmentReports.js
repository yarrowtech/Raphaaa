const Order = require("../models/Order");
const User = require("../models/User");
const FulfillmentLog = require("../models/FulfillmentLog");
const ReturnRequest = require("../models/ReturnRequest");
const f = require("./fulfillmentService");

const HOUR = 60 * 60 * 1000;
const OPEN = { status: { $nin: f.CLOSED } };
const GOING = { ...OPEN, "fulfillment.orderStatus": { $ne: "on_hold" } };
const NONE = [null, "not_created"];
const WAY = f.COLLECTED.filter((s) => s !== "delivered" && !s.startsWith("rto"));

/* What each page of the panel shows. The second part of an "$or" is for orders that were
   handled from the Orders page and never claimed here. */
const TABS = {
  all: {},
  new: { status: "Processing", "fulfillment.status": null },
  processing: { ...GOING, "fulfillment.status": { $in: ["claimed", "picking", "quality_check"] } },
  packaging: { ...GOING, "fulfillment.status": "packaging" },
  packed: { ...GOING, "shiprocket.shipmentId": null, $or: [{ "fulfillment.status": "packed", "shipment.status": { $in: NONE } }, { "fulfillment.status": null, status: "Packed" }] },
  shipping: { ...GOING, $or: [{ "fulfillment.status": "packed", "shipment.status": { $in: ["shipment_created", "awb_assigned", "label_generated"] } }, { "fulfillment.status": "packed", "shipment.status": { $in: NONE }, "shiprocket.shipmentId": { $ne: null } }, { "fulfillment.status": null, status: "Transfer" }] },
  pickup: { ...GOING, $or: [{ "shipment.status": { $in: ["pickup_scheduled", "pickup_failed"] } }, { "fulfillment.status": null, status: "Pickup Scheduled" }] },
  pickup_ready: { ...GOING, "fulfillment.status": "packed", "shipment.status": "label_generated", "shipment.label.attachedAt": { $ne: null } },
  pickup_scheduled: { ...GOING, "fulfillment.status": "packed", "shipment.status": "pickup_scheduled" },
  handover: { ...GOING, "fulfillment.status": "ready_for_handover", "shipment.status": "pickup_scheduled" },
  handed_over: { ...GOING, "fulfillment.status": "handed_over", "shipment.status": "pickup_scheduled" },
  pickup_failed: { ...GOING, "shipment.status": "pickup_failed" },
  dispatched: { status: { $nin: [...f.CLOSED, "Delivered", "RTO Initiated", "RTO Delivered"] }, $or: [{ "shipment.status": { $in: WAY } }, { "fulfillment.status": null, status: { $in: ["Picked Up", "Shipped", "In Transit", "Out For Delivery"] } }] },
  delivered: { status: "Delivered" },
  on_hold: { ...OPEN, "fulfillment.orderStatus": "on_hold" },
  returns: { $or: [{ status: { $in: ["RTO Initiated", "RTO Delivered"] } }, { "shipment.status": "lost_or_damaged" }] },
};
const NOT_SENT = ["new", "processing", "packaging", "packed", "shipping"];
const where = (tab, ...more) => ({ $and: [f.PAYABLE, TABS[tab], ...more] });
const count = (tab, ...more) => Order.countDocuments(where(tab, ...more));

const counts = async () => {
  const tabs = ["new", "processing", "packaging", "packed", "shipping", "pickup", "dispatched", "delivered", "on_hold", "returns"];
  return Object.fromEntries(await Promise.all(tabs.map(async (t) => [t, await count(t)])));
};

/* ── Rows and details ──────────────────────────────────── */

const paymentLabel = (o) => (f.COD.test(o.paymentMethod) ? "Cash on Delivery" : o.paymentMethod === "Replacement" ? "Free Replacement" : /wallet/i.test(o.paymentMethod) ? "Wallet" : "Paid Online");
const nameOf = (o) => o.user?.name || o.guestName || "Customer";

const row = (order, user, stock) => {
  const s = order.shipment || {};
  const items = order.orderItems.map((it) => {
    const left = stock?.(it);
    return { productId: it.productId, name: it.name, image: it.image, sku: left?.sku || it.sku || "", size: it.size || "", color: it.color || "", quantity: it.quantity, ...(left && { inStock: left.found, free: left.free, reserved: left.reserved }) };
  });
  const stage = f.stageOf(order);
  return {
    _id: order._id, orderId: order.orderId, createdAt: order.createdAt, customer: nameOf(order), city: order.shippingAddress?.city || "", pin: order.shippingAddress?.postalCode || "",
    items, quantity: items.reduce((n, it) => n + it.quantity, 0),
    amount: Number(order.totalPrice || 0) + Number(order.walletApplied || 0), payment: paymentLabel(order), isPaid: order.isPaid,
    assignedTo: order.fulfillment?.assignedTo || null, assignedName: order.fulfillment?.assignedName || "", mine: f.isOwner(order, user),
    stage, stageLabel: f.STATUS_LABELS[stage], ...f.stateOf(order), actions: f.actionsFor(order, user),
    courier: order.shiprocket?.courierName || "", awb: order.shiprocket?.awbCode || "",
    pickup: s.pickup ? { id: s.pickup.token, date: s.pickup.date, location: s.pickup.location, reason: s.pickup.reason } : null,
    labelUrl: s.label?.url || "", manifestUrl: s.manifest?.url || "", trackingUrl: s.trackingUrl || "",
    hold: stage === "on_hold" ? { type: order.fulfillment.hold?.type, label: f.ISSUES[order.fulfillment.hold?.type]?.label, reason: order.fulfillment.hold?.reason, at: order.fulfillment.hold?.at } : null,
    error: s.error || null, packedAt: order.fulfillment?.packing?.packedAt, pickedUpAt: s.pickedUpAt, deliveredAt: order.deliveredAt,
  };
};
const ROW_FIELDS = "-attribution -shiprocket.rawTracking -shipment.history -invoice -couponSnapshot";
const rows = async (query, user) => {
  const orders = await query.select(ROW_FIELDS).populate("user", "name").lean();
  const stock = await f.stockFor(orders);
  return orders.map((o) => row(o, user, stock));
};

const SORTS = { oldest: { createdAt: 1 }, newest: { createdAt: -1 }, amount: { totalPrice: -1 }, pickup: { "shipment.pickup.date": 1, createdAt: 1 } };
const escapeRegex = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const list = async (q, user) => {
  if (!Object.hasOwn(TABS, q.tab || "all")) throw f.fail("Unknown list");
  const more = [];
  const search = f.clean(q.q, 60).replace(/^#/, "");
  if (search) {
    const like = new RegExp(escapeRegex(search), "i");
    const users = await User.find({ name: like }).select("_id").limit(200).lean();
    more.push({ $or: [{ orderId: like }, { guestName: like }, { "shiprocket.awbCode": like }, { "orderItems.sku": like }, { "orderItems.name": like }, { user: { $in: users.map((u) => u._id) } }] });
  }
  if (q.payment === "cod") more.push({ paymentMethod: f.COD });
  if (q.payment === "prepaid") more.push({ paymentMethod: { $not: f.COD } });
  if (q.assigned === "me") more.push({ "fulfillment.assignedTo": user._id });
  if (q.assigned === "none") more.push({ "fulfillment.assignedTo": null });
  if (/^[a-f\d]{24}$/i.test(q.assigned || "")) more.push({ "fulfillment.assignedTo": q.assigned });
  if (["1", "7", "30"].includes(q.days)) more.push({ createdAt: { $gte: f.dayStart(Number(q.days) - 1) } });
  if (q.days === "late") more.push({ createdAt: { $lt: f.ago(24 * HOUR) } });
  const limit = Math.min(50, Math.max(5, Number(q.limit) || 20));
  const page = Math.max(1, Math.floor(Number(q.page)) || 1);
  const filter = where(q.tab || "all", ...more);
  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    rows(Order.find(filter).sort(Object.hasOwn(SORTS, q.sort || "") ? SORTS[q.sort] : SORTS.newest).skip((page - 1) * limit).limit(limit), user),
  ]);
  return { orders, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
};

const logFields = "actorName actorRole action from to remarks photo issue shipmentRef createdAt orderNo order";
const detail = async (id, user) => {
  const order = await f.load(id);
  const [stock, payment, activity] = await Promise.all([f.stockFor([order]), f.checkPayment(order), FulfillmentLog.find({ order: order._id }).select(logFields).sort({ createdAt: -1 }).limit(200).lean()]);
  const plain = order.toObject();
  const a = plain.shippingAddress || {};
  const full = f.isAdmin(user) || f.isOwner(order, user); // others see only what they need to choose an order
  const phone = String(a.phone || "");
  return {
    ...row(plain, user, stock),
    contact: { phone: full ? phone : phone && `••••••${phone.slice(-4)}`, address: full ? [a.address, a.city, a.postalCode, a.country].filter(Boolean).join(", ") : [a.city, a.postalCode].filter(Boolean).join(", "), hidden: !full },
    note: plain.orderNote || "", toCollect: f.COD.test(plain.paymentMethod) && !plain.isPaid ? plain.totalPrice : 0,
    paymentCheck: { ...payment, note: full ? payment.note : "" }, paidAt: plain.paidAt,
    packing: plain.fulfillment?.packing || null, handover: plain.fulfillment?.handover || null, holdPhoto: plain.fulfillment?.hold?.photo || "",
    claimedAt: plain.fulfillment?.claimedAt, confirmedAt: plain.fulfillment?.confirmedAt,
    shipment: { orderId: plain.shiprocket?.shiprocketOrderId, id: plain.shiprocket?.shipmentId, createdAt: plain.shipment?.createdAt, createdBy: plain.shipment?.createdByName, manual: Boolean(plain.shipment?.manual), charge: plain.shipment?.charge, expected: plain.shipment?.expectedDelivery, labelAttachedAt: plain.shipment?.label?.attachedAt },
    history: (plain.shipment?.history || []).sort((x, y) => y.at - x.at), cancelReason: plain.cancellation?.reason || "", activity,
  };
};

/* ── Dashboard ─────────────────────────────────────────── */

const DAY = (field) => ({ $dateToString: { format: "%Y-%m-%d", date: field, timezone: "Asia/Kolkata" } });
const perDay = async (field, match) => {
  const list = await Order.aggregate([{ $match: { [field]: { $gte: f.dayStart(6) }, ...match } }, { $group: { _id: DAY(`$${field}`), n: { $sum: 1 } } }]);
  return new Map(list.map((d) => [d._id, d.n]));
};

const dashboard = async (user) => {
  const own = f.isAdmin(user) ? {} : { "fulfillment.assignedTo": user._id };
  const today = f.dayStart();
  const late = { createdAt: { $lt: f.ago(24 * HOUR) } };
  const lateFilter = { $or: NOT_SENT.map((t) => where(t, late)) };
  const [tabs, ready, scheduled, dispatchedToday, lateCount, queue, waiting, pickups, failed, activity, packed, handed, delivered] = await Promise.all([
    counts(), count("handover"), count("pickup_scheduled"), Order.countDocuments({ "shipment.pickedUpAt": { $gte: today } }), Order.countDocuments(lateFilter),
    rows(Order.find({ $or: [where("new"), ...["processing", "packaging", "packed", "shipping"].map((t) => where(t, { "fulfillment.assignedTo": user._id }))] }).sort({ createdAt: 1 }).limit(8), user),
    rows(Order.find(lateFilter).sort({ createdAt: 1 }).limit(6), user),
    rows(Order.find({ $or: [where("pickup_scheduled"), where("handover")] }).sort({ "shipment.pickup.date": 1 }).limit(6), user),
    rows(Order.find(where("pickup_failed")).sort({ updatedAt: -1 }).limit(6), user),
    FulfillmentLog.find(f.isAdmin(user) ? {} : { actor: user._id }).select(logFields).sort({ createdAt: -1 }).limit(8).lean(),
    perDay("fulfillment.packing.packedAt", own), perDay("fulfillment.handover.at", own), perDay("deliveredAt", own),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => new Date(f.dayStart(6 - i).getTime() + 5.5 * HOUR).toISOString().slice(0, 10));
  return {
    cards: { new: tabs.new, processing: tabs.processing, packaging: tabs.packaging, packed: tabs.packed + tabs.shipping, transfer: tabs.packed, pickup: scheduled, handover: ready, dispatchedToday, delivered: tabs.delivered, on_hold: tabs.on_hold },
    lateCount, queue, waiting, pickups, failed, activity,
    performance: days.map((day) => ({ day, packed: packed.get(day) || 0, handedOver: handed.get(day) || 0, delivered: delivered.get(day) || 0 })),
  };
};

/* ── Admin ─────────────────────────────────────────────── */

const average = { $avg: { $subtract: ["$fulfillment.packing.packedAt", "$fulfillment.packingStartedAt"] } };
const minutes = (ms) => (ms == null ? null : Math.round(ms / 6000) / 10);

const overview = async (days = 30) => {
  const since = f.dayStart(days - 1);
  const packedMatch = { $match: { "fulfillment.packing.packedAt": { $gte: since }, "fulfillment.packingStartedAt": { $ne: null } } };
  const group = (match, field, extra = {}) => Order.aggregate([{ $match: match }, { $group: { _id: field, n: { $sum: 1 }, ...extra } }]);
  const [people, open, packed, sent, packTime, pickups, tabs] = await Promise.all([
    User.find({ role: f.ROLE }).select("name email mobile photo isActive createdAt").sort({ createdAt: 1 }).lean(),
    group({ ...OPEN, status: { $nin: [...f.CLOSED, "Delivered", "RTO Delivered"] }, "fulfillment.status": { $nin: [null, "handed_over"] } }, "$fulfillment.assignedTo"),
    Order.aggregate([packedMatch, { $group: { _id: "$fulfillment.packing.packedBy", n: { $sum: 1 }, time: average } }]),
    group({ "shipment.pickedUpAt": { $gte: since } }, "$fulfillment.assignedTo"),
    Order.aggregate([packedMatch, { $group: { _id: null, time: average } }]),
    Order.aggregate([{ $match: { "shipment.pickup.bookedAt": { $gte: since } } }, { $group: { _id: null, picked: { $sum: { $cond: [{ $gt: ["$shipment.pickedUpAt", null] }, 1, 0] } }, failed: { $sum: { $ifNull: ["$shipment.pickup.failures", 0] } } } }]),
    counts(),
  ]);
  const of = (list, id) => list.find((x) => String(x._id) === String(id)) || {};
  const { picked = 0, failed = 0 } = pickups[0] || {};
  return {
    days, tabs, packMinutes: minutes(packTime[0]?.time), pickupRate: picked + failed ? Math.round((picked / (picked + failed)) * 100) : null,
    pending: NOT_SENT.reduce((n, t) => n + tabs[t], 0) + tabs.pickup,
    executives: people.map((p) => ({ ...p, isActive: p.isActive !== false, open: of(open, p._id).n || 0, packed: of(packed, p._id).n || 0, dispatched: of(sent, p._id).n || 0, packMinutes: minutes(of(packed, p._id).time) })),
  };
};

/* Orders with a problem. Merchandise sees only those about stock and products. */
const issues = async (user) => {
  const all = f.isAdmin(user);
  const hold = where("on_hold", all ? {} : { "fulfillment.hold.type": { $in: f.MERCH_ISSUES } });
  const filter = all ? { $or: [hold, where("pickup_failed"), { $and: [OPEN, { status: { $ne: "Delivered" }, "shipment.status": { $in: ["undelivered", "lost_or_damaged", "rto_initiated", "rto_in_transit"] } }] }, { $and: [OPEN, { "shipment.error": { $ne: null } }] }] } : hold;
  const list = await rows(Order.find(filter).sort({ updatedAt: -1 }).limit(100), user);
  return all ? list : list.map(({ _id, orderId, createdAt, items, hold: h, stage, stageLabel, assignedName }) => ({ _id, orderId, createdAt, items, hold: h, stage, stageLabel, assignedName, actions: [] }));
};

const activity = async (q, user) => {
  const filter = {};
  if (!f.isAdmin(user)) filter.actor = user._id;
  else if (/^[a-f\d]{24}$/i.test(q.executive || "")) filter.actor = q.executive;
  const search = f.clean(q.q, 40).replace(/^#/, "");
  if (search) filter.orderNo = new RegExp(escapeRegex(search), "i");
  if (q.issues === "1") filter.issue = { $ne: "" };
  const limit = 30;
  const page = Math.max(1, Math.floor(Number(q.page)) || 1);
  const [total, entries] = await Promise.all([FulfillmentLog.countDocuments(filter), FulfillmentLog.find(filter).select(logFields).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean()]);
  return { entries, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
};

/* Return requests, to see what is coming back. Decisions and refunds stay with the admin. */
const returnRequests = () =>
  ReturnRequest.find({ status: { $nin: ["requested", "rejected", "cancelled"] } })
    .select("requestType status reason items.name items.size items.color items.quantity items.image shiprocketReverse.awbCode shiprocketReverse.courierName createdAt order")
    .populate("order", "orderId").sort({ createdAt: -1 }).limit(50).lean();

module.exports = { counts, list, detail, dashboard, overview, issues, activity, returnRequests, row };
