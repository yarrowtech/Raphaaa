import React from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { FiArrowLeft, FiCopy } from "react-icons/fi";
import { displayColorName } from "../../utils/colorCatalog";
import { rupees } from "../../utils/orderStatus";

/* Shared by the desktop Track Order and Order Details pages. */

export const CopyButton = ({ text, label }) => (
  <button type="button" aria-label={`Copy ${label}`} onClick={() => navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`), () => toast.error("Could not copy"))} className="text-gray-600 hover:text-sky-600"><FiCopy /></button>
);

export const BackToOrders = () => (
  <Link to="/profile?tab=orders" aria-label="Back to My Orders" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 text-lg hover:border-sky-500 hover:bg-sky-50 hover:text-sky-600"><FiArrowLeft /></Link>
);

export const OrderItem = ({ item, showTotal = false }) => {
  const mrp = Number(item.productId?.price || 0);
  const off = mrp > item.price ? Math.round(((mrp - item.price) / mrp) * 100) : 0;
  const details = [item.size && `Size: ${item.size}`, item.color && `Colour: ${displayColorName("", item.color)}`].filter(Boolean);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <img src={item.image || "/no-image.png"} alt="" className="h-14 w-14 shrink-0 rounded-md bg-gray-100 object-cover object-top" />
      <div className="min-w-0 flex-1 text-xs">
        <p className="truncate font-bold">{item.name}</p>
        <p className="mt-0.5 text-[11px] text-gray-600">{details.join("  |  ")}</p>
        <p className="mt-0.5 flex items-baseline gap-1.5">
          <strong className="text-[13px]">{rupees(item.price)}</strong>
          {off > 0 && <><s className="text-[11px] text-gray-500">{rupees(mrp)}</s><span className="text-[11px] font-bold text-red-600">{off}% OFF</span></>}
        </p>
      </div>
      <span className="text-xs">Qty: {item.quantity}</span>
      {showTotal && <strong className="w-20 text-right text-[13px]">{rupees(item.price * item.quantity)}</strong>}
    </li>
  );
};
