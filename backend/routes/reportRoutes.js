const express = require("express");
const mongoose = require("mongoose");
const SiteEvent = require("../models/SiteEvent");
const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const Checkout = require("../models/Checkout");
const Cart = require("../models/Cart");
const Wishlist = require("../models/Wishlist");
const { protect, admin } = require("../middleware/authMiddleware");

// Full-site analytics for the admin "Reports" section.
// Every endpoint accepts ?from=YYYY-MM-DD&to=YYYY-MM-DD (default: last 30 days).

const router = express.Router();
const DAY = 864e5;
const LOST_STATUSES = ["Cancelled", "Refunded", "RTO Initiated", "RTO Delivered"];

const range = (req) => {
  const parse = (v) => {
    const d = v ? new Date(v) : null;
    return d && !isNaN(d) ? d : null;
  };
  const to = parse(req.query.to) || new Date();
  if (req.query.to) to.setHours(23, 59, 59, 999);
  const from = parse(req.query.from) || new Date(to.getTime() - 29 * DAY);
  from.setHours(0, 0, 0, 0);
  return { from, to, match: { createdAt: { $gte: from, $lte: to } } };
};

const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
const round = (n) => Math.round(Number(n) || 0);
const median = (arr) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const firstImage = (p) => p?.images?.[0]?.url || p?.variants?.[0]?.images?.[0]?.url || "";
const validOrder = { status: { $nin: LOST_STATUSES } };
// Shopper identity: logged-in user id, otherwise the anonymous visitor id
const shopperKey = { $ifNull: [{ $toString: "$user" }, "$visitorId"] };

const fail = (res, label) => (e) => {
  console.error(`report ${label} error:`, e);
  res.status(500).json({ message: `Failed to load ${label} report` });
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/reports/overview
// KPIs, conversion funnel, daily trend, devices, traffic sources, top pages.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/overview", protect, admin, async (req, res) => {
  const { from, to, match } = range(req);
  try {
    const prevLen = to - from;
    const prevMatch = { createdAt: { $gte: new Date(from - prevLen), $lt: from } };

    const commerceTotals = async (m) => {
      const [orders] = await Order.aggregate([
        { $match: { ...m, ...validOrder } },
        {
          $group: {
            _id: null,
            orders: { $sum: 1 },
            revenue: { $sum: "$totalPrice" },
            units: { $sum: { $sum: "$orderItems.quantity" } },
            buyers: { $addToSet: { $ifNull: [{ $toString: "$user" }, "$guestEmail"] } },
          },
        },
      ]);
      const [traffic] = await SiteEvent.aggregate([
        { $match: { ...m, type: "pageview" } },
        {
          $group: {
            _id: null,
            pageviews: { $sum: 1 },
            visitors: { $addToSet: "$visitorId" },
            sessions: { $addToSet: "$sessionId" },
            productViews: { $sum: { $cond: [{ $gt: ["$product", null] }, 1, 0] } },
          },
        },
        {
          $project: {
            pageviews: 1,
            productViews: 1,
            visitors: { $size: "$visitors" },
            sessions: { $size: "$sessions" },
          },
        },
      ]);
      const signups = await User.countDocuments({ ...m, role: "customer" });
      return {
        orders: orders?.orders || 0,
        revenue: round(orders?.revenue),
        units: orders?.units || 0,
        buyers: orders?.buyers?.length || 0,
        pageviews: traffic?.pageviews || 0,
        productViews: traffic?.productViews || 0,
        visitors: traffic?.visitors || 0,
        sessions: traffic?.sessions || 0,
        signups,
      };
    };

    const [cur, prev] = await Promise.all([commerceTotals(match), commerceTotals(prevMatch)]);

    // Event counts in range
    const eventCounts = await SiteEvent.aggregate([
      { $match: { ...match, type: { $in: ["login", "add_to_cart", "remove_from_cart", "wishlist_add", "wishlist_remove"] } } },
      { $group: { _id: "$type", count: { $sum: 1 }, people: { $addToSet: shopperKey } } },
    ]);
    const ev = Object.fromEntries(eventCounts.map((e) => [e._id, { count: e.count, people: e.people.length }]));

    const [checkouts, checkoutsPaid, newVisitors, cancelled] = await Promise.all([
      Checkout.countDocuments(match),
      Checkout.countDocuments({ ...match, isPaid: true }),
      SiteEvent.distinct("visitorId", { ...match, type: "pageview", isNewVisitor: true }).then((a) => a.length),
      Order.countDocuments({ ...match, status: { $in: LOST_STATUSES } }),
    ]);

    // Funnel — unique shoppers reaching each step
    const uniq = async (model, m, keyExpr) =>
      (await model.aggregate([{ $match: m }, { $group: { _id: keyExpr } }, { $count: "n" }]))[0]?.n || 0;
    const funnel = [
      { key: "visit", label: "Visited site", count: cur.visitors },
      { key: "view", label: "Viewed a product", count: await uniq(SiteEvent, { ...match, type: "pageview", product: { $ne: null } }, "$visitorId") },
      { key: "cart", label: "Added to cart", count: ev.add_to_cart?.people || 0 },
      { key: "checkout", label: "Started checkout", count: await uniq(Checkout, match, "$user") },
      { key: "purchase", label: "Purchased", count: cur.buyers },
    ];

    // Daily trend
    const days = [];
    for (let t = from.getTime(); t <= to.getTime(); t += DAY) days.push(dayKey(t));
    const series = Object.fromEntries(
      days.map((d) => [d, { date: d, visitors: 0, productViews: 0, addToCart: 0, orders: 0, revenue: 0, signups: 0 }])
    );
    const byDay = (model, m, extra) =>
      model.aggregate([
        { $match: m },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, ...extra } },
      ]);
    const [dTraffic, dCart, dOrders, dSignups] = await Promise.all([
      byDay(SiteEvent, { ...match, type: "pageview" }, {
        visitors: { $addToSet: "$visitorId" },
        productViews: { $sum: { $cond: [{ $gt: ["$product", null] }, 1, 0] } },
      }),
      byDay(SiteEvent, { ...match, type: "add_to_cart" }, { n: { $sum: 1 } }),
      byDay(Order, { ...match, ...validOrder }, { n: { $sum: 1 }, revenue: { $sum: "$totalPrice" } }),
      byDay(User, { ...match, role: "customer" }, { n: { $sum: 1 } }),
    ]);
    dTraffic.forEach((r) => series[r._id] && Object.assign(series[r._id], { visitors: r.visitors.length, productViews: r.productViews }));
    dCart.forEach((r) => series[r._id] && (series[r._id].addToCart = r.n));
    dOrders.forEach((r) => series[r._id] && Object.assign(series[r._id], { orders: r.n, revenue: round(r.revenue) }));
    dSignups.forEach((r) => series[r._id] && (series[r._id].signups = r.n));

    // Devices, sources, top pages
    const [devices, sources, pages, payments, categories] = await Promise.all([
      SiteEvent.aggregate([
        { $match: { ...match, type: "pageview" } },
        { $group: { _id: "$device", visitors: { $addToSet: "$visitorId" } } },
        { $project: { device: "$_id", visitors: { $size: "$visitors" }, _id: 0 } },
      ]),
      SiteEvent.aggregate([
        { $match: { ...match, type: "pageview" } },
        { $group: { _id: { $cond: [{ $eq: ["$referrerHost", ""] }, "Direct", "$referrerHost"] }, visitors: { $addToSet: "$visitorId" } } },
        { $project: { source: "$_id", visitors: { $size: "$visitors" }, _id: 0 } },
        { $sort: { visitors: -1 } },
        { $limit: 10 },
      ]),
      SiteEvent.aggregate([
        { $match: { ...match, type: "pageview" } },
        { $group: { _id: "$path", views: { $sum: 1 }, visitors: { $addToSet: "$visitorId" } } },
        { $project: { path: "$_id", views: 1, visitors: { $size: "$visitors" }, _id: 0 } },
        { $sort: { views: -1 } },
        { $limit: 15 },
      ]),
      Order.aggregate([
        { $match: { ...match, ...validOrder } },
        { $group: { _id: "$paymentMethod", orders: { $sum: 1 }, revenue: { $sum: "$totalPrice" } } },
        { $project: { method: { $ifNull: ["$_id", "Unknown"] }, orders: 1, revenue: { $round: ["$revenue", 0] }, _id: 0 } },
        { $sort: { revenue: -1 } },
      ]),
      Order.aggregate([
        { $match: { ...match, ...validOrder } },
        { $unwind: "$orderItems" },
        { $lookup: { from: "products", localField: "orderItems.productId", foreignField: "_id", as: "p" } },
        {
          $group: {
            _id: { $ifNull: [{ $first: "$p.category" }, "Other"] },
            units: { $sum: "$orderItems.quantity" },
            revenue: { $sum: { $multiply: ["$orderItems.price", "$orderItems.quantity"] } },
          },
        },
        { $project: { category: "$_id", units: 1, revenue: { $round: ["$revenue", 0] }, _id: 0 } },
        { $sort: { revenue: -1 } },
        { $limit: 10 },
      ]),
    ]);

    res.json({
      from,
      to,
      kpis: {
        ...cur,
        aov: cur.orders ? round(cur.revenue / cur.orders) : 0,
        conversionRate: cur.visitors ? +((cur.buyers / cur.visitors) * 100).toFixed(2) : 0,
        newVisitors,
        logins: ev.login?.count || 0,
        addToCart: ev.add_to_cart?.count || 0,
        removeFromCart: ev.remove_from_cart?.count || 0,
        wishlistAdds: ev.wishlist_add?.count || 0,
        wishlistRemoves: ev.wishlist_remove?.count || 0,
        checkouts,
        checkoutsPaid,
        cartAbandonRate: checkouts ? +(((checkouts - checkoutsPaid) / checkouts) * 100).toFixed(1) : 0,
        cancelled,
      },
      previous: { ...prev, aov: prev.orders ? round(prev.revenue / prev.orders) : 0 },
      funnel,
      series: Object.values(series),
      devices,
      sources,
      pages,
      payments,
      categories,
    });
  } catch (e) {
    fail(res, "overview")(e);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/reports/products
// Per-product: views → wishlist → cart → checkout → sold, plus live cart/wishlist counts.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/products", protect, admin, async (req, res) => {
  const { match } = range(req);
  try {
    const [views, events, checkouts, sold, inCarts, inWishlists] = await Promise.all([
      SiteEvent.aggregate([
        { $match: { ...match, type: "pageview", product: { $ne: null } } },
        { $group: { _id: "$product", views: { $sum: 1 }, viewers: { $addToSet: "$visitorId" } } },
        { $project: { views: 1, viewers: { $size: "$viewers" } } },
      ]),
      SiteEvent.aggregate([
        { $match: { ...match, product: { $ne: null }, type: { $in: ["add_to_cart", "remove_from_cart", "wishlist_add", "wishlist_remove", "image_view"] } } },
        { $group: { _id: { p: "$product", t: "$type" }, n: { $sum: 1 }, qty: { $sum: "$quantity" }, images: { $addToSet: "$value" } } },
      ]),
      Checkout.aggregate([
        { $match: match },
        { $unwind: "$checkoutItems" },
        {
          $group: {
            _id: "$checkoutItems.productId",
            checkouts: { $sum: 1 },
            checkoutUnits: { $sum: "$checkoutItems.quantity" },
            paidCheckouts: { $sum: { $cond: ["$isPaid", 1, 0] } },
          },
        },
      ]),
      Order.aggregate([
        { $match: { ...match, ...validOrder } },
        { $unwind: "$orderItems" },
        {
          $group: {
            _id: "$orderItems.productId",
            orders: { $sum: 1 },
            unitsSold: { $sum: "$orderItems.quantity" },
            revenue: { $sum: { $multiply: ["$orderItems.price", "$orderItems.quantity"] } },
          },
        },
      ]),
      Cart.aggregate([
        { $unwind: "$products" },
        { $group: { _id: "$products.productId", inCarts: { $sum: 1 }, cartUnits: { $sum: "$products.quantity" } } },
      ]),
      Wishlist.aggregate([{ $unwind: "$products" }, { $group: { _id: "$products", inWishlists: { $sum: 1 } } }]),
    ]);

    const rows = new Map();
    const row = (id) => {
      const k = String(id);
      if (!rows.has(k)) {
        rows.set(k, {
          _id: k, views: 0, viewers: 0, addToCart: 0, addToCartUnits: 0, removeFromCart: 0,
          wishlistAdds: 0, wishlistRemoves: 0, imageViews: 0, imagesViewed: 0, checkouts: 0, checkoutUnits: 0, paidCheckouts: 0,
          orders: 0, unitsSold: 0, revenue: 0, inCarts: 0, cartUnits: 0, inWishlists: 0,
        });
      }
      return rows.get(k);
    };
    views.forEach((v) => Object.assign(row(v._id), { views: v.views, viewers: v.viewers }));
    events.forEach((e) => {
      const r = row(e._id.p);
      if (e._id.t === "add_to_cart") { r.addToCart = e.n; r.addToCartUnits = e.qty; }
      if (e._id.t === "remove_from_cart") r.removeFromCart = e.n;
      if (e._id.t === "wishlist_add") r.wishlistAdds = e.n;
      if (e._id.t === "wishlist_remove") r.wishlistRemoves = e.n;
      if (e._id.t === "image_view") { r.imageViews = e.n; r.imagesViewed = e.images.length; }
    });
    checkouts.forEach((c) => Object.assign(row(c._id), { checkouts: c.checkouts, checkoutUnits: c.checkoutUnits, paidCheckouts: c.paidCheckouts }));
    sold.forEach((s) => Object.assign(row(s._id), { orders: s.orders, unitsSold: s.unitsSold, revenue: round(s.revenue) }));
    inCarts.forEach((c) => Object.assign(row(c._id), { inCarts: c.inCarts, cartUnits: c.cartUnits }));
    inWishlists.forEach((w) => Object.assign(row(w._id), { inWishlists: w.inWishlists }));

    const ids = [...rows.keys()].filter((id) => mongoose.isValidObjectId(id));
    const products = await Product.find({ _id: { $in: ids } })
      .select("name images variants.images price discountPrice category gender brand countInStock sku isPublished")
      .lean();
    const pMap = new Map(products.map((p) => [String(p._id), p]));

    const out = [];
    for (const r of rows.values()) {
      const p = pMap.get(r._id);
      if (!p) continue;
      out.push({
        ...r,
        name: p.name,
        image: firstImage(p),
        price: p.discountPrice || p.price,
        category: p.category || "",
        gender: p.gender || "",
        brand: p.brand || "",
        stock: p.countInStock ?? null,
        sku: p.sku || "",
        published: p.isPublished !== false,
      });
    }
    out.sort((a, b) => b.views - a.views || b.revenue - a.revenue);
    res.json(out);
  } catch (e) {
    fail(res, "products")(e);
  }
});

// GET /api/admin/reports/products/:id — who viewed / carted / bought one product
router.get("/products/:id", protect, admin, async (req, res) => {
  const { match } = range(req);
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Bad id" });
    const pid = new mongoose.Types.ObjectId(req.params.id);
    const product = await Product.findById(pid).select("name images variants.images colorVariants.color colorVariants.colorName colorVariants.images price discountPrice category countInStock").lean();
    if (!product) return res.status(404).json({ message: "Product not found" });

    // Every visit to the page, signed in or not
    const [visitAgg] = await SiteEvent.aggregate([
      { $match: { ...match, type: "pageview", product: pid } },
      {
        $group: {
          _id: null,
          views: { $sum: 1 },
          visitors: { $addToSet: "$visitorId" },
          users: { $addToSet: "$user" },
          guests: { $addToSet: { $cond: [{ $eq: ["$user", null] }, "$visitorId", "$REMOVE"] } },
        },
      },
    ]);
    const visits = {
      views: visitAgg?.views || 0,
      visitors: visitAgg?.visitors?.length || 0,
      signedIn: (visitAgg?.users || []).filter(Boolean).length,
      guests: visitAgg?.guests?.length || 0,
    };

    // Gallery: how often each image (front, back, …) was looked at
    const imageAgg = await SiteEvent.aggregate([
      { $match: { ...match, type: "image_view", product: pid } },
      { $group: { _id: { index: "$value", label: "$label" }, views: { $sum: 1 }, viewers: { $addToSet: "$visitorId" } } },
      { $project: { _id: 0, index: "$_id.index", label: "$_id.label", views: 1, viewers: { $size: "$viewers" } } },
      { $sort: { views: -1 } },
    ]);
    const gallery = [
      ...(product.images || []).map((im, i) => ({ url: im.url, label: im.altText || "", colour: "", index: i })),
      ...(product.colorVariants || []).flatMap((cv) => (cv.images || []).map((im, i) => ({ url: im.url, label: im.altText || "", colour: cv.colorName || cv.color || "", index: i }))),
    ];
    const images = imageAgg.map((r) => {
      // label is "<colour> · <name>"; match it back to a thumbnail
      const [maybeColour, name] = String(r.label || "").includes(" · ") ? r.label.split(" · ") : ["", r.label];
      const thumb =
        gallery.find((g) => g.index === r.index && (!maybeColour || g.colour.toLowerCase() === maybeColour.toLowerCase())) ||
        gallery.find((g) => g.index === r.index);
      return { ...r, colour: maybeColour, name, image: thumb?.url || "" };
    });
    const totalImages = Math.max(1, (product.images || []).length || (product.colorVariants?.[0]?.images || []).length);

    const people = await SiteEvent.aggregate([
      { $match: { ...match, product: pid, user: { $ne: null } } },
      {
        $group: {
          _id: { u: "$user", t: "$type" },
          n: { $sum: 1 },
          first: { $min: "$createdAt" },
          last: { $max: "$createdAt" },
          labels: { $addToSet: "$label" },
        },
      },
    ]);
    const buyers = await Order.aggregate([
      { $match: { ...match, ...validOrder, "orderItems.productId": pid, user: { $ne: null } } },
      { $unwind: "$orderItems" },
      { $match: { "orderItems.productId": pid } },
      { $group: { _id: "$user", units: { $sum: "$orderItems.quantity" }, last: { $max: "$createdAt" } } },
    ]);
    const checkoutUsers = await Checkout.aggregate([
      { $match: { ...match, "checkoutItems.productId": pid } },
      { $group: { _id: "$user", n: { $sum: 1 }, paid: { $max: "$isPaid" }, last: { $max: "$createdAt" } } },
    ]);

    const map = new Map();
    const get = (id) => {
      const k = String(id);
      if (!map.has(k)) map.set(k, { userId: k, views: 0, firstVisit: null, imagesSeen: [], addToCart: 0, wishlist: 0, checkouts: 0, bought: 0, lastActivity: null });
      return map.get(k);
    };
    const touch = (r, d) => { if (!r.lastActivity || d > r.lastActivity) r.lastActivity = d; };
    people.forEach((p) => {
      const r = get(p._id.u);
      if (p._id.t === "pageview") { r.views += p.n; r.firstVisit = p.first; }
      if (p._id.t === "image_view") r.imagesSeen = p.labels.filter(Boolean);
      if (p._id.t === "add_to_cart") r.addToCart += p.n;
      if (p._id.t === "wishlist_add") r.wishlist += p.n;
      touch(r, p.last);
    });
    checkoutUsers.forEach((c) => { const r = get(c._id); r.checkouts = c.n; touch(r, c.last); });
    buyers.forEach((b) => { const r = get(b._id); r.bought = b.units; touch(r, b.last); });

    const users = await User.find({ _id: { $in: [...map.keys()] } }).select("name email mobile photo").lean();
    const uMap = new Map(users.map((u) => [String(u._id), u]));
    const rows = [...map.values()]
      .filter((r) => uMap.has(r.userId))
      .map((r) => {
        const u = uMap.get(r.userId);
        const stage = r.bought ? "Purchased" : r.checkouts ? "Checkout, not paid" : r.addToCart ? "In cart, no checkout" : r.wishlist ? "Wishlisted" : "Viewed only";
        return { ...r, name: u.name, email: /@phone\.raphaaa$/i.test(u.email) ? "" : u.email, mobile: u.mobile || "", photo: u.photo || "", stage };
      })
      .sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    res.json({ product: { ...product, image: firstImage(product) }, visits, images, totalImages, users: rows });
  } catch (e) {
    fail(res, "product detail")(e);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/reports/journeys
// Per-customer journey: signup → login → view → wishlist → cart → checkout → order,
// with median time between steps.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/journeys", protect, admin, async (req, res) => {
  const { from, to, match } = range(req);
  try {
    // Customers who signed up or were active in range
    const activeIds = await SiteEvent.distinct("user", { ...match, user: { $ne: null } });
    const orderIds = await Order.distinct("user", { ...match, user: { $ne: null } });
    const users = await User.find({
      role: "customer",
      $or: [{ createdAt: { $gte: from, $lte: to } }, { _id: { $in: [...activeIds, ...orderIds] } }],
    })
      .select("name email mobile photo createdAt createdBy passwordResetAt")
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean();
    const ids = users.map((u) => u._id);

    // First time each user did each thing (all-time), plus counts in range
    const [firstEvents, rangeEvents, firstCheckout, checkoutAgg, orderAgg, lastSeen] = await Promise.all([
      SiteEvent.aggregate([
        { $match: { user: { $in: ids } } },
        {
          $group: {
            _id: { u: "$user", t: { $cond: [{ $and: [{ $eq: ["$type", "pageview"] }, { $gt: ["$product", null] }] }, "product_view", "$type"] } },
            first: { $min: "$createdAt" },
          },
        },
      ]),
      SiteEvent.aggregate([
        { $match: { ...match, user: { $in: ids } } },
        {
          $group: {
            _id: "$user",
            productViews: { $sum: { $cond: [{ $and: [{ $eq: ["$type", "pageview"] }, { $gt: ["$product", null] }] }, 1, 0] } },
            addToCart: { $sum: { $cond: [{ $eq: ["$type", "add_to_cart"] }, 1, 0] } },
            wishlistAdds: { $sum: { $cond: [{ $eq: ["$type", "wishlist_add"] }, 1, 0] } },
            logins: { $sum: { $cond: [{ $eq: ["$type", "login"] }, 1, 0] } },
            sessions: { $addToSet: "$sessionId" },
          },
        },
      ]),
      Checkout.aggregate([{ $match: { user: { $in: ids } } }, { $group: { _id: "$user", first: { $min: "$createdAt" } } }]),
      Checkout.aggregate([
        { $match: { ...match, user: { $in: ids } } },
        { $group: { _id: "$user", checkouts: { $sum: 1 }, unpaid: { $sum: { $cond: ["$isPaid", 0, 1] } } } },
      ]),
      Order.aggregate([
        { $match: { user: { $in: ids }, ...validOrder } },
        {
          $group: {
            _id: "$user",
            first: { $min: "$createdAt" },
            last: { $max: "$createdAt" },
            orders: { $sum: 1 },
            revenue: { $sum: "$totalPrice" },
          },
        },
      ]),
      SiteEvent.aggregate([{ $match: { user: { $in: ids } } }, { $group: { _id: "$user", last: { $max: "$createdAt" } } }]),
    ]);

    const by = (arr) => new Map(arr.map((r) => [String(r._id), r]));
    const firstMap = new Map();
    firstEvents.forEach((r) => {
      const k = String(r._id.u);
      if (!firstMap.has(k)) firstMap.set(k, {});
      firstMap.get(k)[r._id.t] = r.first;
    });
    const rMap = by(rangeEvents), fcMap = by(firstCheckout), cMap = by(checkoutAgg), oMap = by(orderAgg), lMap = by(lastSeen);

    const gaps = { login: [], view: [], cart: [], checkout: [], purchase: [] };
    const hours = (a, b) => (a && b && new Date(b) >= new Date(a) ? (new Date(b) - new Date(a)) / 36e5 : null);
    const pushGap = (k, v) => v != null && gaps[k].push(v);

    const rows = users.map((u) => {
      const k = String(u._id);
      const f = firstMap.get(k) || {};
      const r = rMap.get(k) || {};
      const o = oMap.get(k);
      const steps = {
        signup: u.createdAt,
        firstLogin: f.login || null,
        firstView: f.product_view || null,
        firstWishlist: f.wishlist_add || null,
        firstCart: f.add_to_cart || null,
        firstCheckout: fcMap.get(k)?.first || null,
        firstOrder: o?.first || null,
      };
      pushGap("login", hours(steps.signup, steps.firstLogin));
      pushGap("view", hours(steps.signup, steps.firstView));
      pushGap("cart", hours(steps.firstView, steps.firstCart));
      pushGap("checkout", hours(steps.firstCart, steps.firstCheckout));
      pushGap("purchase", hours(steps.firstCheckout || steps.firstCart, steps.firstOrder));

      const stage = o ? (o.orders > 1 ? "Repeat buyer" : "Purchased")
        : steps.firstCheckout ? "Dropped at checkout"
        : steps.firstCart ? "Dropped at cart"
        : steps.firstWishlist ? "Wishlisted only"
        : steps.firstView ? "Browsed only"
        : "Signed up only";

      return {
        _id: k,
        name: u.name,
        email: /@phone\.raphaaa$/i.test(u.email) ? "" : u.email,
        mobile: u.mobile || "",
        photo: u.photo || "",
        source: u.createdBy === "admin" ? "admin" : "self",
        ...steps,
        hoursToFirstOrder: hours(steps.signup, steps.firstOrder),
        lastSeen: lMap.get(k)?.last || o?.last || null,
        productViews: r.productViews || 0,
        addToCart: r.addToCart || 0,
        wishlistAdds: r.wishlistAdds || 0,
        logins: r.logins || 0,
        sessions: (r.sessions || []).filter(Boolean).length,
        checkouts: cMap.get(k)?.checkouts || 0,
        unpaidCheckouts: cMap.get(k)?.unpaid || 0,
        orders: o?.orders || 0,
        revenue: round(o?.revenue),
        stage,
      };
    });

    const stageCounts = rows.reduce((acc, r) => ((acc[r.stage] = (acc[r.stage] || 0) + 1), acc), {});
    res.json({
      medians: Object.fromEntries(Object.entries(gaps).map(([k, v]) => [k, median(v)])),
      samples: Object.fromEntries(Object.entries(gaps).map(([k, v]) => [k, v.length])),
      stageCounts,
      users: rows,
    });
  } catch (e) {
    fail(res, "journeys")(e);
  }
});

// GET /api/admin/reports/users/:id/timeline — everything one customer did
router.get("/users/:id/timeline", protect, admin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Bad id" });
    const uid = new mongoose.Types.ObjectId(req.params.id);
    const user = await User.findById(uid).select("name email mobile photo createdAt createdBy passwordResetAt adminPasswordResetAt").lean();
    if (!user) return res.status(404).json({ message: "User not found" });

    const [events, checkouts, orders] = await Promise.all([
      SiteEvent.find({ user: uid, type: { $ne: "ping" } }).sort({ createdAt: -1 }).limit(300)
        .populate("product", "name images variants.images price discountPrice").lean(),
      Checkout.find({ user: uid }).sort({ createdAt: -1 }).limit(50).select("checkoutItems totalPrice isPaid paymentMethod createdAt").lean(),
      Order.find({ user: uid }).sort({ createdAt: -1 }).limit(50).select("orderId orderItems totalPrice status paymentMethod createdAt").lean(),
    ]);

    const items = [
      { type: "signup", at: user.createdAt, detail: user.createdBy === "admin" ? "Account created by admin" : "Signed up" },
      ...(user.passwordResetAt ? [{ type: "password_reset", at: user.passwordResetAt, detail: "Changed password" }] : []),
      ...events.map((e) => ({
        type: e.type === "pageview" && e.product ? "product_view" : e.type,
        at: e.createdAt,
        path: e.path,
        label: e.label,
        index: e.value,
        device: e.device,
        quantity: e.quantity,
        value: e.value,
        product: e.product ? { _id: e.product._id, name: e.product.name, image: firstImage(e.product), price: e.product.discountPrice || e.product.price } : null,
      })),
      ...checkouts.map((c) => ({
        type: c.isPaid ? "checkout_paid" : "checkout",
        at: c.createdAt,
        value: round(c.totalPrice),
        detail: `${c.checkoutItems.length} item(s) · ${c.paymentMethod || ""}`,
        items: c.checkoutItems.map((i) => ({ name: i.name, image: i.image, quantity: i.quantity, price: i.price })),
      })),
      ...orders.map((o) => ({
        type: "order",
        at: o.createdAt,
        value: round(o.totalPrice),
        detail: `#${o.orderId || String(o._id).slice(-6)} · ${o.status} · ${o.paymentMethod || ""}`,
        items: o.orderItems.map((i) => ({ name: i.name, image: i.image, quantity: i.quantity, price: i.price })),
      })),
    ].sort((a, b) => new Date(b.at) - new Date(a.at));

    res.json({ user, items });
  } catch (e) {
    fail(res, "timeline")(e);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/reports/abandoned
// Live carts with items + checkouts that were started but never paid.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/abandoned", protect, admin, async (req, res) => {
  const { match } = range(req);
  try {
    const idleBefore = new Date(Date.now() - 60 * 60 * 1000); // idle > 1h
    const [carts, checkouts] = await Promise.all([
      Cart.find({ "products.0": { $exists: true }, updatedAt: { $lte: idleBefore } })
        .sort({ updatedAt: -1 })
        .limit(500)
        .populate("user", "name email mobile photo role")
        .lean(),
      Checkout.find({ ...match, isPaid: false })
        .sort({ createdAt: -1 })
        .limit(500)
        .populate("user", "name email mobile photo role")
        .lean(),
    ]);

    // Did the shopper place an order after abandoning?
    const userIds = [...new Set(checkouts.map((c) => c.user?._id).filter(Boolean).map(String))];
    const laterOrders = await Order.aggregate([
      { $match: { user: { $in: userIds.map((i) => new mongoose.Types.ObjectId(i)) } } },
      { $group: { _id: "$user", last: { $max: "$createdAt" } } },
    ]);
    const lastOrder = new Map(laterOrders.map((o) => [String(o._id), o.last]));

    const who = (u) =>
      u ? { _id: u._id, name: u.name, email: /@phone\.raphaaa$/i.test(u.email || "") ? "" : u.email, mobile: u.mobile || "", photo: u.photo || "" } : null;

    const cartRows = carts
      .filter((c) => !c.user || c.user.role === "customer")
      .map((c) => ({
        _id: c._id,
        user: who(c.user),
        guestId: c.user ? null : c.guestId,
        items: c.products.map((p) => ({ productId: p.productId, name: p.name, image: p.image, price: Number(p.price) || 0, quantity: p.quantity, size: p.size, color: p.color })),
        units: c.products.reduce((n, p) => n + (p.quantity || 0), 0),
        value: round(c.totalPrice),
        updatedAt: c.updatedAt,
        idleHours: Math.round((Date.now() - new Date(c.updatedAt)) / 36e5),
      }));

    const checkoutRows = checkouts
      .filter((c) => c.user && c.user.role === "customer")
      .map((c) => {
        const lo = lastOrder.get(String(c.user._id));
        return {
          _id: c._id,
          user: who(c.user),
          items: c.checkoutItems.map((i) => ({ productId: i.productId, name: i.name, image: i.image, price: i.price, quantity: i.quantity })),
          value: round(c.totalPrice),
          paymentMethod: c.paymentMethod,
          createdAt: c.createdAt,
          recovered: !!(lo && new Date(lo) > new Date(c.createdAt)),
        };
      });

    res.json({
      carts: cartRows,
      checkouts: checkoutRows,
      totals: {
        carts: cartRows.length,
        cartValue: cartRows.reduce((s, c) => s + c.value, 0),
        guestCarts: cartRows.filter((c) => !c.user).length,
        checkouts: checkoutRows.length,
        checkoutValue: checkoutRows.reduce((s, c) => s + c.value, 0),
        recovered: checkoutRows.filter((c) => c.recovered).length,
      },
    });
  } catch (e) {
    fail(res, "abandoned")(e);
  }
});

module.exports = router;
