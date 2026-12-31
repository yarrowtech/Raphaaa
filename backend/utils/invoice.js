const fs = require("fs");
const path = require("path");
const axios = require("axios");
const PDFDocument = require("pdfkit");

/* ────────────────────────────────────────────────────────────────────────────
 * GST tax invoice (marketplace style: Amazon / Flipkart layout).
 *
 * Prices on the site are GST-inclusive, so each line is back-calculated:
 *   taxable = net / (1 + rate),  tax = net − taxable
 * Intra-state (customer state == seller state) → CGST + SGST, else IGST.
 *
 * Seller details / tax rules come from env (all optional):
 *   INVOICE_SELLER_NAME, INVOICE_SELLER_ADDRESS, INVOICE_SELLER_STATE,
 *   INVOICE_SELLER_STATE_CODE, INVOICE_SELLER_GSTIN, INVOICE_SELLER_PAN,
 *   INVOICE_SELLER_EMAIL, INVOICE_SELLER_PHONE, INVOICE_SELLER_WEBSITE,
 *   INVOICE_DEFAULT_HSN (6109), GST_RATE_LOW (5), GST_RATE_HIGH (12),
 *   GST_RATE_THRESHOLD (1000 — per-unit price above which HIGH applies)
 * ──────────────────────────────────────────────────────────────────────────── */

const env = (k, d) => (process.env[k] && String(process.env[k]).trim()) || d;
const seller = () => ({
  name: env("INVOICE_SELLER_NAME", "Raphaaa - By CitiMart"),
  address: env("INVOICE_SELLER_ADDRESS", "Esplanade, Kolkata, West Bengal - 700069, India"),
  state: env("INVOICE_SELLER_STATE", "West Bengal"),
  stateCode: env("INVOICE_SELLER_STATE_CODE", "19"),
  gstin: env("INVOICE_SELLER_GSTIN", ""),
  pan: env("INVOICE_SELLER_PAN", ""),
  email: env("INVOICE_SELLER_EMAIL", "support@raphaaa.com"),
  phone: env("INVOICE_SELLER_PHONE", "+91 99323 63636"),
  website: env("INVOICE_SELLER_WEBSITE", "www.raphaaa.com"),
});

const LOGO = path.join(__dirname, "..", "assets", "invoice-logo.png");

// Built-in PDF fonts can't draw "₹", so amounts use "Rs." / plain numbers.
const money = (n) =>
  Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const safe = (v, f = "-") => (v === null || v === undefined || v === "" ? f : String(v));
const fmtDate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
    : "-";
};

/* ── Amount in words (Indian numbering) ─────────────────────────────────── */
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven",
  "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`);
const three = (n) => {
  const h = Math.floor(n / 100), r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? two(r) : ""].filter(Boolean).join(" ");
};
function inWords(amount) {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const parts = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (n) parts.push(three(n));
  let s = `Rupees ${parts.join(" ") || "Zero"}`;
  if (paise) s += ` and ${two(paise)} Paise`;
  return `${s} Only`;
}

/* ── Customer state from PIN (for CGST/SGST vs IGST) ────────────────────── */
const pinCache = new Map();
async function stateFromPin(pin) {
  const p = String(pin || "").trim();
  if (!/^\d{6}$/.test(p)) return null;
  if (pinCache.has(p)) return pinCache.get(p);
  try {
    const { data } = await axios.get(`https://api.postalpincode.in/pincode/${p}`, { timeout: 4000 });
    const st = data?.[0]?.PostOffice?.[0]?.State || null;
    pinCache.set(p, st);
    return st;
  } catch {
    return null;
  }
}

/* ── Invoice maths ───────────────────────────────────────────────────────── */
function computeLines(order, pricing) {
  const items = Array.isArray(order.orderItems) ? order.orderItems : [];
  const low = Number(env("GST_RATE_LOW", 5));
  const high = Number(env("GST_RATE_HIGH", 12));
  const threshold = Number(env("GST_RATE_THRESHOLD", 1000));
  const hsn = env("INVOICE_DEFAULT_HSN", "6109");

  const gross = items.map((it) => Number(it.price || 0) * Number(it.quantity || 0));
  const subtotal = gross.reduce((a, b) => a + b, 0);
  const discount = Number(pricing?.totalDiscount ?? order.couponSnapshot?.totalDiscount ?? 0);
  const wallet = Number(pricing?.walletApplied ?? order.walletApplied ?? 0);
  const grandTotal = Number(order.totalPrice || 0);
  const shipping = pricing
    ? Math.max(0, Number(pricing.shipping || 0) - Number(pricing.shippingDiscount || 0))
    : Math.max(0, +(grandTotal + wallet + discount - subtotal).toFixed(2));

  const lines = items.map((it, i) => {
    const qty = Number(it.quantity || 0);
    const disc = subtotal > 0 ? +(discount * (gross[i] / subtotal)).toFixed(2) : 0;
    const net = gross[i] - disc;
    const unitNet = qty ? net / qty : net;
    const rate = unitNet > threshold ? high : low;
    const taxable = net / (1 + rate / 100);
    return {
      name: safe(it.name),
      meta: [it.color && !/^#/.test(String(it.color)) && `Colour: ${it.color}`, it.size && `Size: ${it.size}`, (it.sku || it.productId?.sku) && `SKU: ${it.sku || it.productId?.sku}`]
        .filter(Boolean).join("  |  "),
      hsn, qty, gross: gross[i], discount: disc, taxable, rate, tax: net - taxable, total: net,
    };
  });

  if (shipping > 0) {
    const rate = lines.reduce((m, l) => Math.max(m, l.rate), low);
    const taxable = shipping / (1 + rate / 100);
    lines.push({
      name: "Shipping & Handling Charges", meta: "", hsn: "996812", qty: 1,
      gross: shipping, discount: 0, taxable, rate, tax: shipping - taxable, total: shipping,
    });
  }

  return { lines, subtotal, discount, wallet, shipping, grandTotal };
}

/* ── PDF ─────────────────────────────────────────────────────────────────── */
async function buildInvoicePDF(order, pricing = null) {
  const s = seller();
  const ship = order.shippingAddress || {};
  const customerState = (await stateFromPin(ship.postalCode)) || ship.state || null;
  const intra = customerState && customerState.toLowerCase() === s.state.toLowerCase();
  const { lines, discount, wallet, shipping, grandTotal } = computeLines(order, pricing);

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: "A4", margin: 32, bufferPages: true, info: {
        Title: `Tax Invoice ${order.invoice?.number || order.orderId || ""}`, Author: s.name,
      } });
      const chunks = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const INK = "#111827", MUTED = "#6B7280", LINE = "#D1D5DB", HEAD = "#F3F4F6", BRAND = "#0284C7", GREEN = "#15803D";
      const L = 32, R = doc.page.width - 32, W = R - L;
      const bottom = doc.page.height - 70;

      /* Header */
      const drawHeader = () => {
        doc.rect(0, 0, doc.page.width, 6).fill(BRAND);
        if (fs.existsSync(LOGO)) doc.image(LOGO, L, 22, { height: 34 });
        else doc.font("Helvetica-Bold").fontSize(20).fillColor(INK).text("RAPHAAA", L, 26);
        doc.font("Helvetica-Bold").fontSize(16).fillColor(INK).text("Tax Invoice", L, 24, { width: W, align: "right" });
        doc.font("Helvetica").fontSize(8).fillColor(MUTED)
          .text("Original for Recipient", L, 44, { width: W, align: "right" });
        doc.moveTo(L, 66).lineTo(R, 66).lineWidth(1).strokeColor(LINE).stroke();
      };
      drawHeader();

      /* Sold by + invoice meta */
      let y = 76;
      const colW = W / 2 - 8;
      doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text("SOLD BY", L, y);
      doc.font("Helvetica-Bold").fontSize(10.5).fillColor(INK).text(s.name, L, y + 12, { width: colW });
      doc.font("Helvetica").fontSize(8.5).fillColor(INK);
      let sy = doc.y + 2;
      doc.text(s.address, L, sy, { width: colW }); sy = doc.y + 2;
      if (s.gstin) { doc.font("Helvetica-Bold").text(`GSTIN: ${s.gstin}`, L, sy, { width: colW }); sy = doc.y + 1; doc.font("Helvetica"); }
      if (s.pan) { doc.text(`PAN: ${s.pan}`, L, sy, { width: colW }); sy = doc.y + 1; }
      doc.fillColor(MUTED).text(`${s.phone}  |  ${s.email}`, L, sy, { width: colW });
      const leftEnd = doc.y;

      const meta = [
        ["Invoice No.", safe(order.invoice?.number || order.orderId)],
        ["Invoice Date", fmtDate(order.invoice?.date || order.createdAt)],
        ["Order ID", `#${safe(order.orderId || order._id)}`],
        ["Order Date", fmtDate(order.createdAt)],
        ["Payment Mode", /cash|cod/i.test(String(order.paymentMethod)) ? "Cash on Delivery" : order.paymentMethod === "Wallet" ? "Raphaaa Wallet" : "Prepaid (Online)"],
        ...(order?.paymentResult?.id || order?.razorpayPaymentId
          ? [["Transaction ID", safe(order?.paymentResult?.id || order?.razorpayPaymentId)]] : []),
        ["Place of Supply", customerState ? `${customerState}` : "-"],
      ];
      const mx = L + W / 2 + 8;
      let my = y;
      meta.forEach(([k, v]) => {
        doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(k, mx, my, { width: 90 });
        doc.font("Helvetica-Bold").fillColor(INK).text(v, mx + 90, my, { width: R - mx - 90, align: "right" });
        my += 13;
      });
      y = Math.max(leftEnd, my) + 12;

      /* Billing / shipping */
      const name = safe(order?.user?.name || order.guestName, "Customer");
      // Phone-only accounts get a placeholder email (…@phone.raphaaa) — hide it.
      const rawEmail = safe(order?.user?.email || order.guestEmail, "");
      const email = /@(phone\.raphaaa|otp\.raphaaa\.com)$/i.test(rawEmail) ? "" : rawEmail;
      const addr = [ship.address, ship.city, customerState, ship.postalCode, ship.country].filter(Boolean).join(", ");
      const boxH = 70;
      [["BILLING ADDRESS", L], ["SHIPPING ADDRESS", L + W / 2 + 4]].forEach(([title, x]) => {
        const bw = W / 2 - 4;
        doc.roundedRect(x, y, bw, boxH, 4).lineWidth(0.8).strokeColor(LINE).stroke();
        doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text(title, x + 10, y + 8);
        doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK).text(name, x + 10, y + 20, { width: bw - 20 });
        doc.font("Helvetica").fontSize(8.5).fillColor(INK)
          .text(addr || "-", x + 10, doc.y + 1, { width: bw - 20, height: 24, ellipsis: true });
        doc.fillColor(MUTED).text(`Phone: ${safe(ship.phone)}${email ? "  |  " + email : ""}`, x + 10, y + boxH - 14, { width: bw - 20, ellipsis: true, lineBreak: false });
      });
      y += boxH + 14;

      /* Items table */
      const taxCols = intra
        ? [{ key: "cgst", label: "CGST", w: 50 }, { key: "sgst", label: "SGST", w: 50 }]
        : [{ key: "igst", label: "IGST", w: 64 }];
      const fixed = [
        { key: "sn", label: "#", w: 18, align: "left" },
        { key: "desc", label: "Description", w: 0, align: "left" },
        { key: "hsn", label: "HSN", w: 38, align: "left" },
        { key: "qty", label: "Qty", w: 24, align: "right" },
        { key: "gross", label: "Gross", w: 52, align: "right" },
        { key: "disc", label: "Discount", w: 46, align: "right" },
        { key: "taxable", label: "Taxable", w: 54, align: "right" },
        ...taxCols.map((c) => ({ ...c, align: "right" })),
        { key: "total", label: "Total", w: 56, align: "right" },
      ];
      fixed[1].w = W - fixed.reduce((a, c) => a + c.w, 0);
      let cx = L;
      fixed.forEach((c) => { c.x = cx; cx += c.w; });

      const drawTableHead = () => {
        doc.rect(L, y, W, 22).fill(HEAD);
        doc.font("Helvetica-Bold").fontSize(7.8).fillColor(INK);
        fixed.forEach((c) => doc.text(c.label, c.x + 3, y + 7, { width: c.w - 6, align: c.align }));
        y += 22;
      };
      drawTableHead();

      const totals = { qty: 0, gross: 0, disc: 0, taxable: 0, tax: 0, total: 0 };
      lines.forEach((ln, i) => {
        doc.font("Helvetica-Bold").fontSize(8.2);
        const descH = doc.heightOfString(ln.name, { width: fixed[1].w - 6 });
        doc.font("Helvetica").fontSize(7.2);
        const metaH = ln.meta ? doc.heightOfString(ln.meta, { width: fixed[1].w - 6 }) : 0;
        const taxLine = intra ? 2 : 1;
        const rowH = Math.max(descH + metaH + 10, 18 + taxLine * 0);

        if (y + rowH > bottom - 150) {
          doc.addPage(); drawHeader(); y = 80; drawTableHead();
        }

        const half = ln.tax / 2;
        const cell = {
          sn: String(i + 1), hsn: ln.hsn, qty: String(ln.qty), gross: money(ln.gross),
          disc: ln.discount ? `-${money(ln.discount)}` : "0.00", taxable: money(ln.taxable),
          cgst: `${money(half)}\n@${ln.rate / 2}%`, sgst: `${money(half)}\n@${ln.rate / 2}%`,
          igst: `${money(ln.tax)}\n@${ln.rate}%`, total: money(ln.total),
        };
        doc.font("Helvetica").fontSize(8).fillColor(INK);
        fixed.forEach((c) => {
          if (c.key === "desc") return;
          doc.text(cell[c.key], c.x + 3, y + 5, { width: c.w - 6, align: c.align });
        });
        doc.font("Helvetica-Bold").fontSize(8.2).fillColor(INK).text(ln.name, fixed[1].x + 3, y + 5, { width: fixed[1].w - 6 });
        if (ln.meta) doc.font("Helvetica").fontSize(7.2).fillColor(MUTED).text(ln.meta, fixed[1].x + 3, doc.y + 1, { width: fixed[1].w - 6 });

        y += rowH + 4;
        doc.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor(LINE).stroke();
        totals.qty += ln.name.startsWith("Shipping") ? 0 : ln.qty;
        totals.gross += ln.gross; totals.disc += ln.discount; totals.taxable += ln.taxable;
        totals.tax += ln.tax; totals.total += ln.total;
      });

      // Totals row
      doc.rect(L, y, W, 20).fill(HEAD);
      doc.font("Helvetica-Bold").fontSize(8).fillColor(INK);
      const tcell = {
        desc: "TOTAL", qty: String(totals.qty), gross: money(totals.gross),
        disc: totals.disc ? `-${money(totals.disc)}` : "0.00", taxable: money(totals.taxable),
        cgst: money(totals.tax / 2), sgst: money(totals.tax / 2), igst: money(totals.tax), total: money(totals.total),
      };
      fixed.forEach((c) => tcell[c.key] && doc.text(tcell[c.key], c.x + 3, y + 6, { width: c.w - 6, align: c.align }));
      y += 30;

      if (y > bottom - 150) { doc.addPage(); drawHeader(); y = 80; }

      /* Summary (right) + words (left) */
      const sx = L + W * 0.55, sw = R - sx;
      const rows = [
        ["Total Taxable Value", money(totals.taxable)],
        ...(intra
          ? [["CGST", money(totals.tax / 2)], ["SGST", money(totals.tax / 2)]]
          : [["IGST", money(totals.tax)]]),
        ...(discount > 0 ? [["Coupon / Offer Discount (incl.)", `-${money(discount)}`, GREEN]] : []),
        ["Shipping", shipping > 0 ? money(shipping) : "FREE", shipping > 0 ? INK : GREEN],
        ...(wallet > 0 ? [["Paid via Wallet", `-${money(wallet)}`, GREEN]] : []),
      ];
      let ry = y;
      rows.forEach(([k, v, color]) => {
        doc.font("Helvetica").fontSize(8.8).fillColor(MUTED).text(k, sx, ry, { width: sw * 0.6 });
        doc.fillColor(color || INK).text(v, sx, ry, { width: sw, align: "right" });
        ry += 15;
      });
      doc.moveTo(sx, ry + 2).lineTo(R, ry + 2).lineWidth(0.8).strokeColor(INK).stroke();
      ry += 8;
      doc.font("Helvetica-Bold").fontSize(12).fillColor(INK).text("Grand Total", sx, ry, { width: sw * 0.5 });
      doc.text(`Rs. ${money(grandTotal)}`, sx, ry, { width: sw, align: "right" });
      ry += 18;
      const paid = /cash|cod/i.test(String(order.paymentMethod)) && !order.isPaid;
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(paid ? "#B45309" : GREEN)
        .text(paid ? "Amount payable on delivery" : "PAID", sx, ry, { width: sw, align: "right" });
      ry += 14;

      const wx = L, ww = W * 0.5;
      doc.font("Helvetica").fontSize(8).fillColor(MUTED).text("Amount in words", wx, y);
      doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(inWords(grandTotal), wx, doc.y + 2, { width: ww });
      doc.font("Helvetica").fontSize(8).fillColor(MUTED)
        .text(`Whether tax is payable under reverse charge: No`, wx, doc.y + 8, { width: ww });

      y = Math.max(ry, doc.y) + 24;

      /* Declaration */
      if (y > bottom - 50) { doc.addPage(); drawHeader(); y = 80; }
      doc.font("Helvetica").fontSize(7.8).fillColor(MUTED).text(
        "Declaration: We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct. " +
        "Prices are inclusive of GST. Returns & exchanges are subject to Raphaaa's return policy.",
        L, y, { width: W }
      );

      /* Footer on every page */
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc.page.margins.bottom = 0; // footer sits inside the margin — don't auto-add pages
        const fy = doc.page.height - 48;
        doc.moveTo(L, fy).lineTo(R, fy).lineWidth(0.5).strokeColor(LINE).stroke();
        doc.font("Helvetica").fontSize(7.5).fillColor(MUTED);
        doc.text("This is a computer-generated invoice and does not require a physical signature.", L, fy + 8, { width: W * 0.7, lineBreak: false });
        doc.text(`${s.website}  |  Page ${i + 1} of ${range.count}`, L, fy + 8, { width: W, align: "right", lineBreak: false });
        doc.rect(0, doc.page.height - 6, doc.page.width, 6).fill(BRAND);
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

/* ── Persisted invoice ───────────────────────────────────────────────────── */
const financialYear = (d = new Date()) => {
  const ist = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const y = ist.getMonth() >= 3 ? ist.getFullYear() : ist.getFullYear() - 1;
  return `${String(y).slice(-2)}-${String(y + 1).slice(-2)}`;
};

/**
 * Assigns a permanent invoice number/date to the order (once), builds the PDF,
 * uploads it to Cloudinary and stores the URL on the order.
 * Returns { buffer, order, filename }. Upload failure is non-fatal.
 */
async function ensureInvoice(orderOrId, pricing = null) {
  const Order = require("../models/Order");
  const Counter = require("../models/Counter");

  const load = (id) => Order.findById(id).populate("user", "name email").populate("orderItems.productId", "sku");
  let order = typeof orderOrId === "object" && orderOrId?._id ? await load(orderOrId._id) : await load(orderOrId);
  if (!order) throw new Error("Order not found");

  if (!order.invoice?.number) {
    const fy = financialYear(order.createdAt || new Date());
    const seq = await Counter.next(`invoice:${fy}`);
    const prefix = env("INVOICE_PREFIX", "RPH");
    const number = `${prefix}/${fy}/${String(seq).padStart(6, "0")}`;
    const claimed = await Order.findOneAndUpdate(
      { _id: order._id, "invoice.number": { $exists: false } },
      { $set: { "invoice.number": number, "invoice.date": new Date() } },
      { new: true }
    );
    order = claimed ? await load(order._id) : await load(order._id);
  }

  const plain = order.toObject();
  // Fill transaction id for prepaid orders if not on the order itself.
  if (!plain.paymentResult?.id && !/cash|cod/i.test(String(plain.paymentMethod))) {
    try {
      const Payment = require("../models/payment");
      const p = await Payment.findOne({ orderId: order._id }).lean();
      if (p?.razorpayPaymentId) plain.paymentResult = { id: p.razorpayPaymentId };
    } catch { /* optional */ }
  }

  const buffer = await buildInvoicePDF(plain, pricing);
  const filename = `Invoice_${String(order.invoice.number).replace(/\//g, "-")}.pdf`;

  if (!order.invoice.url && process.env.CLOUDINARY_CLOUD_NAME) {
    try {
      const cloudinary = require("../config/cloudinary");
      const publicId = `invoices/${filename.replace(/\.pdf$/, "")}`;
      const result = await new Promise((res, rej) => {
        cloudinary.uploader
          .upload_stream({ resource_type: "raw", public_id: `${publicId}.pdf`, overwrite: true }, (e, r) => (e ? rej(e) : res(r)))
          .end(buffer);
      });
      await Order.updateOne(
        { _id: order._id },
        { $set: { "invoice.url": result.secure_url, "invoice.publicId": result.public_id } }
      );
      order.invoice.url = result.secure_url;
    } catch (e) {
      console.error("[Invoice] Cloudinary upload failed:", e.message);
    }
  }

  return { buffer, order, filename };
}

module.exports = { buildInvoicePDF, ensureInvoice, inWords };
