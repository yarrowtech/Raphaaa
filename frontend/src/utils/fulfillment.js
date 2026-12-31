import axios from "axios";

const API = `${import.meta.env.VITE_BACKEND_URL}/api/fulfillment`;
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } });

export const errorText = (err) => err.response?.data?.message || "Something went wrong. Please try again.";
export const load = (path, params) => axios.get(API + path, { ...auth(), params }).then((r) => r.data);
export const post = (path, body) => axios.post(API + path, body, auth()).then((r) => r.data);

/* Tells the sidebar that its numbers changed. */
export const CHANGED = "fulfillment:changed";
const changed = (data) => { window.dispatchEvent(new Event(CHANGED)); return data; };

/* One step of an order. A photo is sent together with the answers as a form. */
export const doStep = (id, action, answers = {}, photo = null) => {
  let body = answers;
  if (photo) {
    body = new FormData();
    body.append("data", JSON.stringify(answers));
    body.append("photo", photo);
  }
  return post(`/orders/${id}/${action}`, body).then(changed);
};
export const doMany = (action, body) => post(`/bulk/${action}`, body).then(changed);

export const NEXT = {
  claim: "Claim Order", confirm: "Verify & Confirm", "start-picking": "Start Picking", "complete-picking": "Complete Picking",
  "pass-qc": "Pass Quality Check", pack: "Complete Packaging", ship: "Send to Shiprocket", "assign-courier": "Assign Courier",
  label: "Generate Label", "attach-label": "Attach Label", "schedule-pickup": "Schedule Pickup", manifest: "Generate Manifest",
  handover: "Confirm Handover", sync: "Sync Tracking", reschedule: "Reschedule Pickup", resume: "Resume Order", report: "Report Issue", manual: "Do by Hand",
};

/* Problems, and whether a photo is needed */
export const ISSUES = [
  ["stock_unavailable", "Stock not available"], ["damaged", "Damaged product", true], ["qc_failed", "Quality check failed", true],
  ["payment_failed", "Payment could not be verified"], ["wrong_address", "Incorrect address"], ["not_serviceable", "PIN code not serviceable"],
  ["shiprocket_failed", "Shiprocket error"], ["courier_failed", "Courier could not be assigned"], ["label_failed", "Label could not be made"],
  ["pickup_failed", "Pickup failed"], ["delivery_failed", "Delivery failed"], ["ndr", "Customer not reachable (NDR)"], ["rto", "Returning to us (RTO)"], ["other", "Other problem"],
];
export const QC_CHECKS = [
  ["product", "Correct product"], ["sku", "Correct SKU"], ["size", "Correct size"], ["colour", "Correct colour"], ["quantity", "Correct quantity"],
  ["clean", "No stains or damage"], ["noDefects", "No manufacturing defects"], ["tags", "Brand tags on"],
];
export const PACK_CHECKS = [
  ["verified", "All products verified"], ["folded", "Folded properly"], ["tags", "Tags attached"], ["protective", "Protective packaging used"],
  ["invoice", "Invoice or packing slip inside"], ["sealed", "Outer bag sealed"],
];
export const HANDOVER_CHECKS = [
  ["label", "Label attached"], ["awb", "AWB number verified"], ["sealed", "Parcel sealed"], ["manifest", "Manifest prepared"], ["handed", "Parcel given to the courier"],
];

const TONES = {
  new: "sky", claimed: "sky", confirmed: "sky", picking: "amber", quality_check: "amber", packaging: "amber", packed: "violet", shipment_created: "violet",
  awb_assigned: "violet", label_generated: "violet", pickup_scheduled: "indigo", ready_for_handover: "indigo", handed_over: "indigo", delivered: "emerald",
  on_hold: "orange", pickup_failed: "red", undelivered: "red", lost_or_damaged: "red", rto_initiated: "orange", rto_in_transit: "orange", rto_delivered: "orange", cancelled: "gray",
};
const TONE_CLASS = {
  sky: "border-sky-200 bg-sky-50 text-sky-700", amber: "border-amber-200 bg-amber-50 text-amber-800", violet: "border-violet-200 bg-violet-50 text-violet-700",
  indigo: "border-indigo-200 bg-indigo-50 text-indigo-700", emerald: "border-emerald-200 bg-emerald-50 text-emerald-700", orange: "border-orange-200 bg-orange-50 text-orange-700",
  red: "border-red-200 bg-red-50 text-red-700", gray: "border-gray-200 bg-gray-100 text-gray-600", blue: "border-blue-200 bg-blue-50 text-blue-700",
};
export const stageClass = (stage) => TONE_CLASS[TONES[stage] || "blue"];

/* Date for a date field, in Indian time */
export const dayFromNow = (days = 0) => new Date(Date.now() + 5.5 * 3600000 + days * 86400000).toISOString().slice(0, 10);
export const dayText = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/* A page that goes in the parcel: what is inside and for whom, without prices. */
export const printPackingSlip = (order) => {
  const page = window.open("", "_blank", "width=720,height=800");
  if (!page) return false;
  page.document.write(`<!doctype html><title>Packing slip ${esc(order.orderId)}</title><style>body{font:14px Arial,sans-serif;margin:32px;color:#111}h1{font-size:18px;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border:1px solid #bbb;padding:8px;text-align:left}p{margin:4px 0}</style>
<h1>Raphaaa</h1><p>Packing slip</p><p><b>Order #${esc(order.orderId)}</b> · ${esc(new Date(order.createdAt).toLocaleDateString("en-IN"))}</p>
<p><b>${esc(order.customer)}</b><br>${esc(order.contact.address)}<br>${esc(order.contact.phone)}</p>
<table><tr><th>Product</th><th>SKU</th><th>Size</th><th>Colour</th><th>Qty</th></tr>${order.items.map((it) => `<tr><td>${esc(it.name)}</td><td>${esc(it.sku)}</td><td>${esc(it.size)}</td><td>${esc(it.color)}</td><td>${it.quantity}</td></tr>`).join("")}</table>
<p style="margin-top:16px">Thank you for shopping with Raphaaa.</p>`);
  page.document.close();
  page.focus();
  page.print();
  return true;
};
