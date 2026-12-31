const Order = require("../models/Order");
const User = require("../models/User");
const Product = require("../models/Product");
const Payment = require("../models/payment");
const FulfillmentLog = require("../models/FulfillmentLog");
const shiprocket = require("../utils/shiprocket");
const { enqueueJob } = require("./jobQueue");
const { sendPushToUser } = require("../utils/push");
const { notifyOrderStatusWhatsApp, notifyFulfillmentWhatsApp } = require("../utils/sendOrderStatusWhatsApp");

const ROLE = "fulfillment_executive";
const HOUR = 60 * 60 * 1000;
const LOCK_MS = 2 * 60 * 1000;
const COD = /cash|cod/i;
const CLOSED = ["Cancelled", "Refunded"];

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (v, max = 500) => String(v ?? "").trim().slice(0, max);
const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const isAdmin = (user) => user?.role === "admin";
const ago = (ms) => new Date(Date.now() - ms);
/* Midnight in India, "days" days ago */
const dayStart = (days = 0) => new Date(Math.floor((Date.now() + 5.5 * HOUR) / (24 * HOUR)) * 24 * HOUR - 5.5 * HOUR - days * 24 * HOUR);

/* ── Where an order is ─────────────────────────────────── */

const LEGACY_SHIPMENT = {
  "Pickup Scheduled": "pickup_scheduled", "Picked Up": "picked_up", Shipped: "shipped", "In Transit": "in_transit",
  "Out For Delivery": "out_for_delivery", Delivered: "delivered", "RTO Initiated": "rto_initiated", "RTO Delivered": "rto_delivered",
};
const COLLECTED = [
  "picked_up", "shipped", "in_transit", "reached_destination", "out_for_delivery", "undelivered", "delivered",
  "rto_initiated", "rto_in_transit", "rto_delivered", "lost_or_damaged",
];

/* The four separate statuses. Orders that were never claimed here are read from their old status. */
const stateOf = (order) => {
  const f = order.fulfillment || {};
  const s = order.shipment || {};
  const sr = order.shiprocket || {};
  const legacy = LEGACY_SHIPMENT[order.status];
  // A shipment can also be made from the Orders page while the parcel is still being packed.
  const known = s.status === "not_created" ? null : s.status;
  const shipmentStatus = (order.status === "Delivered" && "delivered") || known || (!f.status && legacy) || (sr.awbCode ? "awb_assigned" : sr.shipmentId ? "shipment_created" : "not_created");
  const status = f.status || (legacy ? "handed_over" : ["Packed", "Transfer"].includes(order.status) ? "packed" : "pending");
  const orderStatus = CLOSED.includes(order.status) ? "cancelled"
    : order.status === "Delivered" ? "completed"
    : f.orderStatus || (status === "pending" ? "placed" : "processing");
  return { orderStatus, fulfillmentStatus: status, shipmentStatus };
};

/* One word for where the order is now: it decides what can be done with it. */
const stageOf = (order) => {
  const { orderStatus, fulfillmentStatus, shipmentStatus } = stateOf(order);
  if (orderStatus === "cancelled" || orderStatus === "on_hold") return orderStatus;
  if (COLLECTED.includes(shipmentStatus) || shipmentStatus === "pickup_failed") return shipmentStatus;
  if (["ready_for_handover", "handed_over"].includes(fulfillmentStatus)) return fulfillmentStatus;
  if (fulfillmentStatus === "packed") return shipmentStatus === "not_created" ? "packed" : shipmentStatus;
  if (fulfillmentStatus === "claimed") return orderStatus === "confirmed" ? "confirmed" : "claimed";
  return fulfillmentStatus === "pending" ? "new" : fulfillmentStatus;
};

const ACTIONS = {
  claimed: ["confirm"],
  confirmed: ["start-picking"],
  picking: ["complete-picking"],
  quality_check: ["pass-qc"],
  packaging: ["pack"],
  packed: ["ship", "manual"],
  shipment_created: ["assign-courier", "manual"],
  awb_assigned: ["label", "manual"],
  label_generated: ["attach-label", "schedule-pickup", "manual"],
  pickup_scheduled: ["manifest", "manual", "sync"],
  ready_for_handover: ["handover", "sync"],
  handed_over: ["sync"],
  pickup_failed: ["reschedule", "assign-courier", "manual", "sync"],
  on_hold: ["resume"],
};
const BEFORE_HANDOVER = ["claimed", "confirmed", "picking", "quality_check", "packaging", "packed", "shipment_created", "awb_assigned", "label_generated"];

const canClaim = (order) => !order.fulfillment?.status && ["Processing", "Packed", "Transfer"].includes(order.status) && isPayable(order);
const isOwner = (order, user) => String(order.fulfillment?.assignedTo?._id || order.fulfillment?.assignedTo || "") === String(user._id);

const actionsFor = (order, user) => {
  if (canClaim(order)) return ["claim"];
  if (!order.fulfillment?.status || !(isAdmin(user) || isOwner(order, user))) return [];
  const stage = stageOf(order);
  if (["cancelled", "delivered"].includes(stage)) return [];
  const labelled = Boolean(order.shipment?.label?.attachedAt);
  const list = ACTIONS[stage] || ["sync"];
  return [...list.filter((a) => (a !== "attach-label" || !labelled) && (a !== "schedule-pickup" || labelled)), ...(stage === "on_hold" ? [] : ["report"])];
};

/* ── Loading ───────────────────────────────────────────── */

const isPayable = (o) => Boolean(o.isPaid || COD.test(o.paymentMethod) || o.paymentMethod === "Replacement");
/* Online orders that are not paid yet are not orders to send. */
const PAYABLE = { $or: [{ isPaid: true }, { paymentMethod: COD }, { paymentMethod: "Replacement" }] };

const withCustomer = (query) => query.populate("user", "name email addresses");
const load = async (id) => {
  const order = await withCustomer(Order.findOne({ _id: id, ...PAYABLE }));
  if (!order) throw fail("Order not found", 404);
  return order;
};

const allow = (order, user, action) => {
  if (actionsFor(order, user).includes(action)) return;
  const f = order.fulfillment || {};
  if (!f.status) throw fail("Claim this order first", 409);
  if (!isAdmin(user) && !isOwner(order, user)) throw fail(`${f.assignedName || "Someone else"} is working on this order`, 403);
  if (CLOSED.includes(order.status)) throw fail("This order is cancelled", 409);
  throw fail("This can't be done at this step. Refresh to see where the order is.", 409);
};

/* ── Activity and alerts ───────────────────────────────── */

const writeLog = (order, user, entry) =>
  FulfillmentLog.create({
    order: order._id, orderNo: order.orderId,
    ...(user && { actor: user._id, actorName: user.name, actorRole: user.role }),
    shipmentRef: String(order.shiprocket?.awbCode || order.shiprocket?.shipmentId || ""),
    ...entry,
  }).catch((err) => console.error(`Fulfillment log of ${order.orderId} failed:`, err.message));

/* Which people hear about which problem. */
const ISSUES = {
  stock_unavailable: { label: "Stock not available", merch: true },
  damaged: { label: "Damaged product", merch: true, photo: true },
  qc_failed: { label: "Quality check failed", merch: true, photo: true },
  payment_failed: { label: "Payment could not be verified" },
  wrong_address: { label: "Incorrect address" },
  not_serviceable: { label: "PIN code not serviceable" },
  shiprocket_failed: { label: "Shiprocket error" },
  courier_failed: { label: "Courier could not be assigned" },
  label_failed: { label: "Label could not be made" },
  pickup_failed: { label: "Pickup failed" },
  delivery_failed: { label: "Delivery failed" },
  ndr: { label: "Customer not reachable (NDR)" },
  rto: { label: "Returning to us (RTO)" },
  lost_or_damaged: { label: "Lost or damaged in transit" },
  other: { label: "Other problem" },
};
const MERCH_ISSUES = Object.keys(ISSUES).filter((k) => ISSUES[k].merch);

const alertStaff = async (order, issue, text) => {
  try {
    const kind = ISSUES[issue];
    const people = await User.find({ role: { $in: kind.merch ? ["admin", "merchantise"] : ["admin"] }, isActive: { $ne: false } }).select("email name").lean();
    const title = `${kind.label}: order #${order.orderId}`;
    const link = `${process.env.FRONTEND_URL || "https://raphaaa.com"}/admin/fulfillment`;
    const items = order.orderItems.map((it) => `<li>${escapeHtml([it.name, it.sku, it.size, it.color].filter(Boolean).join(" · "))} × ${it.quantity}</li>`).join("");
    const message = `<p>${escapeHtml(title)}</p><p>${escapeHtml(text)}</p><ul>${items}</ul><p><a href="${link}">Open Fulfillment</a></p>`;
    await Promise.all(people.map((p) => Promise.all([
      p.email && enqueueJob("send_email", { to: p.email, subject: title, message }),
      sendPushToUser({ userId: p._id }, { title, body: clean(text, 120), url: "/admin/fulfillment" }),
    ])));
  } catch (err) {
    console.error("Fulfillment alert failed:", err.message);
  }
};

/* ── Changing an order ─────────────────────────────────── */

const STATUS_LABELS = {
  new: "New", claimed: "Claimed", confirmed: "Confirmed", picking: "Picking", quality_check: "Quality Check", packaging: "Packaging",
  packed: "Packed", shipment_created: "Shipment Created", awb_assigned: "Courier Assigned", label_generated: "Label Ready",
  pickup_scheduled: "Pickup Scheduled", pickup_failed: "Pickup Failed", ready_for_handover: "Ready for Handover", handed_over: "Handed Over",
  picked_up: "Picked Up", shipped: "Shipped", in_transit: "In Transit", reached_destination: "Reached Destination",
  out_for_delivery: "Out for Delivery", delivered: "Delivered", undelivered: "Undelivered", rto_initiated: "RTO Initiated",
  rto_in_transit: "RTO In Transit", rto_delivered: "RTO Delivered", lost_or_damaged: "Lost or Damaged", on_hold: "On Hold", cancelled: "Cancelled",
};
const label = (order) => STATUS_LABELS[stageOf(order)];

/* Saves a change only if nobody changed the order since it was read. "always" is for things
   that already happened outside (a shipment was made): those are never lost. */
const save = async (order, user, update, entry, { always } = {}) => {
  const { set = {}, unset = [], push } = update;
  const guard = always ? {} : { "fulfillment.rev": order.fulfillment?.rev ?? null };
  const write = (values, filter) => withCustomer(Order.findOneAndUpdate(
    { _id: order._id, ...filter },
    {
      $set: values,
      $inc: { "fulfillment.rev": 1 },
      ...(unset.length && { $unset: Object.fromEntries(unset.map((k) => [k, 1])) }),
      ...(push && { $push: push }),
    },
    { new: true, runValidators: true }
  ));
  let next = await write(set, { ...guard, status: order.status });
  if (!next && always) {
    const { status, ...facts } = set; // cancelled meanwhile: keep that, but note what was booked
    next = await write(facts, {});
  }
  if (!next) throw fail("Someone changed this order just now. Refresh and try again.", 409);
  if (entry) await writeLog(next, user, { from: label(order), to: label(next), ...entry });
  if (set.status && set.status !== order.status && next.status === set.status) notifyOrderStatusWhatsApp(next); // sends each message once
  return next;
};

const claim = async (id, user, assignee = user) => {
  const order = await load(id);
  if (!canClaim(order)) {
    const f = order.fulfillment;
    if (f?.status) throw fail(isOwner(order, user) ? "You already claimed this order" : `${f.assignedName || "Someone else"} already claimed this order`, 409);
    throw fail("This order can't be claimed any more", 409);
  }
  const sr = order.shiprocket || {};
  const shipment = sr.awbCode ? "awb_assigned" : sr.shipmentId ? "shipment_created" : "not_created";
  // An order that was packed or sent to Shiprocket from the Orders page goes on from there.
  const status = shipment !== "not_created" ? "packed" : order.status === "Processing" ? "claimed" : "packaging";
  return save(order, user, {
    set: {
      "fulfillment.status": status, "fulfillment.orderStatus": status === "claimed" ? "placed" : "processing", "shipment.status": shipment,
      "fulfillment.assignedTo": assignee._id, "fulfillment.assignedName": assignee.name, "fulfillment.claimedAt": new Date(),
      ...(status === "packaging" && { "fulfillment.packingStartedAt": new Date() }),
    },
  }, { action: assignee === user ? "Claimed" : "Assigned", remarks: assignee === user ? "" : `To ${assignee.name}` });
};

const reassign = async (id, admin, executiveId) => {
  const executive = await User.findOne({ _id: executiveId, role: ROLE, isActive: { $ne: false } }).select("name role");
  if (!executive) throw fail("Choose an active Fulfillment Executive");
  const order = await load(id);
  if (canClaim(order)) return claim(id, admin, executive);
  if (!order.fulfillment?.status || ["delivered", "cancelled"].includes(stageOf(order))) throw fail("This order can't be reassigned any more", 409);
  return save(order, admin, { set: { "fulfillment.assignedTo": executive._id, "fulfillment.assignedName": executive.name } },
    { action: "Reassigned", remarks: `From ${order.fulfillment.assignedName || "nobody"} to ${executive.name}` });
};

/* ── Stock and payment ─────────────────────────────────── */

const findVariant = (product, item) => {
  if (!product) return null;
  if (product.colorVariants?.length) {
    const sizes = product.colorVariants.flatMap((c) => c.sizes.map((s) => ({ ...s, color: c.color, colorName: c.colorName })));
    return sizes.find((s) => (same(s.color, item.color) || same(s.colorName, item.color)) && same(s.size, item.size)) || (item.sku && sizes.find((s) => same(s.sku, item.sku))) || null;
  }
  if (product.variants?.length) {
    return product.variants.find((v) => same(v.color, item.color) && same(v.size, item.size)) || (item.sku && product.variants.find((v) => same(v.sku, item.sku))) || null;
  }
  return product;
};

/* The units of an order leave "in stock" when it is placed, so its own units are already set
   aside. "free" is what is left for others; "reserved" is set aside for all orders not sent yet. */
const stockFor = async (orders) => {
  const ids = [...new Set(orders.flatMap((o) => o.orderItems.map((it) => String(it.productId))))];
  const [products, open] = await Promise.all([
    Product.find({ _id: { $in: ids } }).select("sku countInStock colorVariants variants").lean(),
    Order.find({ status: { $in: ["Processing", "Packed", "Transfer", "Pickup Scheduled"] }, "orderItems.productId": { $in: ids }, ...PAYABLE }).select("orderItems").lean(),
  ]);
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const key = (it) => [it.productId, it.size, it.color].map((v) => String(v || "").toLowerCase()).join("|");
  const reserved = new Map();
  for (const it of open.flatMap((o) => o.orderItems)) reserved.set(key(it), (reserved.get(key(it)) || 0) + it.quantity);
  return (item) => {
    const variant = findVariant(byId.get(String(item.productId)), item);
    return { found: Boolean(variant), sku: item.sku || variant?.sku || "", free: Number(variant?.countInStock || 0), reserved: reserved.get(key(item)) || 0 };
  };
};

/* Prepaid orders need a payment record made by our own payment check, not only the "paid" mark. */
const checkPayment = async (order) => {
  if (order.paymentMethod === "Replacement") return { verified: true, note: "Free replacement: nothing to pay" };
  if (COD.test(order.paymentMethod)) return { verified: true, note: "Cash on Delivery: paid when delivered" };
  if (!order.isPaid) return { verified: false, note: "This order is not paid" };
  if (order.refundTimeline?.status && order.refundTimeline.status !== "none") return { verified: false, note: "A refund was started for this order" };
  if (/wallet/i.test(order.paymentMethod)) return { verified: true, note: "Paid from the customer's wallet" };
  const record = await Payment.findOne({ orderId: order._id, status: "captured" }).select("razorpayPaymentId").lean();
  const reference = record?.razorpayPaymentId || order.paymentResult?.id;
  return reference ? { verified: true, note: `Payment received (${reference})` } : { verified: false, note: "Marked paid, but there is no payment record" };
};

/* ── Steps before shipping ─────────────────────────────── */

const allTicked = (checks, keys) => keys.every((k) => checks?.[k] === true || checks?.[k] === "true");
const QC_CHECKS = ["product", "sku", "size", "colour", "quantity", "clean", "noDefects", "tags"];
const PACK_CHECKS = ["verified", "folded", "tags", "protective", "invoice", "sealed"];
const HANDOVER_CHECKS = ["label", "awb", "sealed", "manifest", "handed"];

const readParcel = (body) => {
  const read = (key, name, min, max) => {
    const n = Number(body[key]);
    if (body[key] === "" || body[key] == null || !Number.isFinite(n) || n < min || n > max) throw fail(`${name} must be between ${min} and ${max}`);
    return Math.round(n * 1000) / 1000;
  };
  const parcel = { weight: read("weight", "Weight (kg)", 0.01, 100), length: read("length", "Length (cm)", 0.5, 300), breadth: read("breadth", "Breadth (cm)", 0.5, 300), height: read("height", "Height (cm)", 0.5, 300) };
  if (Number(body.packages) !== 1) throw fail("One order goes in one package: Shiprocket books one parcel per shipment here");
  return { ...parcel, packages: 1 };
};

const steps = {
  confirm: async (order, user, body) => {
    if (!allTicked(body.checks, ["customer", "address", "payment"])) throw fail("Check the customer, the address and the payment first");
    const payment = await checkPayment(order);
    if (!payment.verified) throw fail(`${payment.note}. Put the order on hold.`, 409);
    const stock = await stockFor([order]);
    const missing = order.orderItems.find((it) => !stock(it).found);
    if (missing) throw fail(`${missing.name} (${[missing.size, missing.color].filter(Boolean).join(", ")}) is not in the shop's stock list any more. Put the order on hold.`, 409);
    return save(order, user, { set: { "fulfillment.orderStatus": "confirmed", "fulfillment.confirmedAt": new Date(), "fulfillment.confirmedBy": user._id } }, { action: "Confirmed", remarks: payment.note });
  },
  "start-picking": (order, user) =>
    save(order, user, { set: { "fulfillment.orderStatus": "processing", "fulfillment.status": "picking", "fulfillment.pickingAt": new Date() } }, { action: "Picking started" }),
  "complete-picking": (order, user, body) => {
    if (!Array.isArray(body.items) || order.orderItems.some((_, i) => body.items[i] !== true)) throw fail("Tick every item that you picked");
    return save(order, user, { set: { "fulfillment.status": "quality_check", "fulfillment.pickedAt": new Date() } }, { action: "Picking completed" });
  },
  "pass-qc": (order, user, body) => {
    if (!Array.isArray(body.items) || order.orderItems.some((_, i) => !allTicked(body.items[i], QC_CHECKS))) throw fail("Every check must pass for every item. Otherwise report an issue.");
    const now = new Date();
    return save(order, user, { set: { "fulfillment.status": "packaging", "fulfillment.qcPassedAt": now, "fulfillment.qcBy": user._id, "fulfillment.packingStartedAt": now } }, { action: "Quality check passed" });
  },
  pack: async (order, user, body, photo) => {
    if (!allTicked(body.checks, PACK_CHECKS)) throw fail("Tick everything on the packaging list first");
    const packing = { ...readParcel(body), remarks: clean(body.remarks), photo, packedBy: user._id, packedByName: user.name, packedAt: new Date() };
    const next = await save(order, user, { set: { "fulfillment.status": "packed", "fulfillment.packing": packing, status: order.status === "Processing" ? "Packed" : order.status } },
      { action: "Packed", remarks: `${packing.weight} kg, ${packing.length} × ${packing.breadth} × ${packing.height} cm${packing.remarks ? `. ${packing.remarks}` : ""}`, photo });
    notifyFulfillmentWhatsApp(next, "packed");
    return next;
  },
  "attach-label": (order, user) =>
    save(order, user, { set: { "shipment.label.attachedAt": new Date(), "shipment.label.attachedByName": user.name } }, { action: "Label attached" }),
  handover: (order, user, body, photo) => {
    if (!allTicked(body.checks, HANDOVER_CHECKS)) throw fail("Tick everything on the handover list first");
    const receivedBy = clean(body.receivedBy, 100);
    if (!receivedBy) throw fail("Write who took the parcel");
    return save(order, user, {
      set: { "fulfillment.status": "handed_over", "fulfillment.handover": { at: new Date(), by: user._id, byName: user.name, receivedBy, photo, remarks: clean(body.remarks) } },
    }, { action: "Handed over", remarks: [`To ${receivedBy}`, clean(body.remarks)].filter(Boolean).join(". "), photo });
  },
  report: async (order, user, body, photo) => {
    const kind = ISSUES[body.type];
    const reason = clean(body.reason);
    if (!kind) throw fail("Choose what is wrong");
    if (reason.length < 5) throw fail("Describe the problem");
    if (kind.photo && !photo) throw fail("Add a photo of the problem");
    const stage = stageOf(order);
    const entry = { action: "Issue reported", issue: body.type, remarks: `${kind.label}: ${reason}`, photo };
    let next = order;
    if (BEFORE_HANDOVER.includes(stage)) {
      const state = stateOf(order);
      const failedQc = ["damaged", "qc_failed"].includes(body.type) && ["picking", "quality_check", "packaging"].includes(stage);
      next = await save(order, user, {
        set: {
          "fulfillment.orderStatus": "on_hold",
          "fulfillment.status": failedQc ? "quality_check_failed" : state.fulfillmentStatus,
          // A product that failed is picked again; everything else goes on where it stopped.
          "fulfillment.hold": { type: body.type, reason, photo, by: user._id, byName: user.name, at: new Date(), fromStatus: failedQc ? "picking" : state.fulfillmentStatus, fromOrderStatus: failedQc ? "processing" : state.orderStatus },
        },
      }, { ...entry, action: "Put on hold" });
    } else await writeLog(order, user, { ...entry, from: label(order), to: label(order) }); // the courier has or awaits it: nothing to hold
    alertStaff(next, body.type, reason);
    return next;
  },
  resume: (order, user, body) => {
    const note = clean(body.remarks);
    if (!note) throw fail("Write how the problem was solved");
    const { fromStatus = "claimed", fromOrderStatus = "placed" } = order.fulfillment.hold || {};
    return save(order, user, { set: { "fulfillment.orderStatus": fromOrderStatus, "fulfillment.status": fromStatus }, unset: ["fulfillment.hold"] }, { action: "Resumed", remarks: note });
  },
};

/* ── Shiprocket ────────────────────────────────────────── */

/* Only one call at a time per order: the lock also stops a double click from booking twice. */
const withShiprocket = async (order, user, { step, issue }, work) => {
  const locked = await Order.updateOne(
    { _id: order._id, status: order.status, "fulfillment.rev": order.fulfillment.rev, $or: [{ "shipment.lockAt": null }, { "shipment.lockAt": { $lt: ago(LOCK_MS) } }] },
    { $set: { "shipment.lockAt": new Date() } }
  );
  if (!locked.modifiedCount) throw fail("This order is being updated right now. Refresh in a moment.", 409);
  const unlock = ["shipment.lockAt", "shipment.error"];
  try {
    return await work((update, entry) => save(order, user, { ...update, unset: [...(update.unset || []), ...unlock] }, entry, { always: true }));
  } catch (err) {
    const message = clean(err.message, 300);
    const known = order.shipment?.error;
    await Order.updateOne({ _id: order._id }, { $set: { "shipment.error": { step, message, at: new Date() } }, $unset: { "shipment.lockAt": 1 } });
    await writeLog(order, user, { action: `${step} failed`, issue, remarks: message, from: label(order), to: label(order) });
    if (known?.step !== step || known.at < ago(HOUR)) alertStaff(order, issue, message); // not again for every retry
    throw fail(`Shiprocket: ${message}`, 502);
  }
};

const trackingUrl = (awb) => `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
const awbFields = ({ awbCode, courierName, courierId }) => ({
  "shipment.status": "awb_assigned", "shipment.awbAt": new Date(), "shipment.trackingUrl": trackingUrl(awbCode),
  "shiprocket.awbCode": awbCode, "shiprocket.courierName": courierName || "", ...(courierId && { "shipment.courierId": courierId }),
});

/* The order in the form the shared Shiprocket function expects, with what it can't find by itself. */
const forShiprocket = (order) => {
  const plain = order.toObject();
  const address = plain.shippingAddress;
  const saved = (plain.user?.addresses || []).find((a) => String(a.postalCode) === String(address.postalCode));
  const seen = new Set();
  return {
    ...plain,
    user: plain.user || { name: plain.guestName, email: plain.guestEmail },
    shippingAddress: { ...address, state: saved?.state },
    // Shiprocket refuses the same SKU twice, which happens when two sizes share one.
    orderItems: plain.orderItems.map((it, i) => {
      const sku = it.sku || String(it.productId);
      const unique = seen.has(sku) ? `${sku}-${it.size || ""}${i + 1}` : sku;
      seen.add(unique);
      return { ...it, sku: unique, name: [it.name, it.size, it.color].filter(Boolean).join(" - ") };
    }),
  };
};

const shipping = {
  ship: async (order, user) => {
    const packing = order.fulfillment.packing;
    if (!packing?.weight) throw fail("Enter the weight and size of the parcel first");
    if (order.shiprocket?.shipmentId) throw fail("This order already has a shipment", 409);
    return withShiprocket(order, user, { step: "Send to Shiprocket", issue: "shiprocket_failed" }, async (record) => {
      let made = await shiprocket.findShiprocketOrder(order.orderId); // made by an earlier try that got no answer, or by hand
      if (made?.cancelled) throw new Error(`Order ${order.orderId} was cancelled in Shiprocket, and its number can't be used again there. Create the shipment in Shiprocket with another number and add it by hand.`);
      const found = Boolean(made?.shipmentId);
      if (!found) {
        const { weight, length, breadth, height } = packing;
        made = await shiprocket.createShiprocketOrder(forShiprocket(order), { weight, length, breadth, height }).catch((err) => { throw shiprocket.shiprocketReason(err); });
      }
      if (!made?.shipmentId) throw new Error("Shiprocket did not return a shipment number");
      return record({
        set: {
          "shiprocket.shipmentId": made.shipmentId, "shiprocket.shiprocketOrderId": made.shiprocketOrderId, "shipment.status": "shipment_created",
          ...(made.awbCode && awbFields(made)), "shipment.createdAt": new Date(), "shipment.createdBy": user._id, "shipment.createdByName": user.name,
        },
      }, { action: "Sent to Shiprocket", remarks: `${found ? "Already there: linked. " : ""}Shipment ${made.shipmentId}` });
    });
  },
  "assign-courier": async (order, user, body) => {
    const courierId = Number(body.courierId);
    if (!courierId) throw fail("Choose a courier");
    const { shipmentId, awbCode } = order.shiprocket;
    if (!shipmentId) throw fail("This shipment was made by hand. Book the courier in Shiprocket and add the AWB by hand.");
    return withShiprocket(order, user, { step: "Assign courier", issue: "courier_failed" }, async (record) => {
      const reassign = Boolean(awbCode); // only after a failed pickup
      const earlier = reassign ? null : await shiprocket.findShiprocketOrder(order.orderId);
      if (earlier?.awbCode) return record({ set: awbFields(earlier) }, { action: "Courier assigned", remarks: `Already booked: ${earlier.courierName} ${earlier.awbCode}` });
      const courier = (await couriers(order)).find((c) => c.id === courierId);
      if (!courier) throw new Error("This courier is not available for this parcel any more. Choose another one.");
      const booked = await shiprocket.assignCourier({ shipmentId, courierId, reassign });
      return record({
        set: { ...awbFields({ ...booked, courierName: booked.courierName || courier.name }), "shipment.charge": courier.charge, "shipment.expectedDelivery": courier.date, "fulfillment.status": "packed" },
        unset: ["shipment.label", "shipment.manifest"], // these belong to the old courier
      }, { action: "Courier assigned", remarks: `${booked.courierName || courier.name}, AWB ${booked.awbCode}` });
    });
  },
  label: (order, user) =>
    withShiprocket(order, user, { step: "Generate label", issue: "label_failed" }, async (record) => {
      const url = await shiprocket.createLabel(order.shiprocket.shipmentId);
      return record({ set: { "shipment.status": "label_generated", "shipment.label": { url, at: new Date() } } }, { action: "Label generated" });
    }),
  "schedule-pickup": (order, user, body) => bookPickup(order, user, body.date),
  reschedule: (order, user, body) => bookPickup(order, user, body.date, true),
  manifest: (order, user) =>
    withShiprocket(order, user, { step: "Generate manifest", issue: "shiprocket_failed" }, async (record) => {
      const url = await shiprocket.createManifest({ shipmentIds: [order.shiprocket.shipmentId], shiprocketOrderIds: [order.shiprocket.shiprocketOrderId] });
      return record({ set: manifestFields(url) }, { action: "Manifest generated" });
    }),
  sync: async (order, user) => {
    const next = await syncTracking(order._id).catch((err) => { throw fail(`Shiprocket: ${err.message}`, 502); });
    await writeLog(next, user, { action: "Tracking checked", from: label(order), to: label(next) });
    return next;
  },
};

const manifestFields = (url) => ({ "shipment.manifest": { url, at: new Date() }, "fulfillment.status": "ready_for_handover" });

const couriers = (order) =>
  shiprocket.listCouriers({ shiprocketOrderId: order.shiprocket.shiprocketOrderId, value: Number(order.totalPrice || 0) + Number(order.walletApplied || 0) || Number(order.replacement?.value || 0) });

const indianDay = (d) => new Date(d.getTime() + 5.5 * HOUR).toISOString().slice(0, 10);
const readPickupDay = (value) => {
  const day = clean(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(new Date(day))) throw fail("Choose the pickup date");
  if (day < indianDay(new Date())) throw fail("The pickup date is in the past");
  if (day > indianDay(new Date(Date.now() + 7 * 24 * HOUR))) throw fail("The pickup can be at most a week from now");
  return day;
};

const pickupFields = (order, user, { token, date, day }) => ({
  "shipment.status": "pickup_scheduled",
  "shipment.pickup": {
    token, date: shiprocket.indianTime(date) || shiprocket.indianTime(day), location: process.env.SHIPROCKET_PICKUP_LOCATION || "Home",
    bookedAt: new Date(), byName: user.name, bookings: (order.shipment?.pickup?.bookings || 0) + 1, failures: order.shipment?.pickup?.failures || 0,
  },
  "fulfillment.status": "packed", // a new pickup needs its manifest and handover again
  ...(["Processing", "Packed", "Transfer"].includes(order.status) && { status: "Pickup Scheduled" }),
});

const bookPickup = (order, user, date, retry) => {
  const day = readPickupDay(date);
  const later = day > indianDay(new Date(Date.now() + 24 * HOUR));
  return withShiprocket(order, user, { step: "Schedule pickup", issue: "pickup_failed" }, async (record) => {
    const booked = await shiprocket.requestPickup({
      shipmentId: order.shiprocket.shipmentId, date: later ? day : "",
      status: retry ? "retry" : order.shipment?.pickup?.bookings ? "reassign" : "", // a second booking has to say why
    });
    return record({ set: pickupFields(order, user, { ...booked, day }), unset: ["fulfillment.handover", "shipment.manifest"] },
      { action: retry ? "Pickup rescheduled" : "Pickup scheduled", remarks: [`For ${day}`, booked.token].filter(Boolean).join(". ") });
  });
};

/* When Shiprocket's API does not work, the step is done on Shiprocket's website and written down
   here. Nothing is guessed: the numbers come from there, and tracking still comes from the courier. */
const manualStep = async (order, user, body) => {
  const stage = stageOf(order);
  const remarks = clean(body.remarks);
  if (remarks.length < 5) throw fail("Write why this was done by hand");
  const number = (v, name) => {
    const n = clean(v, 20);
    if (n && !/^\d{4,15}$/.test(n)) throw fail(`${name} is not valid`);
    return n ? Number(n) : null;
  };
  const log = (action) => ({ action: `${action} (by hand)`, remarks });
  const set = { "shipment.manual": true };
  if (["packed", "shipment_created", "pickup_failed"].includes(stage)) {
    const awb = clean(body.awbCode, 40);
    const courierName = clean(body.courierName, 60);
    if (!/^[A-Za-z0-9-]{6,40}$/.test(awb) || !courierName) throw fail("Enter the courier and the AWB number from Shiprocket");
    const shipmentId = number(body.shipmentId, "Shipment ID") || (stage === "shipment_created" && order.shiprocket?.shipmentId);
    const orderId = number(body.shiprocketOrderId, "Shiprocket order ID") || (stage === "shipment_created" && order.shiprocket?.shiprocketOrderId);
    if (await Order.exists({ _id: { $ne: order._id }, $or: [{ "shiprocket.awbCode": awb }, ...(shipmentId ? [{ "shiprocket.shipmentId": shipmentId }] : [])] })) throw fail("Another order already has this shipment", 409);
    return save(order, user, {
      set: {
        ...set, ...awbFields({ awbCode: awb, courierName }), "fulfillment.status": "packed",
        ...(shipmentId && { "shiprocket.shipmentId": shipmentId }), ...(orderId && { "shiprocket.shiprocketOrderId": orderId }),
        ...(!order.shipment?.createdAt && { "shipment.createdAt": new Date(), "shipment.createdBy": user._id, "shipment.createdByName": user.name }),
      },
      // Numbers of a shipment that was replaced must not be used again.
      unset: ["shipment.label", "shipment.manifest", "shipment.error", "shipment.courierId", ...(shipmentId ? [] : ["shiprocket.shipmentId"]), ...(orderId ? [] : ["shiprocket.shiprocketOrderId"])],
    }, log(`Shipment added, AWB ${awb}`));
  }
  if (stage === "awb_assigned") return save(order, user, { set: { ...set, "shipment.status": "label_generated", "shipment.label": { url: "", at: new Date() } }, unset: ["shipment.error"] }, log("Label made"));
  if (stage === "label_generated") {
    if (!order.shipment?.label?.attachedAt) throw fail("Attach the label first");
    const day = readPickupDay(body.date);
    return save(order, user, { set: { ...set, ...pickupFields(order, user, { token: clean(body.token, 100), day }) }, unset: ["shipment.error"] }, log(`Pickup booked for ${day}`));
  }
  return save(order, user, { set: { ...set, ...manifestFields("") }, unset: ["shipment.error"] }, log("Manifest made"));
};
steps.manual = manualStep;

/* ── Tracking ──────────────────────────────────────────── */

/* A shipment only moves to the same or a later part of its journey. Inside a part the newest scan wins. */
const PART = {
  not_created: 0, shipment_created: 0, awb_assigned: 0, label_generated: 0, pickup_scheduled: 0, pickup_failed: 0,
  picked_up: 1, shipped: 2, in_transit: 3, reached_destination: 3, out_for_delivery: 3, undelivered: 3, lost_or_damaged: 3,
  rto_initiated: 4, rto_in_transit: 5, delivered: 6, rto_delivered: 6,
};
const FINAL = ["delivered", "rto_delivered"];
const LEGACY_STATUS = {
  picked_up: "Picked Up", shipped: "Shipped", in_transit: "In Transit", reached_destination: "In Transit", out_for_delivery: "Out For Delivery",
  delivered: "Delivered", rto_initiated: "RTO Initiated", rto_in_transit: "RTO Initiated", rto_delivered: "RTO Delivered",
};
const TRACKING_ISSUES = { pickup_failed: "pickup_failed", undelivered: "delivery_failed", rto_initiated: "rto", lost_or_damaged: "lost_or_damaged" };
const scanKey = (s) => `${s.status}|${s.at.toISOString()}`;

/* Adds scans to an order. The same scans can come twice, late or out of order. */
const applyScans = async (id, scans, { source, reason = "", raw = {} }) => {
  for (let attempt = 0; attempt < 4; attempt++) {
    const order = await withCustomer(Order.findById(id));
    if (!order?.fulfillment?.status || CLOSED.includes(order.status)) return order;
    const known = new Set((order.shipment?.history || []).map((h) => h.key));
    let fresh = [];
    for (const scan of scans) if (!known.has(scanKey(scan))) { known.add(scanKey(scan)); fresh.push({ ...scan, key: scanKey(scan), source }); }

    // Walk through the new scans in time order and keep those that move the shipment on
    let status = stateOf(order).shipmentStatus;
    const booked = order.shipment?.pickup?.bookedAt; // an old failure says nothing about a new booking
    let last = order.shipment?.lastEventAt || null;
    const reached = [];
    for (const scan of fresh) {
      const to = scan.status === "cancelled" ? "pickup_failed" : scan.status;
      if (!(to in PART) || ["awb_assigned", "label_generated"].includes(to) || FINAL.includes(status)) continue;
      if (PART[to] < PART[status] || (PART[to] === PART[status] && last && scan.at < last)) continue;
      if (PART[to] === 0 && (!booked || scan.at < booked)) continue;
      if (status.startsWith("rto") && !to.startsWith("rto")) continue;
      last = scan.at;
      if (to !== status) reached.push({ to, scan });
      status = to;
    }
    fresh = fresh.filter((scan) => !scan.untimed || reached.some((r) => r.scan === scan));

    const set = { "shiprocket.lastSyncAt": new Date(), "shiprocket.trackingUpdatedAt": new Date(), ...raw };
    if (last) set["shipment.lastEventAt"] = last;
    const was = stateOf(order).shipmentStatus;
    if (status !== was) {
      set["shipment.status"] = status;
      const when = (test) => reached.find((r) => test(r.to))?.scan.at;
      if (COLLECTED.includes(status) && !COLLECTED.includes(was)) Object.assign(set, { "shipment.pickedUpAt": when((s) => COLLECTED.includes(s)), "fulfillment.status": "handed_over" });
      if (status === "pickup_failed") Object.assign(set, {
        "shipment.pickup.reason": reason || reached.at(-1).scan.label || "The courier did not collect the parcel", "shipment.pickup.failures": (order.shipment?.pickup?.failures || 0) + 1,
      });
      if (LEGACY_STATUS[status]) set.status = LEGACY_STATUS[status];
      if (status === "delivered") {
        const at = when((s) => s === "delivered");
        Object.assign(set, { isDelivered: true, deliveredAt: order.deliveredAt || at, "fulfillment.orderStatus": "completed" });
        if (COD.test(order.paymentMethod) && !order.isPaid) Object.assign(set, { isPaid: true, paidAt: at, paymentStatus: "paid" });
      }
    }
    try {
      const next = await save(order, null, { set, ...(fresh.length && { push: { "shipment.history": { $each: fresh.map(({ key, status: s, label: l, location, at }) => ({ key, status: s, label: l, location, at, source })) } } }) },
        status !== was ? { action: "Courier update", remarks: [reached.at(-1).scan.label, reason].filter(Boolean).join(". "), ...(TRACKING_ISSUES[status] && { issue: TRACKING_ISSUES[status] }) } : null);
      if (status !== was) {
        if (status === "out_for_delivery") notifyFulfillmentWhatsApp(next, "outForDelivery");
        if (["undelivered", "lost_or_damaged"].includes(status)) notifyFulfillmentWhatsApp(next, "exception");
        if (TRACKING_ISSUES[status]) alertStaff(next, TRACKING_ISSUES[status], reason || reached.at(-1).scan.label);
      }
      return next;
    } catch (err) {
      if (err.status !== 409) throw err; // 409: changed meanwhile, read it again
    }
  }
  throw fail("The order kept changing. Try again.", 409);
};

/* The status on its own, for updates that come without scans. It has no real time, so it is
   kept only when it says something new. */
const statusScan = (scans, status, text, at) =>
  status && !scans.some((s) => s.status === status) ? [...scans, { status, label: text, location: "", at: at || new Date(), untimed: true }].sort((a, b) => a.at - b.at) : scans;

const syncTracking = async (id) => {
  const order = await Order.findById(id).select("status fulfillment shipment shiprocket").lean();
  const { awbCode, shipmentId } = order?.shiprocket || {};
  if (!awbCode && !shipmentId) throw fail("This order has no shipment yet");
  const answer = await (awbCode ? shiprocket.getTrackingByAwb(awbCode) : shiprocket.getTrackingByShipment(shipmentId)).catch((err) => { throw shiprocket.shiprocketReason(err); });
  const data = answer?.tracking_data || {};
  const latest = data.shipment_track?.[0] || {};
  const scans = readableScans(data.shipment_track_activities);
  const status = shiprocket.shipmentStatusOf(data.shipment_status);
  return applyScans(id, statusScan(scans, status, latest.current_status || ""), {
    source: "sync",
    raw: {
      ...(latest.current_status && { "shiprocket.trackingStatus": latest.current_status, "shiprocket.rawTracking": data }),
      ...(Number(data.shipment_status) && { "shiprocket.trackingStatusCode": Number(data.shipment_status) }),
    },
  });
};
const readableScans = (list) => shiprocket.readScans(list);

/* One update sent by Shiprocket's webhook. */
const applyWebhook = async (body) => {
  const awb = clean(body?.awb, 60);
  if (!awb || Number(body.is_return) === 1) return null;
  const order = await Order.findOne({ "shiprocket.awbCode": awb, "fulfillment.status": { $ne: null } }).lean();
  if (!order) return null;
  const time = String(body.current_timestamp || "").replace(/^(\d{2}) (\d{2}) (\d{4})/, "$3-$2-$1"); // it comes as 23 05 2023 11:43:52
  const status = shiprocket.shipmentStatusOf(body.shipment_status_id);
  const scans = statusScan(readableScans(body.scans), status, clean(body.shipment_status, 60), shiprocket.indianTime(body.date) || shiprocket.indianTime(time));
  const text = clean(body.shipment_status, 60);
  const activities = Array.isArray(body.scans) && body.scans.length ? [...body.scans].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 100) : null;
  return applyScans(order._id, scans, {
    source: "webhook",
    reason: clean((status === "pickup_failed" && body.pickup_exception_reason) || (status === "undelivered" && body.undelivered_reason) || "", 200),
    raw: {
      ...(text && { "shiprocket.trackingStatus": text, "shiprocket.trackingStatusCode": Number(body.shipment_status_id) || null }),
      ...(activities && { "shiprocket.rawTracking.shipment_track_activities": activities }),
    },
  });
};

const SYNCED = ["pickup_scheduled", "pickup_failed", ...COLLECTED.filter((s) => !FINAL.includes(s))];
const syncOpenShipments = async (limit = 100) => {
  const orders = await Order.find({ "shipment.status": { $in: SYNCED }, "fulfillment.status": { $ne: null }, status: { $nin: [...CLOSED, "Delivered"] } })
    .sort({ "shiprocket.lastSyncAt": 1 }).limit(limit).select("_id orderId").lean();
  for (const { _id, orderId } of orders) await syncTracking(_id).catch((err) => console.error(`Tracking of ${orderId} failed:`, err.message));
};

/* ── One step on one order ─────────────────────────────── */

const run = async (id, user, action, body = {}, photo = "") => {
  if (action === "claim") return claim(id, user);
  const work = steps[action] || shipping[action];
  if (!work) throw fail("Unknown action", 404);
  const order = await load(id);
  allow(order, user, action);
  return work(order, user, body, photo);
};

/* The same step on several orders, one after the other; one failure does not stop the rest. */
const runMany = async (ids, user, action, body) => {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))];
  if (!list.length || list.length > 50) throw fail("Choose between 1 and 50 orders");
  const results = [];
  for (const id of list) {
    try {
      const order = await run(id, user, action, body);
      results.push({ id, orderId: order.orderId, ok: true });
    } catch (err) {
      results.push({ id, ok: false, message: err.status ? err.message : "Something went wrong" });
      if (!err.status) console.error("Bulk fulfillment step failed:", err);
    }
  }
  return results;
};

/* One manifest PDF for several parcels. */
const manifestMany = async (ids, user) => {
  const orders = [];
  const results = [];
  for (const id of [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, 50)) {
    try {
      const order = await load(id);
      allow(order, user, "manifest");
      if (!order.shiprocket?.shipmentId) throw fail("Made by hand: add its manifest by hand");
      orders.push(order);
    } catch (err) {
      results.push({ id, ok: false, message: err.message });
    }
  }
  if (!orders.length) return { url: "", results };
  if (orders.length === 1) {
    const order = await run(orders[0]._id, user, "manifest");
    return { url: order.shipment.manifest.url, results: [...results, { id: String(order._id), orderId: order.orderId, ok: true }] };
  }
  let url;
  try {
    url = await shiprocket.createManifest({ shipmentIds: orders.map((o) => o.shiprocket.shipmentId), shiprocketOrderIds: orders.map((o) => o.shiprocket.shiprocketOrderId) });
  } catch (err) {
    throw fail(`Shiprocket: ${err.message}`, 502);
  }
  for (const order of orders) {
    const next = await save(order, user, { set: manifestFields(url), unset: ["shipment.error"] }, { action: "Manifest generated", remarks: `Together with ${orders.length - 1} more` }).catch((err) => err);
    results.push(next instanceof Error ? { id: String(order._id), ok: false, message: next.message } : { id: String(order._id), orderId: order.orderId, ok: true });
  }
  return { url, results };
};

const listCouriers = async (id, user) => {
  const order = await load(id);
  allow(order, user, "assign-courier");
  if (!order.shiprocket?.shiprocketOrderId) throw fail("This shipment was made by hand. Book the courier in Shiprocket.");
  try {
    return await couriers(order);
  } catch (err) {
    throw fail(`Shiprocket: ${err.message}`, 502);
  }
};

module.exports = {
  ROLE, COD, CLOSED, COLLECTED, PAYABLE, ISSUES, MERCH_ISSUES, STATUS_LABELS, fail, ago, dayStart, clean, isAdmin, isOwner,
  stateOf, stageOf, actionsFor, load, stockFor, checkPayment, run, runMany, manifestMany, reassign, listCouriers,
  syncTracking, syncOpenShipments, applyWebhook,
};
