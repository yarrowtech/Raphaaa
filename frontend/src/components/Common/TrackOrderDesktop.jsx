import React from "react";
import { FiArrowUpRight, FiCalendar, FiMapPin, FiPackage, FiPhone, FiTruck } from "react-icons/fi";
import { courierOf } from "../../utils/courier";
import { isDelivered, shortDate, STOPPED } from "../../utils/orderStatus";
import AccountPageLayout from "./AccountPageLayout";
import { BackToOrders, CopyButton, OrderItem } from "./OrderParts";
import OrderProgress from "./OrderProgress";
import { StatusPill, StoppedNote } from "./OrderStatus";

const CARD = "rounded-lg border border-gray-200 bg-white";
const OUTLINE = "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-sky-500 bg-white px-3 text-xs font-bold text-sky-600 hover:bg-sky-50";
const day = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/* Laptop / desktop view of /track/:id, inside the account layout. */
const TrackOrderDesktop = ({ order, user }) => {
  const courier = courierOf(order);
  const stopped = STOPPED.includes(order.status);
  const moving = !stopped && !isDelivered(order);
  const address = order.shippingAddress || {};
  const items = order.orderItems || [];
  const count = items.reduce((n, it) => n + it.quantity, 0);

  return (
    <AccountPageLayout user={user} title="Track Order">
      <div className="mt-3 flex items-center gap-2.5">
        <BackToOrders />
        <FiMapPin className="text-[28px] text-sky-600" />
        <div>
          <h1 className="text-xl font-extrabold leading-tight">Track Your Order</h1>
          <p className="text-[13px] text-gray-600">Get the latest updates on your order and delivery.</p>
        </div>
      </div>

      <section className="mt-4 overflow-hidden rounded-xl border border-gray-200">
        <header className="flex items-center gap-5 border-b border-gray-200 bg-gray-50 px-4 py-3">
          <div className="flex-1">
            <p className="flex items-center gap-2 text-sm font-bold">Order ID: #{order.orderId} <CopyButton text={order.orderId} label="Order ID" /></p>
            <p className="mt-0.5 text-[11px] text-gray-600">Placed on: {shortDate(order.createdAt, "numeric")}</p>
          </div>
          <StatusPill order={order} />
          {moving && courier.expected && (
            <div className="flex items-center gap-2.5 border-l border-gray-300 pl-5">
              <FiCalendar className="text-lg" />
              <p className="text-[11px] text-gray-600">Estimated Delivery<strong className="block text-xs text-[#17181A]">{day(courier.expected)}</strong></p>
            </div>
          )}
        </header>

        <div className="space-y-3 p-4">
          <div className="py-2">{stopped ? <StoppedNote order={order} /> : <OrderProgress order={order} showPacked expected={courier.expected ? day(courier.expected) : ""} />}</div>

          {(courier.name || courier.awb) && (
            <div className={`${CARD} flex items-center gap-6 px-4 py-2.5`}>
              <FiTruck className="text-xl text-sky-600" />
              {courier.name && (
                <div className="text-[11px] text-gray-600">
                  Delivery Partner
                  <p className="mt-0.5 flex items-center gap-2 text-[13px] font-bold text-[#17181A]">
                    {courier.logo && <img src={courier.logo} alt="" className="h-6 w-auto" />}{courier.name}
                  </p>
                </div>
              )}
              {courier.awb && (
                <div className="border-l border-gray-200 pl-6 text-[11px] text-gray-600">
                  Tracking ID
                  <p className="mt-0.5 flex h-6 items-center gap-2 text-[13px] font-bold text-[#17181A]">{courier.awb} <CopyButton text={courier.awb} label="Tracking ID" /></p>
                </div>
              )}
              {moving && courier.phone && <a href={`tel:+91${courier.phone}`} className={`${OUTLINE} ml-auto`}><FiPhone /> Contact Delivery Partner</a>}
            </div>
          )}
          {moving && !courier.name && !courier.awb && <p className={`${CARD} flex items-center gap-2.5 px-4 py-2.5 text-xs text-gray-600`}><FiTruck className="text-lg text-sky-600" /> The delivery partner and tracking ID will show here once the courier shares them.</p>}

          <div className="grid grid-cols-5 items-start gap-3">
            <div className={`${CARD} col-span-3 px-4`}>
              <h2 className="border-b border-gray-100 py-2.5 text-[13px] font-bold">Items in this Order ({count})</h2>
              <ul className="divide-y divide-gray-100">{items.map((it, i) => <OrderItem key={i} item={it} />)}</ul>
            </div>
            <div className={`${CARD} col-span-2 px-4`}>
              <h2 className="flex items-center gap-2 border-b border-gray-100 py-2.5 text-[13px] font-bold"><FiMapPin className="text-base text-sky-600" /> Delivery Address</h2>
              <div className="space-y-1 py-2.5 text-xs text-gray-600">
                <p className="font-bold text-[#17181A]">{order.user?.name || order.guestName || user?.name}</p>
                <p className="break-words">{address.address}</p>
                <p>{address.city} - {address.postalCode}, {address.country}</p>
                {address.phone && <p className="flex items-center gap-1.5 pt-1"><FiPhone /> +91 {String(address.phone).replace(/^\+?91(?=\d{10}$)/, "")}</p>}
              </div>
            </div>
          </div>

          {courier.url && !stopped && (
            <div className="flex items-center gap-3 rounded-lg bg-sky-50 px-4 py-2.5">
              <FiPackage className="text-2xl text-sky-600" />
              <p className="flex-1 text-[11px] text-gray-600"><strong className="block text-[13px] text-sky-700">Track on Courier Website</strong>Get detailed tracking updates directly from the delivery partner.</p>
              <a href={courier.url} target="_blank" rel="noopener noreferrer" className={OUTLINE}>Open Tracking <FiArrowUpRight /></a>
            </div>
          )}
        </div>
      </section>
    </AccountPageLayout>
  );
};

export default TrackOrderDesktop;
