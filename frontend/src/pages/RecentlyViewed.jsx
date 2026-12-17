import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FaChevronLeft, FaChevronRight, FaCheck, FaChevronDown } from "react-icons/fa";
import axios from "axios";

/* ─── helpers ─── */
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();

const fmt = (d) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

const fmtChip = (d) => {
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${months[d.getMonth()]}, ${d.getDate()}`;
};

const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay();

const getProductUrl = (item) => {
  const slug = item?.name
    ? item.name.toLowerCase().trim().replace(/\s+/g, "-")
    : String(item?._id || "");
  const sku = item?.skuCode || item?.sku || item?._id;
  return `/product/${slug}/p/${encodeURIComponent(String(sku || ""))}`;
};

/* ─── mini Calendar component ─── */
const Calendar = ({ value, onChange, onClose }) => {
  const today = new Date();
  const [viewYear, setViewYear] = useState(value ? value.getFullYear() : today.getFullYear());
  const [viewMonth, setViewMonth] = useState(value ? value.getMonth() : today.getMonth());

  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const DAYS = ["Su","Mo","Tu","We","Th","Fr","Sa"];

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay = getFirstDayOfMonth(viewYear, viewMonth);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  };

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="bg-white p-2 w-80 max-w-full">
      {/* Month nav */}
      <div className="flex items-center justify-between mb-3">
        <button onClick={prevMonth} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100">
          <FaChevronLeft className="text-xs text-gray-500" />
        </button>
        <p className="text-sm font-bold text-sky-600">{MONTHS[viewMonth]} {viewYear}</p>
        <button onClick={nextMonth} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100">
          <FaChevronRight className="text-xs text-gray-500" />
        </button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 mb-1">
        {DAYS.map((d) => (
          <div key={d} className="text-center text-[10px] font-bold text-gray-400 py-1">{d}</div>
        ))}
      </div>

      {/* Date cells */}
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const cellDate = new Date(viewYear, viewMonth, day);
          const isSelected = value && sameDay(cellDate, value);
          const isToday = sameDay(cellDate, today);
          const isFuture = cellDate > today;
          return (
            <button
              key={day}
              disabled={isFuture}
              onClick={() => { onChange(cellDate); onClose(); }}
              className={`w-10 h-10 mx-auto flex items-center justify-center rounded-full text-[13px] font-semibold transition
                ${isFuture ? "text-gray-200 cursor-not-allowed" : "hover:bg-sky-50"}
                ${isSelected ? "bg-linear-to-br from-[#0284C7] to-[#4F46E5] text-white" : ""}
                ${isToday && !isSelected ? "ring-1 ring-sky-400 text-sky-600" : ""}
                ${!isSelected && !isToday && !isFuture ? "text-gray-700" : ""}
              `}
            >
              {day}
            </button>
          );
        })}
      </div>

      {/* Collapse arrow */}
      <div className="flex justify-center mt-3">
        <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100">
          <FaChevronDown className="text-xs text-gray-400" />
        </button>
      </div>
    </div>
  );
};

/* ─── Main page ─── */
const RecentlyViewed = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all"); // "all" | "today" | "yesterday" | "custom"
  const [customDate, setCustomDate] = useState(null);
  const [showCal, setShowCal] = useState(false);
  const calRef = useRef(null);
  const showBackBar = Boolean(location.state?.from);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem("userToken");
        if (!token) {
          setAllItems([]);
          return;
        }

        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/recommendations/recently-viewed?limit=50`,
          { headers: { Authorization: `Bearer ${token}` } }
        );

        setAllItems(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to load recently viewed:", err);
        setAllItems([]);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  // Close calendar on outside click
  useEffect(() => {
    const handler = (e) => {
      if (calRef.current && !calRef.current.contains(e.target)) setShowCal(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const today = useMemo(() => startOfDay(new Date()), []);
  const yesterday = useMemo(() => { const d = new Date(today); d.setDate(d.getDate() - 1); return d; }, [today]);

  const filteredItems = useMemo(() => {
    const targetDay =
      filter === "today" ? today :
      filter === "yesterday" ? yesterday :
      customDate ? startOfDay(customDate) : null;

    if (filter === "all" || !targetDay) return allItems;
    return allItems.filter((item) => sameDay(new Date(item.viewedAt), targetDay));
  }, [allItems, filter, customDate, today, yesterday]);

  const getImg = (item) =>
    item.colorVariants?.[0]?.images?.[0]?.url || item.images?.[0]?.url || "/placeholder.png";

  const hasDiscount = (item) => item.discountPrice && item.discountPrice < item.price;
  const handleBack = () => {
    if (location.state?.from) {
      navigate(location.state.from);
      return;
    }
    navigate("/profile");
  };
  void showBackBar; void calRef;
  const chip = (on) => `shrink-0 h-9 px-4 rounded-full text-[13.5px] font-semibold transition flex items-center gap-1.5 ${on ? "text-white bg-linear-to-r from-[#0284C7] to-[#4F46E5] shadow-md shadow-sky-200" : "bg-white text-[#3E4152] border border-gray-200"}`;
  const offPct = (item) => item.offerPercentage || Math.round(100 - (item.discountPrice / item.price) * 100);

  return (
    <div className="min-h-screen bg-[#F4F6FA] pb-16" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* Header */}
      <div className="fixed top-0 inset-x-0 z-30 bg-white/95 backdrop-blur shadow-[0_1px_0_#EEE]">
        <div className="h-14 flex items-center gap-2 px-2">
          <button type="button" onClick={handleBack} aria-label="Go back" className="w-10 h-10 rounded-full flex items-center justify-center active:bg-gray-100">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-[17px] font-bold text-[#17181A] leading-tight">Recently Viewed</h1>
            {!loading && <p className="text-[12px] text-[#7E818C] leading-tight">{filteredItems.length} product{filteredItems.length !== 1 ? "s" : ""}</p>}
          </div>
        </div>
        {/* Filter chips */}
        <div className="flex gap-2 px-4 pb-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button onClick={() => setFilter("all")} className={chip(filter === "all")}>All</button>
          <button onClick={() => setFilter("today")} className={chip(filter === "today")}>Today</button>
          <button onClick={() => setFilter("yesterday")} className={chip(filter === "yesterday")}>Yesterday</button>
          <button onClick={() => setShowCal(true)} className={chip(filter === "custom")}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
            {filter === "custom" && customDate ? fmtChip(customDate) : "Pick date"}
          </button>
        </div>
      </div>
      <div className="h-[108px]" aria-hidden />

      {filter !== "all" && (
        <p className="px-4 pt-3 text-[13px] font-medium text-[#7E818C]">
          {filter === "today" && fmt(new Date())}
          {filter === "yesterday" && fmt(new Date(today.getTime() - 86400000))}
          {filter === "custom" && customDate && fmt(customDate)}
        </p>
      )}

      {loading ? (
        <div className="px-3 pt-3 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[4/5.6] rounded-2xl bg-gray-200/70 animate-pulse" />)}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="mx-4 mt-6 bg-white rounded-3xl py-12 px-6 text-center shadow-sm">
          <div className="mx-auto w-20 h-20 rounded-full bg-sky-50 flex items-center justify-center">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#0284C7" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </div>
          <p className="mt-4 text-[16px] font-bold text-[#17181A]">{allItems.length ? "Nothing viewed on this day" : "Nothing viewed yet"}</p>
          <p className="mt-1 text-[13.5px] text-[#7E818C] max-w-xs mx-auto">Products you visit will appear here so you can find them again easily.</p>
          {allItems.length > 0 ? (
            <button onClick={() => setFilter("all")} className="mt-5 h-11 px-6 rounded-xl border border-[#0284C7] text-[#0284C7] text-[14px] font-bold">Show all</button>
          ) : (
            <Link to="/collections/all" className="mt-5 inline-flex h-11 px-6 items-center rounded-xl text-white text-[14px] font-bold bg-linear-to-r from-[#0284C7] to-[#4F46E5] shadow-md shadow-sky-200">Browse products</Link>
          )}
        </div>
      ) : (
        <div className="px-3 pt-3 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 md:gap-4 md:px-6">
          {filteredItems.map((item) => (
            <Link key={`${item._id}_${item.viewedAt}`} to={getProductUrl(item)} className="group bg-white rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.06)] active:scale-[0.98] transition-transform">
              <div className="relative w-full aspect-[4/5] bg-[#F1F2F4] overflow-hidden">
                <img src={getImg(item)} alt={item.name} loading="lazy" className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300" />
                {hasDiscount(item) && (
                  <span className="absolute top-2 left-2 bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">{offPct(item)}% OFF</span>
                )}
                {item.viewedAt && (
                  <span className="absolute bottom-2 left-2 bg-black/55 backdrop-blur text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    {new Date(item.viewedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                  </span>
                )}
              </div>
              <div className="p-2.5">
                <p className="text-[13.5px] font-bold text-[#17181A] truncate">{item.name}</p>
                <p className="text-[12px] text-[#7E818C] truncate">{item.brand || "Raphaaa"}</p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  {hasDiscount(item) ? (
                    <>
                      <span className="text-[14px] font-extrabold text-[#17181A]">₹{item.discountPrice?.toLocaleString("en-IN")}</span>
                      <span className="text-[11px] text-gray-400 line-through">₹{item.price?.toLocaleString("en-IN")}</span>
                      <span className="text-[11px] font-bold text-[#F97316]">{offPct(item)}% off</span>
                    </>
                  ) : (
                    <span className="text-[14px] font-extrabold text-[#17181A]">₹{item.price?.toLocaleString("en-IN")}</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Date picker sheet */}
      {showCal && (
        <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Pick a date">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowCal(false)} />
          <div className="absolute inset-x-0 bottom-0 bg-white rounded-t-3xl pt-5 flex flex-col items-center" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
            <p className="text-[16px] font-bold text-[#17181A] mb-3">Pick a date</p>
            <Calendar value={customDate} onChange={(d) => { setCustomDate(d); setFilter("custom"); }} onClose={() => setShowCal(false)} />
          </div>
        </div>
      )}
    </div>
  );
};

export default RecentlyViewed;
