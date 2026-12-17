import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { PieChart, Pie, Cell } from "recharts";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";

/* ── Status buckets ── */
const ORDERED    = ["Processing", "Packed"];
const TO_RECEIVE = ["Transfer", "Pickup Scheduled", "Picked Up", "Shipped", "In Transit", "Out For Delivery"];
const RECEIVED   = ["Delivered"];
const CANCELLED  = ["RTO Initiated", "RTO Delivered", "Refunded", "Cancelled"];

const BUCKETS = [
  { key: "ordered",   label: "Ordered",    color: "#2563eb", statuses: ORDERED },
  { key: "received",  label: "Received",   color: "#16A34A", statuses: RECEIVED },
  { key: "toReceive", label: "To Receive", color: "#F97316", statuses: TO_RECEIVE },
  { key: "cancelled", label: "Cancelled",  color: "#DC2626", statuses: CANCELLED },
];

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const MyActivity = () => {
  const navigate = useNavigate();
  const now = new Date();
  const [viewYear,  setViewYear]  = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [orders,    setOrders]    = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem("userToken");
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/orders/my-orders`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setOrders(Array.isArray(data) ? data : []);
      } catch {
        setOrders([]);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  };
  const nextMonth = () => {
    const today = new Date();
    if (viewYear === today.getFullYear() && viewMonth === today.getMonth()) return;
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  };

  const monthOrders = useMemo(() => {
    return orders.filter((o) => {
      const d = new Date(o.createdAt);
      return d.getFullYear() === viewYear && d.getMonth() === viewMonth;
    });
  }, [orders, viewYear, viewMonth]);

  const counts = useMemo(() => {
    const c = { ordered: 0, received: 0, toReceive: 0, cancelled: 0 };
    monthOrders.forEach((o) => {
      const s = o.status;
      if (ORDERED.includes(s))    c.ordered++;
      else if (RECEIVED.includes(s))   c.received++;
      else if (TO_RECEIVE.includes(s)) c.toReceive++;
      else if (CANCELLED.includes(s))  c.cancelled++;
    });
    return c;
  }, [monthOrders]);

  const total = monthOrders.length;

  const chartData = useMemo(() => {
    const data = BUCKETS.map((b) => ({ ...b, value: counts[b.key] })).filter((d) => d.value > 0);
    return data.length > 0 ? data : [{ key: "empty", label: "No orders", color: "#e5e7eb", value: 1 }];
  }, [counts]);

  const isCurrentMonth = viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const spent = monthOrders.filter((o) => !CANCELLED.includes(o.status)).reduce((sum, o) => sum + Number(o.totalPrice || 0), 0);
  const items = monthOrders.filter((o) => !CANCELLED.includes(o.status)).reduce((n, o) => n + (o.orderItems || []).reduce((m, it) => m + Number(it.quantity || 1), 0), 0);
  const avg = total - counts.cancelled > 0 ? spent / (total - counts.cancelled) : 0;
  const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const recent = [...monthOrders].sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt)).slice(0, 5);
  const bucketOf = (st) => BUCKETS.find((bk) => bk.statuses.includes(st)) || BUCKETS[0];
  const STAT_ICONS = {
    ordered: "M9 11V7a3 3 0 0 1 6 0v4M5 9h14l-1 11H6L5 9z",
    received: "M5 12l5 5L20 7",
    toReceive: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
    cancelled: "M6 6l12 12M18 6L6 18",
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] pb-16" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* Header */}
      <div className="fixed top-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur flex items-center gap-2 px-2 shadow-[0_1px_0_#EEE]">
        <button onClick={() => navigate("/profile")} aria-label="Go back" className="w-10 h-10 rounded-full flex items-center justify-center active:bg-gray-100">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="text-[17px] font-bold text-[#17181A]">My Activity</h1>
      </div>
      <div className="h-14" aria-hidden />

      {/* Hero */}
      <div className="relative mx-4 mt-4 rounded-3xl overflow-hidden bg-linear-to-br from-[#0284C7] via-[#2563EB] to-[#4F46E5] text-white px-5 pt-5 pb-6 shadow-lg shadow-indigo-200">
        <span className="absolute -top-12 -right-10 w-40 h-40 rounded-full bg-white/10" aria-hidden />
        <span className="absolute -bottom-14 -left-10 w-36 h-36 rounded-full bg-white/5" aria-hidden />
        <div className="relative flex items-center justify-between">
          <button onClick={prevMonth} aria-label="Previous month" className="w-9 h-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center active:bg-white/25">
            <FaChevronLeft className="text-xs" />
          </button>
          <p className="text-[16px] font-bold tracking-wide">{MONTHS[viewMonth]} {viewYear}</p>
          <button onClick={nextMonth} disabled={isCurrentMonth} aria-label="Next month" className="w-9 h-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center active:bg-white/25 disabled:opacity-30">
            <FaChevronRight className="text-xs" />
          </button>
        </div>
        <div className="relative mt-5 grid grid-cols-3 gap-2 text-center">
          <div><p className="text-[24px] font-extrabold leading-none">{loading ? "–" : total}</p><p className="mt-1 text-[11.5px] text-white/75">Orders</p></div>
          <div className="border-x border-white/20"><p className="text-[24px] font-extrabold leading-none">{loading ? "–" : items}</p><p className="mt-1 text-[11.5px] text-white/75">Items</p></div>
          <div><p className="text-[22px] font-extrabold leading-none">{loading ? "–" : inr(spent)}</p><p className="mt-1 text-[11.5px] text-white/75">Spent</p></div>
        </div>
      </div>

      {/* Donut + legend */}
      <section className="mx-4 mt-4 bg-white rounded-3xl p-5 shadow-sm">
        <p className="text-[15px] font-bold text-[#17181A]">Order breakdown</p>
        <div className="mt-2 flex items-center gap-3">
          <div className="relative w-[150px] h-[150px] shrink-0">
            {loading ? (
              <div className="w-full h-full flex items-center justify-center"><div className="w-9 h-9 rounded-full border-4 border-sky-200 border-t-sky-500 animate-spin" /></div>
            ) : (
              <>
                <PieChart width={150} height={150}>
                  <Pie data={chartData} cx="50%" cy="50%" innerRadius={48} outerRadius={70} dataKey="value" startAngle={90} endAngle={-270}
                    paddingAngle={chartData.length > 1 ? 3 : 0} cornerRadius={6} stroke="none" isAnimationActive>
                    {chartData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                </PieChart>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[26px] font-black text-[#17181A] leading-none">{total}</span>
                  <span className="text-[11px] text-gray-400 mt-0.5">Total</span>
                </div>
              </>
            )}
          </div>
          <div className="flex-1 space-y-2.5">
            {BUCKETS.map((bk) => {
              const v = counts[bk.key];
              const pct = total ? Math.round((v / total) * 100) : 0;
              return (
                <div key={bk.key}>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-2 text-[#3E4152]"><span className="w-2.5 h-2.5 rounded-full" style={{ background: bk.color }} />{bk.label}</span>
                    <span className="font-bold text-[#17181A]">{v}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: bk.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Stat tiles */}
      <section className="mx-4 mt-4 grid grid-cols-2 gap-3">
        {BUCKETS.map((bk) => (
          <Link key={bk.key} to="/my-orders" className="bg-white rounded-2xl p-4 shadow-sm flex items-center gap-3 active:scale-[0.98] transition">
            <span className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ background: `${bk.color}1F`, color: bk.color }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={STAT_ICONS[bk.key]} /></svg>
            </span>
            <div>
              <p className="text-[20px] font-extrabold text-[#17181A] leading-none">{loading ? "–" : counts[bk.key]}</p>
              <p className="mt-1 text-[12px] text-[#7E818C]">{bk.label}</p>
            </div>
          </Link>
        ))}
      </section>

      {/* Spend insight */}
      {!loading && total > 0 && (
        <section className="mx-4 mt-4 bg-white rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-[18px] font-bold shrink-0">₹</span>
          <div className="flex-1">
            <p className="text-[14px] font-semibold text-[#17181A]">Average order value</p>
            <p className="text-[12.5px] text-[#7E818C]">Based on {total - counts.cancelled} non-cancelled order{total - counts.cancelled !== 1 ? "s" : ""}</p>
          </div>
          <p className="text-[17px] font-extrabold text-[#17181A]">{inr(avg)}</p>
        </section>
      )}

      {/* Recent orders this month */}
      <section className="mx-4 mt-4 bg-white rounded-3xl shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <p className="text-[15px] font-bold text-[#17181A]">Orders in {MONTHS[viewMonth]}</p>
          {total > 0 && <Link to="/my-orders" className="text-[13px] font-semibold text-[#0284C7]">See all</Link>}
        </div>
        {loading ? (
          <div className="px-5 pb-5 space-y-3">{[0, 1].map((i) => <div key={i} className="h-14 rounded-xl bg-gray-100 animate-pulse" />)}</div>
        ) : recent.length === 0 ? (
          <div className="px-5 pb-6 pt-2 text-center">
            <p className="text-[34px]" aria-hidden>🛍️</p>
            <p className="mt-1 text-[14px] font-semibold text-[#17181A]">No orders this month</p>
            <Link to="/collections/all" className="mt-3 inline-flex h-10 px-5 items-center rounded-xl text-white text-[13.5px] font-bold bg-linear-to-r from-[#0284C7] to-[#4F46E5]">Start shopping</Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {recent.map((o) => {
              const it = o.orderItems?.[0] || {};
              const bk = bucketOf(o.status);
              const more = (o.orderItems?.length || 1) - 1;
              return (
                <Link key={o._id} to={`/order/${o._id}`} className="flex items-center gap-3 px-5 py-3 active:bg-gray-50">
                  <img src={it.image} alt="" className="w-12 h-14 rounded-lg object-cover object-top bg-gray-100 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#17181A] truncate">{it.name}{more > 0 ? ` +${more} more` : ""}</p>
                    <p className="text-[12px] text-[#7E818C]">{new Date(o.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {inr(o.totalPrice || 0)}</p>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-1 rounded-full shrink-0" style={{ background: `${bk.color}1F`, color: bk.color }}>{o.status}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <div className="mx-4 mt-5">
        <Link to="/my-orders" className="block w-full text-center py-3.5 rounded-2xl bg-linear-to-r from-[#0284C7] to-[#4F46E5] text-white text-[15px] font-bold shadow-md shadow-sky-200">
          View Order History
        </Link>
      </div>
    </div>
  );
};

export default MyActivity;
