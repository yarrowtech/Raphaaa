import React from "react";
import { FiCheck, FiInfo, FiPackage, FiTruck, FiX } from "react-icons/fi";
import { isDelivered, shortDate, STOPPED } from "../../utils/orderStatus";

const cx = (...c) => c.filter(Boolean).join(" ");

const STATUS = {
  Processing: "Order Confirmed",
  Transfer: "Packed",
  "Pickup Scheduled": "Ready to Ship",
  "Picked Up": "Shipped",
  "Out For Delivery": "Out for Delivery",
  "RTO Initiated": "Returning to Us",
  "RTO Delivered": "Returned to Us",
};

export const StatusPill = ({ order }) => {
  const delivered = isDelivered(order);
  const stopped = STOPPED.includes(order.status);
  const moving = ["Shipped", "In Transit", "Picked Up", "Out For Delivery"].includes(order.status);
  const Icon = delivered ? FiCheck : stopped ? FiX : moving ? FiTruck : FiPackage;
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold", stopped ? "bg-red-50 text-red-600" : delivered || moving ? "bg-green-100 text-green-700" : "bg-sky-50 text-sky-700")}>
      <Icon className="text-sm" /> {delivered ? "Delivered" : STATUS[order.status] || order.status}
    </span>
  );
};

/* Shown instead of the steps when the order did not go through. */
export const StoppedNote = ({ order }) => {
  const at = order.cancellation?.cancelledAt;
  const refund = order.status === "Refunded" ? "completed" : order.refundTimeline?.status;
  const expected = order.refundTimeline?.expectedDate;
  const title =
    order.status === "Cancelled" ? `This order was cancelled${at ? ` on ${shortDate(at)}` : ""}.`
      : order.status === "Refunded" ? "This order was refunded."
      : order.status === "RTO Delivered" ? "This order could not be delivered and came back to us."
      : "This order could not be delivered and is coming back to us.";
  const money =
    refund === "completed" ? "Your refund is complete."
      : refund === "initiated" || refund === "processed" ? `Your refund has started${expected ? ` and is expected by ${new Date(expected).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}.`
      : !order.isPaid && !order.walletApplied ? "No payment was taken for this order."
      : "";
  return (
    <div className="flex w-full items-start gap-2.5 rounded-lg bg-red-50 px-3.5 py-3">
      <FiInfo className="mt-0.5 shrink-0 text-base text-red-600" />
      <div><p className="text-xs font-bold text-red-700">{title}</p>{money && <p className="mt-0.5 text-[11px] text-gray-700">{money}</p>}</div>
    </div>
  );
};
