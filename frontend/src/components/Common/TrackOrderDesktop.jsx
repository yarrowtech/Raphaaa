import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { FiArrowLeft, FiArrowUpRight, FiCalendar, FiCopy, FiHome, FiMapPin, FiPackage, FiPhone, FiTruck } from "react-icons/fi";
import { logout } from "../../redux/slices/authSlice";
import { clearCart } from "../../redux/slices/cartSlice";
import { displayColorName } from "../../utils/colorCatalog";
import { courierOf } from "../../utils/courier";
import { isDelivered, shortDate, STOPPED } from "../../utils/orderStatus";
import OrderProgress from "./OrderProgress";
import { StatusPill, StoppedNote } from "./OrderStatus";
import { ProfileSidebar } from "./ProfileDesktop";

const CARD = "rounded-lg border border-gray-200 bg-white";
const OUTLINE = "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-sky-500 bg-white px-3 text-xs font-bold text-sky-600 hover:bg-sky-50";
const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const day = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const CopyButton = ({ text, label }) => (
  <button type="button" aria-label={`Copy ${label}`} onClick={() => navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`), () => toast.error("Could not copy"))} className="text-gray-600 hover:text-sky-600"><FiCopy /></button>
);

const Item = ({ item }) => {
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
    </li>
  );
};

/* Laptop / desktop view of /track/:id, inside the account layout. */
const TrackOrderDesktop = ({ order, user }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const courier = courierOf(order);
  const stopped = STOPPED.includes(order.status);
  const moving = !stopped && !isDelivered(order);
  const address = order.shippingAddress || {};
  const items = order.orderItems || [];
  const count = items.reduce((n, it) => n + it.quantity, 0);

  const openTab = (tab) => navigate(tab === "wishlist" ? "/wishlist" : tab === "account" ? "/profile" : `/profile?tab=${tab}`);
  const signOut = () => {
    dispatch(logout());
    dispatch(clearCart());
    navigate("/login");
  };

  return (
    <div className="profile-desktop hidden min-h-screen bg-white text-[#17181A] lg:block">
      <div className="flex min-h-screen items-start">
        <ProfileSidebar user={user} activeTab="orders" onSelect={openTab} onLogout={signOut} />
        <main className="min-w-0 flex-1 px-6 py-4">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
            <Link to="/" className="flex items-center gap-1.5 hover:text-sky-600"><FiHome /> Home</Link> ›
            <Link to="/profile?tab=orders" className="hover:text-sky-600">My Orders</Link> ›
            <span className="text-[#17181A]">Track Order</span>
          </nav>
          <div className="mt-3 flex items-center gap-2.5">
            <Link to="/profile?tab=orders" aria-label="Back to My Orders" className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-lg hover:border-sky-500 hover:bg-sky-50 hover:text-sky-600"><FiArrowLeft /></Link>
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
                  <ul className="divide-y divide-gray-100">{items.map((it, i) => <Item key={i} item={it} />)}</ul>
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
        </main>
      </div>
    </div>
  );
};

export default TrackOrderDesktop;
