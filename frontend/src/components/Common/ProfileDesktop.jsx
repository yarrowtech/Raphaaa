import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FiClipboard, FiEdit2, FiHeadphones, FiHeart, FiHome, FiLogOut, FiMapPin, FiPackage, FiPhone, FiPlus, FiTruck, FiUser } from "react-icons/fi";
import { LuBriefcase, LuTicket, LuWallet } from "react-icons/lu";
import { BsPatchCheckFill } from "react-icons/bs";
import { fetchUserOrders } from "../../redux/slices/orderSlice";
import { displayEmail } from "../../utils/orderTimeline";
import { isDelivered, shortDate, STOPPED } from "../../utils/orderStatus";
import OrderProgress from "./OrderProgress";

const cx = (...c) => c.filter(Boolean).join(" ");
const CARD = "rounded-xl border border-gray-200 bg-white";
const LINK = "text-xs font-bold text-sky-600 hover:underline";
const OUTLINE = "inline-flex items-center justify-center gap-1.5 rounded-md border border-sky-500 bg-white px-3 h-8 text-xs font-bold text-sky-600 hover:bg-sky-50";
const API = import.meta.env.VITE_BACKEND_URL;
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("userToken")}` });

const NAV = [
  ["account", "My Account", FiHome],
  ["orders", "My Orders", FiClipboard],
  ["wishlist", "Wishlist", FiHeart],
  ["address", "Addresses", FiMapPin],
  ["wallet", "Wallet", LuWallet],
  ["coupons", "Coupons & Offers", LuTicket],
  ["complaint", "Help & Support", FiHeadphones],
];

/* ── Left menu ───────────────────────────────────────────── */
export const ProfileSidebar = ({ user, activeTab, onSelect, onLogout }) => {
  const row = "w-full flex items-center gap-3 rounded-lg px-3 h-10 text-[13px] font-semibold transition";
  return (
    <aside className="w-56 shrink-0 sticky top-[72px] h-[calc(100vh-72px)] overflow-y-auto border-r border-gray-200 bg-gray-50 p-3">
      <div className="mb-3 flex items-center gap-2.5 px-2 pt-1">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-lg">
          {user?.photo ? <img src={user.photo} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <FiUser />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold">{user?.name}</p>
          <p className="truncate text-[11px] text-gray-600">{user?.mobile ? `+91 ${String(user.mobile).replace(/^\+?91(?=\d{10}$)/, "")}` : displayEmail(user?.email)}</p>
        </div>
      </div>
      <nav className="space-y-0.5">
        {NAV.map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => onSelect(id)} aria-current={activeTab === id ? "page" : undefined} className={cx(row, activeTab === id ? "bg-sky-100 text-sky-700" : "text-[#17181A] hover:bg-sky-50")}>
            <Icon className="text-[17px]" /> {label}
          </button>
        ))}
      </nav>
      <div className="mx-2 my-2 border-t border-gray-200" />
      <button type="button" onClick={onLogout} className={cx(row, "text-sky-600 hover:bg-sky-50")}><FiLogOut className="text-[17px]" /> Logout</button>
    </aside>
  );
};

/* ── Photo, name and contact ─────────────────────────────── */
const ProfileCard = ({ user }) => {
  const [verified, setVerified] = useState(Boolean(user?.mobileVerified));
  const email = displayEmail(user?.email);

  // The login response does not say whether the mobile number is verified.
  useEffect(() => {
    axios.get(`${API}/api/users/profile`, { headers: authHeaders() })
      .then(({ data }) => setVerified(Boolean(data?.mobileVerified)))
      .catch(() => {});
  }, []);

  return (
    <section className="flex items-center gap-5 rounded-xl bg-linear-to-r from-sky-100 to-sky-50 px-5 py-4">
      <div className="w-20 h-20 shrink-0 overflow-hidden rounded-full bg-sky-500 text-white text-2xl font-bold flex items-center justify-center">
        {user?.photo ? <img src={user.photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" /> : (user?.name || "U")[0].toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-lg font-extrabold leading-tight truncate">{user?.name}</p>
        {email && <p className="mt-0.5 text-[13px] text-gray-600 truncate">{email}</p>}
        {user?.mobile && (
          <p className="mt-1 flex items-center gap-2 text-[13px] text-gray-600">
            <FiPhone /> +91 {String(user.mobile).replace(/^\+?91(?=\d{10}$)/, "")}
            {verified && <span className="ml-1 flex items-center gap-1 text-xs font-semibold text-green-700"><BsPatchCheckFill /> Verified</span>}
          </p>
        )}
      </div>
      <Link to="/update-profile" className={OUTLINE}><FiEdit2 /> Edit Profile</Link>
    </section>
  );
};

/* ── Recent order ────────────────────────────────────────── */
const RecentOrder = ({ order, loading }) => {
  if (!order) {
    return (
      <p className="py-6 text-center text-[13px] text-gray-500">
        {loading ? "Loading your orders…" : <>You have no orders yet. <Link to="/collections/all" className="font-bold text-sky-600 hover:underline">Start shopping</Link></>}
      </p>
    );
  }
  const count = order.orderItems.reduce((n, it) => n + it.quantity, 0);
  return (
    <div className="flex items-center gap-4 pt-3">
      <img src={order.orderItems[0]?.image || "/no-image.png"} alt="" className="w-16 h-[72px] shrink-0 rounded-lg bg-gray-100 object-cover object-top" />
      <div className="w-44 xl:w-48 shrink-0 text-xs">
        <p className="font-bold break-words">Order ID: #{order.orderId}</p>
        <p className="mt-1">{count} item{count > 1 ? "s" : ""} <span className="mx-1 text-gray-300">|</span> <strong>₹{Math.round(order.totalPrice).toLocaleString("en-IN")}</strong></p>
        <p className="mt-1 text-[11px] text-gray-500">Placed on: {shortDate(order.createdAt, "numeric")}</p>
      </div>
      <div className="flex flex-1 min-w-0 items-center self-stretch border-x border-gray-200 px-2">{STOPPED.includes(order.status)
        ? <p className="flex-1 text-center text-[13px] font-semibold text-gray-600">This order is {order.status.startsWith("RTO") ? "being returned to us" : order.status.toLowerCase()}.</p>
        : <OrderProgress order={order} />}</div>
      <div className="w-28 shrink-0 space-y-2">
        <Link to={`/track/${order._id}`} className="flex h-8 items-center justify-center gap-1.5 rounded-md bg-sky-500 text-xs font-bold text-white hover:bg-sky-600"><FiTruck /> Track Order</Link>
        <Link to={`/order/${order._id}`} className={cx(OUTLINE, "w-full")}>View Details</Link>
      </div>
    </div>
  );
};

const SectionHead = ({ icon: Icon, title, action, onAction }) => (
  <div className="flex items-center gap-2.5">
    <Icon className="text-lg text-sky-600" />
    <h2 className="flex-1 text-sm font-bold">{title}</h2>
    <button type="button" onClick={onAction} className={LINK}>{action} →</button>
  </div>
);

/* ── "My Account" overview ───────────────────────────────── */
export const AccountOverview = ({ user, addresses, addressesLoading, coupons, onSelect }) => {
  const dispatch = useDispatch();
  const { orders, loading } = useSelector((s) => s.orders);
  const [wishCount, setWishCount] = useState(null);

  useEffect(() => {
    dispatch(fetchUserOrders());
    axios.get(`${API}/api/wishlist`, { headers: authHeaders() })
      .then(({ data }) => setWishCount(Array.isArray(data) ? data.length : 0))
      .catch(() => {});
  }, [dispatch]);

  const firstLoad = loading && !orders.length;
  const recent = orders.reduce((a, b) => (!a || new Date(b.createdAt) > new Date(a.createdAt) ? b : a), null);
  const stats = [
    ["orders", "Total Orders", firstLoad ? null : orders.length, FiPackage, "bg-pink-50", "text-pink-600"],
    ["orders", "Delivered", firstLoad ? null : orders.filter(isDelivered).length, FiTruck, "bg-sky-50", "text-sky-600"],
    ["wishlist", "Wishlist Items", wishCount, FiHeart, "bg-amber-50", "text-amber-600"],
    ["coupons", "Active Coupons", coupons.filter((c) => c.status !== "used" && c.status !== "expired").length, LuTicket, "bg-green-50", "text-green-600"],
  ];
  const defaultIndex = Math.max(0, addresses.findIndex((a) => a.isDefault));
  const shownAddresses = addresses.length ? [addresses[defaultIndex], ...addresses.filter((_, i) => i !== defaultIndex)].slice(0, 2) : [];

  return (
    <div className="space-y-4 text-[#17181A]">
      <div>
        <h1 className="text-xl font-extrabold leading-tight">My Account</h1>
        <p className="text-[13px] text-gray-600">Manage your profile, orders, addresses and preferences</p>
      </div>

      <ProfileCard user={user} />

      <div className="grid grid-cols-4 gap-3">
        {stats.map(([tab, label, value, Icon, bg, color]) => (
          <button key={label} type="button" onClick={() => onSelect(tab)} className={cx("flex items-center gap-3.5 rounded-xl px-4 py-3 text-left transition hover:brightness-95", bg)}>
            <Icon className={cx("shrink-0 text-2xl", color)} />
            <span><strong className="block text-lg leading-tight">{value ?? "–"}</strong><span className="text-xs text-gray-600">{label}</span></span>
          </button>
        ))}
      </div>

      <section className={cx(CARD, "p-4")}>
        <SectionHead icon={FiMapPin} title="Saved Addresses" action="Manage" onAction={() => onSelect("address")} />
        <div className="mt-3 grid grid-cols-2 gap-3">
          {shownAddresses.map((a, i) => {
            const Icon = a.addressType === "Work" ? LuBriefcase : a.addressType === "Other" ? FiMapPin : FiHome;
            return (
              <div key={a._id || i} className="flex gap-3 rounded-lg border border-gray-200 p-3">
                <Icon className="mt-0.5 shrink-0 text-lg" />
                <div className="min-w-0 text-xs text-gray-600">
                  <p className="flex gap-1.5 text-[11px] font-bold">
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[#17181A]">{a.addressType || "Home"}</span>
                    {i === 0 && <span className="rounded bg-green-100 px-1.5 py-0.5 text-green-700">Default</span>}
                  </p>
                  <p className="mt-1.5 truncate">{a.address}</p>
                  <p className="truncate">{a.city} - {a.postalCode}, {a.state}</p>
                </div>
              </div>
            );
          })}
          {shownAddresses.length < 2 && (
            <button type="button" onClick={() => onSelect("address")} className="flex min-h-[76px] items-center justify-center gap-2 rounded-lg border border-dashed border-sky-300 text-xs font-bold text-sky-600 hover:bg-sky-50">
              {addressesLoading ? "Loading…" : <><FiPlus /> Add New Address</>}
            </button>
          )}
        </div>
      </section>

      <section className={cx(CARD, "p-4")}>
        <div className="border-b border-gray-100 pb-3"><SectionHead icon={FiPackage} title="Recent Order" action="View All Orders" onAction={() => onSelect("orders")} /></div>
        <RecentOrder order={recent} loading={loading} />
      </section>
    </div>
  );
};
