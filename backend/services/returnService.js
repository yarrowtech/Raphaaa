const mongoose = require("mongoose");
const ReturnRequest = require("../models/ReturnRequest");
const Order = require("../models/Order");
const Payment = require("../models/payment");
const Product = require("../models/Product");
const User = require("../models/User");
const razorpay = require("../config/razorpay");
const { earnCredit } = require("./walletService");
const { enqueueJob } = require("./jobQueue");
const { createShiprocketReturnOrder, assignReturnCourier } = require("../utils/shiprocket");

const DAY = 24 * 60 * 60 * 1000;
const DEFAULT_DAYS = 7;
const DAMAGE_REPORT_MS = 48 * 60 * 60 * 1000;
const STUCK_MS = 2 * 60 * 1000;
const OUR_FAULT = ["damaged", "defective", "wrong_item"]; // these need photos
const REASONS = {
  damaged: "Item is damaged",
  defective: "Item is defective",
  wrong_item: "Wrong item received",
  size_issue: "Size does not fit",
  quality_issue: "Quality is not as expected",
  changed_mind: "Changed my mind",
  other: "Other",
};

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const money = (n) => Math.round((Number(n) || 0) * 100) / 100;
const rupees = (n) => `₹${money(n).toLocaleString("en-IN")}`;
const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const clean = (v, max) => String(v || "").trim().slice(0, max);
const itemKey = (it) => `${it.productId}-${it.sku || ""}-${it.size || ""}-${it.color || ""}`;

/* ── Stock ─────────────────────────────────────────────── */

/* The part of a product that holds the stock of one colour and size (null = not found). */
const findVariant = (product, { size, color, sku }) => {
  if (product.colorVariants?.length) {
    const colour = product.colorVariants.find((c) => same(c.color, color) || same(c.colorName, color));
    return colour?.sizes?.find((s) => same(s.size, size))
      || (sku && product.colorVariants.flatMap((c) => c.sizes).find((s) => same(s.sku, sku))) || null;
  }
  if (product.variants?.length) {
    return product.variants.find((v) => same(v.color, color) && same(v.size, size))
      || (sku && product.variants.find((v) => same(v.sku, sku))) || null;
  }
  return product;
};

const changeStock = async (item, by, session) => {
  const product = await Product.findById(item.productId).session(session || null);
  const variant = product && findVariant(product, item);
  if (!variant) throw fail(`${item.name} is not in the shop any more`);
  const next = Number(variant.countInStock || 0) + by;
  if (next < 0) throw fail(`${item.name} is out of stock in the chosen size or colour`);
  variant.countInStock = next;
  if (product.colorVariants?.length) product.countInStock = product.colorVariants.reduce((n, c) => n + c.sizes.reduce((m, s) => m + Number(s.countInStock || 0), 0), 0);
  else if (product.variants?.length) product.countInStock = product.variants.reduce((n, v) => n + Number(v.countInStock || 0), 0);
  await product.save({ session, validateModifiedOnly: true }); // old products may miss newer required fields
  return variant.sku || product.sku || "";
};

/* Colours and sizes the customer can swap to. */
const exchangeOptions = (product) => {
  if (!product || product.isPublished === false) return [];
  const list = product.colorVariants?.length
    ? product.colorVariants.flatMap((c) => c.sizes.map((s) => ({ color: c.color, colorName: c.colorName || c.color, size: s.size, stock: Number(s.countInStock || 0) })))
    : (product.variants || []).map((v) => ({ color: v.color || "", colorName: v.color || "", size: v.size || "", stock: Number(v.countInStock || 0) }));
  return list.filter((o) => o.stock > 0);
};

/* ── What can be returned ──────────────────────────────── */

const paidFor = (order) => money(Number(order.totalPrice || 0) + Number(order.walletApplied || 0));

/* What the customer really paid per rupee of goods: coupons are shared over the items,
   and delivery charges are not part of it. */
const paidShare = (order) => {
  const goods = order.orderItems.reduce((n, it) => n + it.price * it.quantity, 0);
  if (!goods) return 0;
  const net = goods - Number(order.couponSnapshot?.totalDiscount || 0);
  return Math.max(0, Math.min(net, paidFor(order), goods)) / goods;
};

/* Pieces of each order line that already have a request. A rejected request still counts,
   so it can't simply be sent again; only one the customer cancelled is forgotten. */
const claimedQuantities = (requests) => {
  const claimed = new Map();
  for (const r of requests) {
    if (r.status === "cancelled") continue;
    for (const it of r.items) claimed.set(itemKey(it), (claimed.get(itemKey(it)) || 0) + it.quantity);
  }
  return claimed;
};

const getEligibility = async (order, now = new Date()) => {
  const requests = await ReturnRequest.find({ order: order._id }).lean();
  const claimed = claimedQuantities(requests);
  const products = await Product.find({ _id: { $in: order.orderItems.map((it) => it.productId) } });
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const deliveredAt = new Date(order.deliveredAt || order.updatedAt || order.createdAt);
  const share = paidShare(order);
  const replacement = Boolean(order.replacement?.returnRequest);

  const items = order.orderItems.map((it) => {
    const product = byId.get(String(it.productId));
    const policy = product?.returnPolicy || {};
    const days = policy.eligible === false ? 0 : Number.isFinite(Number(policy.days ?? DEFAULT_DAYS)) ? Math.max(0, Number(policy.days ?? DEFAULT_DAYS)) : DEFAULT_DAYS;
    const deadline = new Date(deliveredAt.getTime() + days * DAY);
    const used = Math.min(it.quantity, claimed.get(itemKey(it)) || 0);
    if (used) claimed.set(itemKey(it), claimed.get(itemKey(it)) - used);
    const left = it.quantity - used;
    const problem = order.status !== "Delivered" ? "This order is not delivered yet"
      : days === 0 ? "This product can't be returned or exchanged"
      : now > deadline ? `The ${days}-day return period has ended`
      : left < 1 ? "A return was already requested" : "";
    return {
      key: itemKey(it), productId: it.productId, name: it.name, image: it.image, size: it.size || "", color: it.color || "", sku: it.sku || "",
      price: it.price, quantity: it.quantity, returnable: problem ? 0 : left, problem, days, deadline,
      refundEach: money(it.price * share),
      options: problem ? [] : exchangeOptions(product),
    };
  });
  return {
    items,
    canReturn: items.some((it) => it.returnable > 0),
    onlyExchange: replacement, // a free replacement has no money to give back
    needsRefundAccount: !replacement && order.totalPrice > 0 && !(await onlinePaymentId(order)),
    deliveredAt,
    damageReportUntil: new Date(deliveredAt.getTime() + DAMAGE_REPORT_MS),
  };
};

/* ── Creating a request ────────────────────────────────── */

const readAccount = (raw) => {
  const a = raw || {};
  if (a.method === "upi") {
    const upiId = clean(a.upiId, 80);
    if (!/^[\w.-]{2,}@[a-z][a-z0-9.-]+$/i.test(upiId)) throw fail("Enter a valid UPI ID, like name@bank");
    return { method: "upi", upiId };
  }
  if (a.method === "bank") {
    const account = { method: "bank", accountName: clean(a.accountName, 80), accountNumber: clean(a.accountNumber, 20).replace(/\s/g, ""), ifsc: clean(a.ifsc, 11).toUpperCase() };
    if (!account.accountName || !/^\d{9,18}$/.test(account.accountNumber)) throw fail("Enter the account holder's name and a valid account number");
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(account.ifsc)) throw fail("Enter a valid IFSC code");
    return account;
  }
  throw fail("Choose where we should send your refund");
};

/* Checks everything and returns an unsaved request. */
const prepareRequest = async ({ order, user, body, photoCount }) => {
  const exchange = body.requestType === "replace";
  const code = String(body.damageType || "");
  if (!REASONS[code]) throw fail("Please choose a reason");
  const details = clean(body.damageDescription, 1000);
  if (code === "other" && !details) throw fail("Please tell us the reason");
  if (OUR_FAULT.includes(code) && !photoCount) throw fail("Please add at least one photo of the problem");

  const eligible = await getEligibility(order);
  if (eligible.onlyExchange && !exchange) throw fail("A free replacement can be exchanged, but not refunded");
  const picked = (Array.isArray(body.items) ? body.items : []).filter((p) => Number(p?.quantity) > 0);
  if (!picked.length) throw fail("Please choose at least one item");

  const items = [];
  let expected = 0;
  const seen = new Set();
  for (const p of picked) {
    const it = eligible.items.find((e) => e.key === p.key && !seen.has(e));
    if (!it) throw fail("This item is not part of the order");
    seen.add(it);
    if (it.problem) throw fail(`${it.name}: ${it.problem}`);
    const quantity = Number(p.quantity);
    if (!Number.isInteger(quantity) || quantity > it.returnable) throw fail(`You can return up to ${it.returnable} of ${it.name}`);
    const item = { orderItemId: it.key, productId: it.productId, name: it.name, image: it.image, quantity, sku: it.sku, price: it.price, size: it.size, color: it.color, reason: REASONS[code] };
    if (exchange && it.options.length) {
      const option = it.options.find((o) => same(o.size, p.exchangeSize) && same(o.color, p.exchangeColor));
      if (!option) throw fail(`Choose the size and colour you want for ${it.name}`);
      if (option.stock < quantity) throw fail(`Only ${option.stock} left of ${it.name} in that size and colour`);
      item.exchangeSize = option.size;
      item.exchangeColor = option.color;
    } else if (exchange) {
      const product = await Product.findById(it.productId);
      const plain = product && !product.colorVariants?.length && !product.variants?.length;
      if (!plain || Number(product.countInStock || 0) < quantity) throw fail(`${it.name} is out of stock, so it can't be exchanged. You can return it instead`);
    }
    expected += it.refundEach * quantity;
    items.push(item);
  }

  const now = new Date();
  const days = Math.min(...[...seen].map((it) => it.days));
  return new ReturnRequest({
    order: order._id,
    user: user._id,
    requestType: exchange ? "replace" : "return",
    reason: REASONS[code],
    damageType: code,
    damageDescription: details,
    lateReport: OUR_FAULT.includes(code) && now > eligible.damageReportUntil,
    items,
    policyWindowDays: days,
    policyDeadlineAt: new Date(eligible.deliveredAt.getTime() + days * DAY),
    refundAccount: !exchange && eligible.needsRefundAccount ? readAccount(body.refundAccount) : undefined,
    refund: { expectedAmount: money(Math.min(expected, paidFor(order))) },
    expectedResolutionDate: new Date(now.getTime() + 10 * DAY),
    timeline: [{ status: "requested", note: "Request sent", by: user._id, at: now }],
  });
};

/* Two requests sent at the same moment could both pass the checks: the later one is dropped. */
const saveRequest = async (doc, order) => {
  await doc.save();
  const claimed = claimedQuantities(await ReturnRequest.find({ order: order._id, _id: { $lte: doc._id } }).lean());
  const ordered = claimedQuantities([{ status: "", items: order.orderItems }]);
  if (doc.items.some((it) => (claimed.get(itemKey(it)) || 0) > (ordered.get(itemKey(it)) || 0))) {
    await ReturnRequest.deleteOne({ _id: doc._id });
    throw fail("A return was already requested for this item");
  }
  await notify(doc, "requested");
  return doc;
};

/* ── Messages ──────────────────────────────────────────── */

const SITE = String(process.env.FRONTEND_URL || "https://www.raphaaa.com").split(",")[0].trim().replace(/\/$/, "");
const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const MESSAGES = {
  requested: (r) => [`We got your ${r.kind} request`, "Our team will check it and reply soon."],
  approved: (r) => [`Your ${r.kind} request is approved`, "We will pick the item up from your delivery address. Please keep it unused, with its tags and packaging."],
  pickup_scheduled: (r) => ["Your pickup is booked", `${r.courier || "Our courier"} will collect the item from your delivery address.${r.awb ? ` Tracking number: ${r.awb}.` : ""}`],
  rejected: (r) => [`Your ${r.kind} request was not approved`, r.note],
  received_at_warehouse: () => ["We received your item", "We are checking it now."],
  inspection_failed: (r) => [`We could not accept your ${r.kind}`, r.note],
  refund_completed: (r) => ["Your refund is sent", `We sent ${r.refund}. ${r.manual ? `Reference: ${r.reference}.` : "It can take 5–10 working days to show in your account."}`],
  replacement_processing: () => ["Your replacement is being packed", "It is free. You can follow it in My Orders."],
};

/* Emails never stop the return itself. */
const notify = async (doc, status, note = "") => {
  try {
    const build = MESSAGES[status];
    if (!build) return;
    const [order, user] = await Promise.all([Order.findById(doc.order).select("orderId").lean(), User.findById(doc.user).select("name email").lean()]);
    const [title, text] = build({
      kind: doc.requestType === "replace" ? "exchange" : "return", note,
      courier: doc.shiprocketReverse?.courierName, awb: doc.shiprocketReverse?.awbCode,
      refund: rupees(doc.refund?.amount), reference: doc.refund?.reference, manual: doc.refund?.manualAmount > 0,
    });
    const list = doc.items.map((it) => `<li>${escapeHtml(it.name)} × ${it.quantity}</li>`).join("");
    const mail = (to, subject, intro, link) => enqueueJob("send_email", {
      to, subject, message: `${intro}<ul>${list}</ul><a href="${SITE}${link}">Open</a>`,
    }, { maxAttempts: 6 });
    if (user?.email) await mail(user.email, `${title} – Order #${order?.orderId}`, `Hi ${escapeHtml(user.name || "there")},<br/><br/><strong>${escapeHtml(title)}</strong><br/>${escapeHtml(text)}`, `/order/${doc.order}`);
    if (status === "requested") {
      const admins = await User.find({ role: "admin" }).select("email").lean();
      for (const a of admins) if (a.email) await mail(a.email, `New ${doc.requestType === "replace" ? "exchange" : "return"} request – #${order?.orderId}`, `${escapeHtml(user?.name || "A customer")}: ${escapeHtml(doc.reason)}`, "/admin/returns");
    }
  } catch (err) {
    console.error("Return email failed:", err.message);
  }
};

/* ── Steps ─────────────────────────────────────────────── */

/* Which step may follow which. Refund, replacement and pickup booking have their own functions. */
const STEPS = {
  approve: { from: ["requested", "rejected"], to: "approved", note: "Request approved" },
  reject: { from: ["requested", "approved"], to: "rejected", needsNote: true },
  pickup: { from: ["approved"], to: "pickup_scheduled", note: "Pickup arranged" },
  "picked-up": { from: ["approved", "pickup_scheduled"], to: "picked_up", note: "Item picked up" },
  received: { from: ["approved", "pickup_scheduled", "picked_up", "in_transit_to_warehouse"], to: "received_at_warehouse", note: "Item received at our warehouse" },
  "inspection-passed": { from: ["received_at_warehouse", "inspection_failed"], to: "inspection_passed", note: "Item checked and accepted" },
  "inspection-failed": { from: ["received_at_warehouse", "inspection_passed"], to: "inspection_failed", needsNote: true },
};

/* Moves a request one step on. Done in one database call, so two clicks can't both count. */
const move = async (id, from, to, { note = "", by, set = {}, filter = {} } = {}) => {
  const doc = await ReturnRequest.findOneAndUpdate(
    { _id: id, status: { $in: from }, ...filter },
    { $set: { status: to, ...set }, $push: { timeline: { status: to, note, by, at: new Date() } } },
    { new: true }
  );
  if (doc) return doc;
  const now = await ReturnRequest.findById(id).select("status").lean();
  if (!now) throw fail("Return request not found", 404);
  throw fail(`This can't be done while the request is "${now.status.replaceAll("_", " ")}"`, 409);
};

const step = async (id, action, body = {}, by) => {
  const { from, to, needsNote, note: usual } = STEPS[action];
  const note = clean(body.note, 500);
  if (needsNote && !note) throw fail("Please write a reason for the customer");
  const set = {};
  if (note) set.adminNote = note;
  if (action === "pickup") {
    if (body.courierName) set["shiprocketReverse.courierName"] = clean(body.courierName, 60);
    if (body.awbCode) set["shiprocketReverse.awbCode"] = clean(body.awbCode, 40);
  }
  // A refund that is being sent, or was sent, can't be taken back by failing the check.
  const filter = to === "inspection_failed" ? { "refund.status": { $in: ["none", null] }, restocked: { $ne: true } } : {};
  let doc = await move(id, from, to, { note: note || usual, by, set, filter });

  if (action === "inspection-passed" && body.restock) {
    const claimed = await ReturnRequest.findOneAndUpdate({ _id: id, restocked: { $ne: true } }, { $set: { restocked: true } }, { new: true });
    for (const it of claimed ? doc.items : []) {
      await changeStock(it, it.quantity).catch((err) => console.error("Restock failed:", it.name, err.message));
    }
    doc = claimed || doc;
  }
  await notify(doc, to, note);
  return action === "approve" && body.bookPickup !== false ? bookPickup(id, by) : doc;
};

/* Books a Shiprocket pickup. When that fails the request stays approved, with the reason. */
const bookPickup = async (id, by) => {
  const now = new Date();
  const doc = await ReturnRequest.findOneAndUpdate(
    { _id: id, status: "approved", $or: [{ "shiprocketReverse.lastSyncAt": null }, { "shiprocketReverse.lastSyncAt": { $lt: new Date(now - 60 * 1000) } }, { "shiprocketReverse.syncError": { $nin: ["", null] } }] },
    { $set: { "shiprocketReverse.lastSyncAt": now, "shiprocketReverse.syncError": "" } },
    { new: true }
  );
  if (!doc) throw fail("The pickup is being booked, or this request is not waiting for one", 409);
  try {
    let { shipmentId } = doc.shiprocketReverse;
    if (!shipmentId) {
      const order = await Order.findById(doc.order).populate("user", "name email addresses");
      const made = await createShiprocketReturnOrder({ order, returnRequest: doc });
      shipmentId = made.shipmentId;
      await ReturnRequest.updateOne({ _id: id }, { $set: { "shiprocketReverse.returnOrderId": made.returnOrderId, "shiprocketReverse.shipmentId": shipmentId, "shiprocketReverse.rawResponse": made.rawResponse } });
    }
    const { awbCode, courierName } = await assignReturnCourier(shipmentId);
    const next = await move(id, ["approved"], "pickup_scheduled", { note: "Pickup booked with Shiprocket", by, set: { "shiprocketReverse.awbCode": awbCode, "shiprocketReverse.courierName": courierName } });
    await notify(next, "pickup_scheduled");
    return next;
  } catch (err) {
    return ReturnRequest.findByIdAndUpdate(id, { $set: { "shiprocketReverse.syncError": err.message } }, { new: true });
  }
};

const cancelByCustomer = (id, userId) =>
  move(id, ["requested", "approved"], "cancelled", { note: "Cancelled by you", by: userId, filter: { user: userId, "shiprocketReverse.shipmentId": null } });

/* ── Money ─────────────────────────────────────────────── */

const onlinePaymentId = async (order) => {
  if (order.paymentMethod === "cash_on_delivery" || order.paymentMethod === "Replacement") return "";
  const payment = await Payment.findOne({ orderId: order._id, razorpayPaymentId: { $nin: ["", null] } }).lean();
  const id = payment?.razorpayPaymentId || order.paymentResult?.id || "";
  return /^pay_/.test(id) ? id : "";
};

/* Sends money back the way it came: first the online payment, then the wallet. What was paid
   in cash is paid out by the admin, who gives its reference. `key` marks the refund at
   Razorpay, so trying again after a lost answer never pays twice. */
const payBack = async ({ order, key, amount, walletUsed = 0, reference = "", remember }) => {
  const paymentId = await onlinePaymentId(order);
  let left = money(amount);
  const sent = { amount: left, onlineAmount: 0, walletAmount: 0, manualAmount: 0, reference: clean(reference, 80) };

  if (paymentId) {
    const { items = [] } = await razorpay.payments.fetchMultipleRefund(paymentId);
    const earlier = items.find((r) => r.notes?.refund_key === key && r.status !== "failed");
    const payment = await razorpay.payments.fetch(paymentId);
    const available = money((payment.amount - Number(payment.amount_refunded || 0)) / 100);
    sent.onlineAmount = earlier ? money(earlier.amount / 100) : Math.min(left, available);
    if (sent.onlineAmount > left) left = sent.amount = sent.onlineAmount; // more was already sent than asked for now
    sent.walletAmount = Math.min(money(left - sent.onlineAmount), Math.max(0, money(Number(order.walletApplied || 0) - walletUsed)));
    left = money(left - sent.onlineAmount - sent.walletAmount);
    if (left > 0.01) throw fail(`Only ${rupees(sent.onlineAmount + sent.walletAmount)} of this order is left to refund`);
    await remember?.(sent);
    if (earlier) sent.reference = earlier.id;
    else if (sent.onlineAmount > 0) {
      const refund = await razorpay.payments.refund(paymentId, { amount: Math.round(sent.onlineAmount * 100), notes: { refund_key: key, order_id: String(order._id) } });
      sent.reference = refund.id;
      const refunded = money(payment.amount / 100 - available + sent.onlineAmount);
      await Payment.updateOne({ orderId: order._id, razorpayPaymentId: paymentId }, {
        $set: { refundedAmount: refunded, refundId: refund.id, refundedAt: new Date(), ...(refunded >= money(payment.amount / 100) - 0.01 && { status: "refunded" }) },
      });
    }
  } else {
    sent.walletAmount = Math.min(left, Math.max(0, money(Number(order.walletApplied || 0) - walletUsed)));
    sent.manualAmount = money(left - sent.walletAmount);
    if (sent.manualAmount > 0 && !sent.reference) throw fail("Send the money first, then enter its UPI or bank reference number");
    await remember?.(sent);
  }
  if (sent.walletAmount > 0) {
    await earnCredit({ userId: order.user, amount: sent.walletAmount, refType: "refund", refId: key, note: `Refund for order ${order.orderId}` });
  }
  return sent;
};

const razorpayReason = (err) => err?.error?.description || err.message;

const refundRequest = async (id, body = {}, by) => {
  const idle = { $in: ["none", "failed", null] };
  const doc = await ReturnRequest.findOneAndUpdate(
    { _id: id, status: "inspection_passed", $or: [{ "refund.status": idle }, { "refund.status": "processing", "refund.startedAt": { $lt: new Date(Date.now() - STUCK_MS) } }] },
    { $set: { "refund.status": "processing", "refund.startedAt": new Date(), "refund.error": "" } },
    { new: true }
  );
  if (!doc) throw fail("The refund is being sent already, or the item was not checked yet", 409);

  try {
    const order = await Order.findById(doc.order);
    const others = await ReturnRequest.find({ order: doc.order, _id: { $ne: doc._id }, "refund.status": { $in: ["processing", "completed"] } }).lean();
    const used = (k) => others.reduce((n, r) => n + Number(r.refund?.[k] || 0), 0);
    const amount = money(body.amount ?? doc.refund.expectedAmount);
    const limit = money(paidFor(order) - used("amount"));
    if (!(amount > 0)) throw fail("Enter the refund amount");
    if (amount > limit) throw fail(`The most that can be refunded for this order is ${rupees(limit)}`);
    const note = clean(body.note, 500);
    if (amount < doc.refund.expectedAmount && !note) throw fail("Tell the customer why the refund is less than expected");

    const sent = await payBack({
      order, key: `return_${doc._id}`, amount, walletUsed: used("walletAmount"), reference: body.reference,
      remember: (part) => ReturnRequest.updateOne({ _id: doc._id }, { $set: { "refund.amount": part.amount, "refund.walletAmount": part.walletAmount } }),
    });
    const now = new Date();
    const text = `${rupees(sent.amount)} refunded${note ? `. ${note}` : ""}`;
    const done = await move(id, ["inspection_passed"], "refund_completed", { note: text, by, set: {
      "refund.status": "completed", "refund.completedAt": now, "refund.note": note, "refund.amount": sent.amount, "refund.onlineAmount": sent.onlineAmount,
      "refund.walletAmount": sent.walletAmount, "refund.manualAmount": sent.manualAmount, "refund.reference": sent.reference,
    } });

    // The order counts as refunded once every piece of it was.
    const back = claimedQuantities([...others.filter((r) => r.status === "refund_completed"), done]);
    const all = order.orderItems.every((it) => (back.get(itemKey(it)) || 0) >= it.quantity);
    await Order.updateOne({ _id: order._id }, { $set: {
      refundTimeline: { status: "completed", initiatedAt: doc.createdAt, processedAt: now, completedAt: now, note: text },
      ...(all && { status: "Refunded", paymentStatus: "refunded" }),
    } });
    await notify(done, "refund_completed");
    return done;
  } catch (err) {
    const reason = razorpayReason(err);
    await ReturnRequest.updateOne({ _id: id, "refund.status": "processing" }, { $set: { "refund.status": "failed", "refund.error": reason } });
    throw fail(reason, err.status || 502);
  }
};

/* Cancelled orders whose money was not sent back yet. The wallet part of an online order
   is only taken once it is paid; that of a cash on delivery order when it is placed. */
const cancelledFilter = { status: "Cancelled", "refundTimeline.status": { $ne: "completed" }, $or: [{ isPaid: true }, { paymentMethod: "cash_on_delivery", walletApplied: { $gt: 0 } }] };
const cancelledToRefund = () =>
  Order.find(cancelledFilter).select("orderId totalPrice walletApplied paymentMethod isPaid cancellation refundTimeline createdAt user shippingAddress")
    .populate("user", "name email").sort({ createdAt: -1 }).limit(200).lean();

const refundCancelledOrder = async (orderId, body = {}) => {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, ...cancelledFilter, $and: [{ $or: [{ refundStartedAt: null }, { refundStartedAt: { $lt: new Date(Date.now() - STUCK_MS) } }] }] },
    { $set: { refundStartedAt: new Date() } },
    { new: true }
  );
  if (!order) throw fail("This order has no refund waiting, or it is being sent already", 409);
  try {
    let amount = money((order.isPaid ? order.totalPrice : 0) + Number(order.walletApplied || 0));
    const paymentId = await onlinePaymentId(order);
    if (paymentId) {
      // Part of it, or all, may have been refunded in the Razorpay dashboard.
      const { items = [] } = await razorpay.payments.fetchMultipleRefund(paymentId);
      const elsewhere = items.filter((r) => r.notes?.refund_key !== `cancel_${order._id}` && r.status !== "failed").reduce((n, r) => n + r.amount / 100, 0);
      amount = money(Math.max(0, amount - elsewhere));
    }
    const sent = amount > 0 ? await payBack({ order, key: `cancel_${order._id}`, amount, reference: body.reference }) : { amount: 0 };
    const now = new Date();
    const note = sent.amount ? `${rupees(sent.amount)} refunded${sent.reference ? ` (${sent.reference})` : ""}` : "Was already refunded";
    return await Order.findByIdAndUpdate(orderId, { $set: {
      refundTimeline: { status: "completed", initiatedAt: order.refundTimeline?.initiatedAt || now, processedAt: now, completedAt: now, note },
      paymentStatus: "refunded",
    }, $unset: { refundStartedAt: "" } }, { new: true });
  } catch (err) {
    await Order.updateOne({ _id: orderId }, { $unset: { refundStartedAt: "" } });
    throw fail(razorpayReason(err), err.status || 502);
  }
};

/* ── Exchange ──────────────────────────────────────────── */

/* Creates the free order that sends the new item. It then ships like any other order. */
const createReplacement = async (id, by) => {
  const doc = await move(id, ["inspection_passed"], "replacement_processing", {
    note: "Replacement is being packed", by, filter: { requestType: "replace", "refund.status": { $in: ["none", "failed", null] } },
  });
  const session = await mongoose.startSession();
  try {
    let next;
    await session.withTransaction(async () => {
      const original = await Order.findById(doc.order).session(session);
      const orderItems = [];
      for (const it of doc.items) {
        const wanted = { ...it.toObject(), size: it.exchangeSize || it.size, color: it.exchangeColor || it.color, sku: it.exchangeSize || it.exchangeColor ? "" : it.sku };
        const sku = await changeStock(wanted, -it.quantity, session);
        const line = original.orderItems.find((o) => itemKey(o) === itemKey(it));
        orderItems.push({ productId: it.productId, name: it.name, image: it.image || line?.image || "/no-image.png", price: 0, quantity: it.quantity, size: wanted.size, color: wanted.color, sku });
      }
      const [order] = await Order.create([{
        user: original.user, orderItems, shippingAddress: original.toObject().shippingAddress, paymentMethod: "Replacement", totalPrice: 0,
        isPaid: true, paidAt: new Date(), paymentStatus: "paid", status: "Processing", orderNote: `Replacement for order ${original.orderId}`,
        replacement: { returnRequest: doc._id, originalOrder: original._id, value: money(doc.items.reduce((n, it) => n + it.price * it.quantity, 0)) },
      }], { session });
      next = await ReturnRequest.findByIdAndUpdate(id, { $set: { replacementOrder: order._id } }, { new: true, session });
    });
    await notify(next, "replacement_processing");
    return next;
  } catch (err) {
    await ReturnRequest.updateOne({ _id: id, status: "replacement_processing", replacementOrder: null }, { $set: { status: "inspection_passed" }, $push: { timeline: { status: "inspection_passed", note: "The replacement could not be created", at: new Date() } } });
    throw fail(err.message, err.status || 500);
  } finally {
    await session.endSession();
  }
};

/* A replacement follows the status of its own order. */
const syncReplacements = async () => {
  const docs = await ReturnRequest.find({ status: { $in: ["replacement_processing", "replacement_dispatched"] }, replacementOrder: { $ne: null } }).populate("replacementOrder", "status").limit(200);
  for (const doc of docs) {
    const status = doc.replacementOrder?.status;
    const next = status === "Delivered" ? ["replacement_delivered", "Replacement delivered"]
      : ["Picked Up", "Shipped", "In Transit", "Out For Delivery"].includes(status) ? ["replacement_dispatched", "Replacement is on the way"]
      : ["Cancelled", "RTO Delivered"].includes(status) ? ["inspection_passed", "The replacement did not reach the customer"] : null;
    if (!next || next[0] === doc.status) continue;
    const set = next[0] === "inspection_passed" ? { replacementOrder: null } : {};
    await move(doc._id, [doc.status], next[0], { note: next[1], set }).catch(() => {});
  }
};

module.exports = {
  STEPS, fail, move, notify, getEligibility, prepareRequest, saveRequest, step, bookPickup, cancelByCustomer,
  refundRequest, cancelledToRefund, refundCancelledOrder, createReplacement, syncReplacements,
};
