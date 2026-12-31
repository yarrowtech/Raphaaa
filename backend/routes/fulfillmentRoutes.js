const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const multer = require("multer");
const mongoose = require("mongoose");
const cloudinary = require("../config/cloudinary");
const { protect, roleCheck } = require("../middleware/authMiddleware");
const fulfillment = require("../services/fulfillmentService");
const reports = require("../services/fulfillmentReports");

const router = express.Router();
const { fail, ROLE } = fulfillment;
const team = [protect, roleCheck(ROLE, "admin")];
const adminOnly = [protect, roleCheck("admin")];

const upload = multer({
  dest: "uploads/fulfillment/",
  limits: { files: 1, fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, done) => done(/^image\/(jpe?g|png|webp|heic|heif)$/.test(file.mimetype) ? null : fail("Only photos can be added"), true),
}).single("photo");
const readPhoto = (req, res, next) =>
  upload(req, res, (err) => (err ? res.status(400).json({ message: err.code === "LIMIT_FILE_SIZE" ? "The photo can be up to 8 MB" : err.message }) : next()));

const route = (work) => async (req, res) => {
  try {
    if (req.params.id && !mongoose.isValidObjectId(req.params.id)) throw fail("Order not found", 404);
    res.json(await work(req));
  } catch (error) {
    if (!error.status) console.error("Fulfillment error:", error);
    res.status(error.status || 500).json({ message: error.status ? error.message : "Something went wrong. Please try again." });
  }
};

/* Tracking updates from Shiprocket (Settings > API > Webhooks). They carry the token that was
   saved there; without one set here, nothing is accepted. The words "shiprocket", "sr" and "kr"
   are not allowed in the address. */
const sameToken = (given, wanted) => {
  const hash = (v) => crypto.createHash("sha256").update(String(v || "")).digest();
  return crypto.timingSafeEqual(hash(given), hash(wanted));
};
router.post("/tracking-updates", async (req, res) => {
  const token = process.env.SHIPROCKET_WEBHOOK_TOKEN;
  if (!token || !(sameToken(req.get("x-api-key"), token) || sameToken(req.get("authorization"), token))) return res.status(401).json({ message: "Not authorized" });
  res.status(200).json({ ok: true }); // it waits only 5 seconds and never sends again; a missed update is found by the regular sync
  try {
    await fulfillment.applyWebhook(req.body);
  } catch (error) {
    console.error("Tracking update failed:", error.message);
  }
});

/* ── Panel ─────────────────────────────────────────────── */

router.get("/counts", team, route(() => reports.counts()));
router.get("/dashboard", team, route((req) => reports.dashboard(req.user)));
router.get("/orders", team, route((req) => reports.list(req.query, req.user)));
router.get("/activity", team, route((req) => reports.activity(req.query, req.user)));
router.get("/returns", team, route(() => reports.returnRequests()));
router.get("/orders/:id", team, route((req) => reports.detail(req.params.id, req.user)));
router.get("/orders/:id/couriers", team, route((req) => fulfillment.listCouriers(req.params.id, req.user)));

/* Several orders at once */
const BULK = ["schedule-pickup", "reschedule"];
router.post("/bulk/manifest", team, route((req) => fulfillment.manifestMany(req.body?.ids, req.user)));
router.post("/bulk/:action", team, route(async (req) => {
  if (!BULK.includes(req.params.action)) throw fail("Unknown action", 404);
  return { results: await fulfillment.runMany(req.body?.ids, req.user, req.params.action, req.body) };
}));

/* ── Admin and Merchandise ─────────────────────────────── */

router.get("/overview", adminOnly, route((req) => reports.overview([7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30)));
router.get("/issues", protect, roleCheck("admin", "merchantise"), route((req) => reports.issues(req.user)));
router.post("/orders/:id/assign", adminOnly, route(async (req) => {
  if (!mongoose.isValidObjectId(req.body?.executiveId)) throw fail("Choose a Fulfillment Executive");
  await fulfillment.reassign(req.params.id, req.user, req.body.executiveId);
  return reports.detail(req.params.id, req.user);
}));

/* One step of an order. With a photo the answers come as JSON text in "data". */
router.post("/orders/:id/:action", team, readPhoto, route(async (req) => {
  const { id, action } = req.params;
  try {
    let body = req.body || {};
    if (typeof body.data === "string") {
      try { body = JSON.parse(body.data); } catch { throw fail("The form could not be read"); }
    }
    let photo = "";
    if (req.file) {
      // Check that this person may do this before anything is stored.
      const order = await fulfillment.load(id);
      if (!fulfillment.actionsFor(order, req.user).includes(action)) throw fail("This can't be done at this step", 409);
      photo = (await cloudinary.uploader.upload(req.file.path, { folder: "fulfillment", transformation: [{ width: 1200, crop: "limit" }] })).secure_url;
    }
    await fulfillment.run(id, req.user, action, body && typeof body === "object" ? body : {}, photo);
    return reports.detail(id, req.user);
  } finally {
    if (req.file) fs.unlink(req.file.path, () => {});
  }
}));

module.exports = router;
