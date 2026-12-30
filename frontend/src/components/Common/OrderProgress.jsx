import React from "react";
import { FiCheck, FiTruck } from "react-icons/fi";
import { buildOrderTimeline } from "../../utils/orderTimeline";
import { isDelivered, shortDate } from "../../utils/orderStatus";

const cx = (...c) => c.filter(Boolean).join(" ");
const STAGES = ["Order Confirmed", "Packed", "Shipped", "Out For Delivery", "Delivered"];
const STAGE_OF = {
  Packed: "Packed", Transfer: "Packed", "Pickup Scheduled": "Packed",
  "Picked Up": "Shipped", Shipped: "Shipped", "In Transit": "Shipped",
  "Out For Delivery": "Out For Delivery",
};

/* Delivery steps with the date each one was reached; "Packed" only when asked for. */
const OrderProgress = ({ order, showPacked = false, expected = "" }) => {
  const stages = STAGES.filter((s) => showPacked || s !== "Packed");
  const last = stages.length - 1;
  const current = isDelivered(order) ? last : Math.max(0, stages.indexOf(STAGE_OF[order.status]));
  const dates = new Map(buildOrderTimeline(order).map((g) => [g.stage, g.eventAt]));
  return (
    <ol className="flex w-full min-w-0">
      {stages.map((stage, i) => {
        const done = i <= current;
        return (
          <li key={stage} aria-current={i === current ? "step" : undefined} className="relative flex-1 text-center">
            {i > 0 && <span aria-hidden className={cx("absolute top-[11px] right-1/2 w-full h-0.5", done ? "bg-green-600" : "bg-gray-200")} />}
            {i === current && i < last && <span aria-hidden className="absolute left-1/2 top-0 h-6 w-6 -translate-x-1/2 rounded-full bg-green-500 opacity-75 motion-safe:animate-ping" />}
            <span aria-hidden className={cx("relative z-10 mx-auto flex w-6 h-6 items-center justify-center rounded-full text-xs", done ? "bg-green-600 text-white" : "border-2 border-gray-300 bg-white", i === current && i < last && "ring-4 ring-green-100")}>
              {done && (stage === "Out For Delivery" && i === current ? <FiTruck /> : <FiCheck strokeWidth={3} />)}
            </span>
            <span className={cx("mt-2 inline-block rounded-md px-1.5 py-0.5 text-[11px] leading-tight", done ? "font-bold" : "font-medium text-gray-500", i === current && i < last && "bg-green-100")}>{stage}</span>
            {done && dates.get(stage) && <span className="block text-[10px] text-gray-500">{shortDate(dates.get(stage))}</span>}
            {!done && i === last && expected && <span className="block text-[10px] text-gray-500">Expected by {expected}</span>}
          </li>
        );
      })}
    </ol>
  );
};

export default OrderProgress;
