const mongoose = require("mongoose");
const WalletLedger = require("../models/WalletLedger");
const User = require("../models/User");

const clampMoney = (n) => Math.max(0, Math.round((Number(n) || 0) * 100) / 100);

/* Runs through a wallet's history in order. Each payment uses the credit that expires
   soonest, so expiring credit is lost only as far as it was not spent. "expire" entries
   are for display: what expired follows from the dates. */
function replay(entries) {
  const lots = [];
  let debt = 0; // spent beyond what was there, e.g. in older entries
  for (const e of entries) {
    const amount = Number(e.amount) || 0;
    const at = new Date(e.createdAt);
    if (e.type === "earn" || e.type === "adjust") {
      const paidOff = Math.min(debt, amount);
      debt -= paidOff;
      lots.push({ id: String(e._id), expiresAt: e.expiresAt ? new Date(e.expiresAt) : null, left: amount - paidOff });
      continue;
    }
    if (e.type === "expire" && e.refType === "wallet_credit") continue;
    let due = amount;
    const usable = lots.filter((l) => l.left > 0 && (!l.expiresAt || l.expiresAt > at)).sort((a, b) => (a.expiresAt || Infinity) - (b.expiresAt || Infinity));
    for (const lot of usable) {
      const part = Math.min(lot.left, due);
      lot.left -= part;
      due -= part;
      if (due <= 0) break;
    }
    debt += Math.max(0, due);
  }
  return { lots, debt };
}

const historyOf = (userId, session) => WalletLedger.find({ user: userId }).sort({ createdAt: 1, _id: 1 }).session(session || null).lean();

async function getAvailableCredits(userId, now = new Date(), session = null) {
  const { lots, debt } = replay(await historyOf(userId, session));
  return clampMoney(lots.filter((l) => !l.expiresAt || l.expiresAt > now).reduce((n, l) => n + l.left, 0) - debt);
}

/* Makes everything that touches one wallet wait its turn, so the same money can't be
   spent, or added, twice at the same moment. */
const lockWallet = (userId, session) =>
  User.updateOne({ _id: userId }, { $inc: { walletVersion: 1 } }, { session, timestamps: false });

async function inWallet(userId, session, work) {
  if (session) {
    await lockWallet(userId, session);
    return work(session);
  }
  const own = await mongoose.startSession();
  try {
    return await own.withTransaction(async () => {
      await lockWallet(userId, own);
      return work(own);
    });
  } finally {
    await own.endSession();
  }
}

async function earnCredit({ userId, amount, expiresAt = null, refType = "", refId = "", note = "", session = null }) {
  const amt = clampMoney(amount);
  if (amt <= 0) throw new Error("Invalid amount");

  return inWallet(userId, session, async (s) => {
    // Idempotency: if an earn already exists for this ref, return it.
    if (refType && refId) {
      const existing = await WalletLedger.findOne({ user: userId, type: "earn", refType, refId }).session(s);
      if (existing) return existing;
    }
    const [entry] = await WalletLedger.create([{ user: userId, type: "earn", amount: amt, expiresAt, refType, refId, note }], { session: s });
    return entry;
  });
}

async function redeem({ userId, amount, refType = "", refId = "", note = "", session = null }) {
  const amt = clampMoney(amount);
  if (amt <= 0) throw new Error("Invalid amount");

  return inWallet(userId, session, async (s) => {
    // Idempotency: if a redeem already exists for this ref, return it.
    if (refType && refId) {
      const existing = await WalletLedger.findOne({ user: userId, type: "redeem", refType, refId }).session(s);
      if (existing) return existing;
    }
    if ((await getAvailableCredits(userId, new Date(), s)) < amt) {
      throw Object.assign(new Error("Your wallet balance has changed. Please check the total and try again."), { code: "INSUFFICIENT_WALLET", status: 409 });
    }
    const [entry] = await WalletLedger.create([{ user: userId, type: "redeem", amount: amt, refType, refId, note }], { session: s });
    return entry;
  });
}

/* How much of an order the wallet pays. With `exact` (placing an order) it refuses to
   use less than the customer agreed to, so the rest is never charged unnoticed. */
async function splitWithWallet({ userId, total, walletRedeem, exact = false }) {
  const balance = await getAvailableCredits(userId);
  const requested = clampMoney(walletRedeem);
  if (exact && requested > balance) {
    throw Object.assign(new Error("Your wallet balance has changed. Please check the total and try again."), { status: 409 });
  }
  let applied = clampMoney(Math.min(balance, requested, total));
  // Razorpay can't take less than ₹1.
  const rest = clampMoney(total - applied);
  if (rest > 0 && rest < 1) applied = clampMoney(total - 1);
  return { balance, requested, applied, totalAfterWallet: clampMoney(total - applied) };
}

/* Takes the wallet part of an online order once its payment has arrived. If that money was
   spent elsewhere in the meantime, the order is cancelled instead, and waits under
   "Cancelled Orders to Refund". The caller saves the order. Returns whether it goes ahead. */
async function settleOnlineOrder(order, session) {
  const amount = clampMoney(order.walletApplied);
  if (amount <= 0) return true;
  try {
    await redeem({ userId: order.user, amount, refType: "order_razorpay", refId: String(order._id), note: `Redeemed for Razorpay order ${order.orderId}`, session });
    return true;
  } catch (err) {
    if (err.code !== "INSUFFICIENT_WALLET") throw err;
    const now = new Date();
    order.walletApplied = 0;
    order.status = "Cancelled";
    order.cancellation = { isCancelledByUser: false, reason: "The wallet balance was used for another order", cancelledAt: now };
    order.refundTimeline = {
      status: "initiated",
      initiatedAt: now,
      expectedDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      note: "Your wallet balance was already used for another order, so this order was cancelled. Your online payment will be refunded.",
    };
    return false;
  }
}

/* Adds an "expire" entry to the history for credit that ran out unused. */
async function expireDueCredits({ now = new Date(), limit = 500 } = {}) {
  const credits = await WalletLedger.find({
    type: { $in: ["earn", "adjust"] },
    expiresAt: { $ne: null, $lte: now },
  })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();

  let expiredCount = 0;
  for (const c of credits) {
    const alreadyExpired = await WalletLedger.exists({ user: c.user, type: "expire", refType: "wallet_credit", refId: String(c._id) });
    if (alreadyExpired) continue;
    const { lots } = replay(await historyOf(c.user));
    const unused = clampMoney(lots.find((l) => l.id === String(c._id))?.left);
    if (unused <= 0) continue;

    await WalletLedger.create({
      user: c.user,
      type: "expire",
      amount: unused,
      refType: "wallet_credit",
      refId: String(c._id),
      note: "Credit expired",
    });
    expiredCount += 1;
  }

  return { expiredCount };
}

module.exports = {
  getAvailableCredits,
  earnCredit,
  redeem,
  lockWallet,
  splitWithWallet,
  settleOnlineOrder,
  expireDueCredits,
};
