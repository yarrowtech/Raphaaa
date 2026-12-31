// Shared by the desktop account overview and My Orders.
export const STOPPED = ["Cancelled", "Refunded", "RTO Initiated", "RTO Delivered"];
export const isDelivered = (order) => order.status === "Delivered" || (order.isDelivered && !STOPPED.includes(order.status));

export const shortDate = (d, year) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year, hour: "2-digit", minute: "2-digit" });

export const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(Number(n || 0)) ? 0 : 2, maximumFractionDigits: 2 })}`;

const LABELS = {
  Processing: "Order Confirmed",
  Transfer: "Packed",
  "Pickup Scheduled": "Ready to Ship",
  "Picked Up": "Shipped",
  "Out For Delivery": "Out for Delivery",
  "RTO Initiated": "Returning to Us",
  "RTO Delivered": "Returned to Us",
};
export const statusLabel = (status) => LABELS[status] || status;

const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/* Units left of the colour and size that were ordered. */
export const stockOf = (product, item) => {
  if (product.isPublished === false) return 0;
  if (product.colorVariants?.length) {
    const colour = product.colorVariants.find((c) => same(c.color, item.color) || same(c.colorName, item.color));
    return Number(colour?.sizes?.find((s) => same(s.size, item.size))?.countInStock || 0);
  }
  if (product.variants?.length) {
    return Number(product.variants.find((v) => same(v.color, item.color) && same(v.size, item.size))?.countInStock || 0);
  }
  return Number(product.countInStock || 0);
};
