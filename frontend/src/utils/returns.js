// Return and exchange requests: names, steps and small rules shared by the customer and admin pages.
export const RETURN_REASONS = [
  ["damaged", "Item is damaged"],
  ["defective", "Item is defective"],
  ["wrong_item", "Wrong item received"],
  ["size_issue", "Size does not fit"],
  ["quality_issue", "Quality is not as expected"],
  ["changed_mind", "Changed my mind"],
  ["other", "Other"],
];
export const NEEDS_PHOTO = ["damaged", "defective", "wrong_item"];

export const RETURN_LABELS = {
  requested: "Requested",
  approved: "Approved",
  rejected: "Not Approved",
  cancelled: "Cancelled",
  pickup_scheduled: "Pickup Booked",
  picked_up: "Picked Up",
  in_transit_to_warehouse: "On the Way to Us",
  received_at_warehouse: "Received",
  inspection_passed: "Quality Check Passed",
  inspection_failed: "Quality Check Failed",
  refund_completed: "Refund Sent",
  replacement_processing: "Replacement Packed",
  replacement_dispatched: "Replacement Shipped",
  replacement_delivered: "Replacement Delivered",
};
export const returnLabel = (status) => RETURN_LABELS[status] || String(status || "").replaceAll("_", " ");
export const isStoppedReturn = (status) => ["rejected", "cancelled", "inspection_failed"].includes(status);
export const isDoneReturn = (status) => isStoppedReturn(status) || ["refund_completed", "replacement_delivered"].includes(status);

/* The steps shown to the customer, and how many of them are done. */
export const returnSteps = (request) => {
  const exchange = request.requestType === "replace" && request.status !== "refund_completed";
  const steps = ["Requested", "Approved", "Picked Up", "Received", "Checked", exchange ? "Replacement Sent" : "Refund Sent"];
  const done = {
    requested: 1, approved: 2, pickup_scheduled: 2, picked_up: 3, in_transit_to_warehouse: 3, received_at_warehouse: 4,
    inspection_passed: 5, replacement_processing: 5, replacement_dispatched: 6, replacement_delivered: 6, refund_completed: 6,
  }[request.status] || 1;
  return { steps, done };
};

const orderIdOf = (request) => String(request.order?._id || request.order);
export const returnsOf = (order, requests) => (requests || []).filter((r) => orderIdOf(r) === String(order._id));

/* Are there pieces of this order without a request? (The server also checks the return period.) */
export const canAskReturn = (order, requests) => {
  const ordered = (order.orderItems || []).reduce((n, it) => n + it.quantity, 0);
  const asked = returnsOf(order, requests).filter((r) => r.status !== "cancelled").reduce((n, r) => n + (r.items || []).reduce((m, it) => m + it.quantity, 0), 0);
  return order.status === "Delivered" && asked < ordered;
};
export const canCancelReturn = (request) => ["requested", "approved"].includes(request.status) && !request.shiprocketReverse?.shipmentId;
