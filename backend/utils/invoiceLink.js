const crypto = require("crypto");

// Signed, unguessable invoice links: <orderMongoId>.<hmac>.
// The WhatsApp button only carries the token; the base URL lives in the template.
const secret = () => process.env.INVOICE_LINK_SECRET || process.env.JWT_SECRET || "raphaaa-invoice";
const sign = (id) => crypto.createHmac("sha256", secret()).update(String(id)).digest("hex").slice(0, 24);

const invoiceToken = (orderId) => `${orderId}.${sign(orderId)}`;

const verifyInvoiceToken = (token) => {
  const [id, sig] = String(token || "").replace(/\.pdf$/i, "").split(".");
  if (!/^[a-f0-9]{24}$/i.test(id || "") || !sig) return null;
  const expected = sign(id);
  if (sig.length !== expected.length) return null;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? id : null;
};

const backendBase = () =>
  String(process.env.BACKEND_PUBLIC_URL || process.env.BACKEND_URL || "").replace(/\/+$/, "");

const invoiceUrl = (orderId) => `${backendBase()}/api/orders/public-invoice/${invoiceToken(orderId)}`;

module.exports = { invoiceToken, verifyInvoiceToken, invoiceUrl };
