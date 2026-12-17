import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { fetchUserOrders } from "../redux/slices/orderSlice";
import { displayColorName } from "../utils/colorCatalog";

const API = import.meta.env.VITE_BACKEND_URL;

/* Status groups shown in the Filters sheet */
const STATUS_FILTERS = [
  { key: "all", label: "All Orders", match: () => true },
  { key: "confirmed", label: "Order Confirmed", match: (s) => s === "Processing" },
  { key: "packed", label: "Packed", match: (s) => ["Packed", "Transfer", "Pickup Scheduled"].includes(s) },
  { key: "shipped", label: "Shipped / In Transit", match: (s) => ["Picked Up", "Shipped", "In Transit"].includes(s) },
  { key: "ofd", label: "Out for Delivery", match: (s) => s === "Out For Delivery" },
  { key: "delivered", label: "Delivered", match: (s) => s === "Delivered" },
  { key: "cancelled", label: "Cancelled", match: (s) => s === "Cancelled" },
  { key: "returned", label: "Returned / Refunded", match: (s) => ["RTO Initiated", "RTO Delivered", "Refunded"].includes(s) },
];
const TIME_FILTERS = [
  { key: "any", label: "Anytime", days: 0 },
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "180", label: "Last 6 months", days: 180 },
  { key: "365", label: "Last year", days: 365 },
];

const STATUS_TEXT = {
  Processing: "Order Confirmed",
  Packed: "Packed",
  Transfer: "Packed",
  "Pickup Scheduled": "Ready to Ship",
  "Picked Up": "Shipped",
  Shipped: "Shipped",
  "In Transit": "In Transit",
  "Out For Delivery": "Out for Delivery",
  Delivered: "Delivered",
  Cancelled: "Cancelled",
  "RTO Initiated": "Return Initiated",
  "RTO Delivered": "Returned",
  Refunded: "Refunded",
};
const statusColor = (s) =>
  s === "Delivered" || s === "Processing" ? "text-[#16A34A]"
    : ["Cancelled", "RTO Initiated", "RTO Delivered", "Refunded"].includes(s) ? "text-[#DC2626]"
    : "text-[#17181A]";

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" }) : "");
const QUICK_TAGS = ["Great quality", "Perfect fit", "Value for money", "Looks as shown", "Fast delivery"];

const useLock = (on) => {
  useEffect(() => {
    if (!on) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [on]);
};

const Sheet = ({ open, onClose, title, children, footer }) => {
  useLock(open);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label={title}>
      <style>{"@keyframes moUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[85vh] flex flex-col bg-white rounded-t-3xl" style={{ animation: "moUp .25s ease-out", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
          <p className="text-[17px] font-bold text-[#17181A]">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 text-[26px] leading-none">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="px-5 pt-2">{footer}</div>}
      </div>
    </div>
  );
};

const MobileMyOrders = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { orders = [], loading, error } = useSelector((s) => s.orders);

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [time, setTime] = useState("any");
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState({ status: "all", time: "any" });
  const [reviewed, setReviewed] = useState(() => new Map()); // productId -> rating
  const [fb, setFb] = useState(null); // { item, rating }
  const [fbText, setFbText] = useState("");
  const [fbTags, setFbTags] = useState([]);
  const [fbBusy, setFbBusy] = useState(false);

  useEffect(() => { dispatch(fetchUserOrders()); }, [dispatch]);

  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!token) return;
    axios.get(`${API}/api/reviews/my-reviews`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => {
        const m = new Map();
        (data || []).forEach((r) => { const id = r?.product?._id || r?.product; if (id) m.set(String(id), Number(r.rating) || 0); });
        setReviewed(m);
      })
      .catch(() => {});
  }, []);

  /* one row per order item, newest first */
  const rows = useMemo(() => {
    const sf = STATUS_FILTERS.find((f) => f.key === status) || STATUS_FILTERS[0];
    const tf = TIME_FILTERS.find((f) => f.key === time) || TIME_FILTERS[0];
    const since = tf.days ? Date.now() - tf.days * 864e5 : 0;
    const q = query.trim().toLowerCase();
    return [...orders]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .filter((o) => sf.match(o.status) && (!since || new Date(o.createdAt).getTime() >= since))
      .flatMap((o) => (o.orderItems || []).map((it, i) => ({ order: o, item: it, key: `${o._id}-${i}` })))
      .filter(({ order, item }) => !q
        || String(item.name || "").toLowerCase().includes(q)
        || String(order.orderId || order._id).toLowerCase().includes(q));
  }, [orders, status, time, query]);

  const activeCount = (status !== "all" ? 1 : 0) + (time !== "any" ? 1 : 0);
  const pid = (it) => String(it?.productId?._id || it?.productId || "");

  const openFeedback = (item, rating = 0) => {
    setFb({ item, rating });
    setFbText("");
    setFbTags([]);
  };

  const submitFeedback = async () => {
    if (!fb?.rating) { toast.error("Please select a star rating"); return; }
    const comment = [fbText.trim(), fbTags.join(", ")].filter(Boolean).join(" — ");
    if (!comment) { toast.error("Tell us a little about the product"); return; }
    const fd = new FormData();
    fd.append("rating", fb.rating);
    fd.append("comment", comment);
    setFbBusy(true);
    try {
      await axios.post(`${API}/api/reviews/${pid(fb.item)}`, fd, {
        headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}`, "Content-Type": "multipart/form-data" },
      });
      setReviewed((m) => new Map(m).set(pid(fb.item), fb.rating));
      toast.success("Thanks for your feedback!");
      setFb(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not submit feedback");
    } finally {
      setFbBusy(false);
    }
  };

  const dateLine = (o) => {
    if (o.status === "Delivered") return fmt(o.deliveredAt || o.updatedAt);
    if (o.status === "Cancelled") return fmt(o.cancellation?.cancelledAt || o.updatedAt);
    return `Ordered on ${fmt(o.createdAt)}`;
  };

  return (
    <div className="min-h-screen bg-[#F1F2F4]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* Header */}
      <div className="fixed top-0 inset-x-0 z-30 bg-white">
        <div className="flex items-center gap-2 h-14 px-2 border-b border-gray-200">
          <button type="button" onClick={() => navigate("/profile")} aria-label="Go back" className="w-10 h-10 flex items-center justify-center rounded-full active:bg-gray-100">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          </button>
          <h1 className="text-[16px] font-bold tracking-wide text-[#17181A]">MY ORDERS</h1>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100">
          <label className="flex-1 flex items-center gap-2.5 h-11 px-3.5 rounded-xl border border-gray-300 focus-within:border-sky-500">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7E818C" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search orders" className="flex-1 min-w-0 bg-transparent text-[15px] outline-none placeholder:text-[#94969F]" />
          </label>
          <button type="button" onClick={() => { setDraft({ status, time }); setFilterOpen(true); }} className="relative flex items-center gap-1.5 text-[16px] font-semibold text-[#0284C7]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            Filters
            {activeCount > 0 && <span className="absolute -top-1.5 -right-2.5 w-4.5 h-4.5 rounded-full bg-[#0284C7] text-white text-[10px] font-bold flex items-center justify-center">{activeCount}</span>}
          </button>
        </div>
      </div>
      <div className="h-[125px]" aria-hidden />

      {loading && !orders.length ? (
        <div className="flex items-center justify-center py-20 gap-3 text-gray-400">
          <span className="w-5 h-5 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Loading your orders…</span>
        </div>
      ) : error ? (
        <p className="text-sm text-red-500 py-10 text-center">Error: {error}</p>
      ) : rows.length === 0 ? (
        <div className="bg-white py-16 px-6 text-center">
          <p className="text-[16px] font-semibold text-[#17181A]">{orders.length ? "No orders match your filters" : "No orders yet"}</p>
          <p className="mt-1 text-[13.5px] text-[#7E818C]">{orders.length ? "Try changing the search or filters." : "Start shopping to see your orders here."}</p>
          {orders.length ? (
            <button type="button" onClick={() => { setStatus("all"); setTime("any"); setQuery(""); }} className="mt-5 h-11 px-6 rounded-xl border border-[#0284C7] text-[#0284C7] font-semibold">Clear filters</button>
          ) : (
            <Link to="/collections/all" className="mt-5 inline-flex h-11 px-6 items-center rounded-xl text-white font-semibold bg-linear-to-r from-[#0284C7] to-[#4F46E5]">Shop now</Link>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 pb-6">
          {rows.map(({ order, item, key }) => {
            const rated = reviewed.get(pid(item));
            const meta = [
              item.color && `Color: ${displayColorName("", item.color)}`,
              item.size && `Size: ${item.size}`,
              `Qty: ${item.quantity || 1}`,
            ].filter(Boolean);
            return (
              <article key={key} className="bg-white">
                <button type="button" onClick={() => navigate(`/order/${order._id}`)} className="w-full flex gap-4 px-4 pt-4 pb-4 text-left">
                  <img src={item.image} alt={item.name} className="w-[88px] h-[88px] rounded-lg object-cover object-top border border-gray-200 bg-[#F1F2F4] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className={`text-[16px] font-semibold ${statusColor(order.status)}`}>{STATUS_TEXT[order.status] || order.status}</p>
                    <p className="mt-0.5 text-[14px] text-[#5E605F]">{dateLine(order)}</p>
                    <p className="mt-1.5 text-[13.5px] text-[#17181A] truncate">{item.name}</p>
                    <p className="mt-1 text-[13px] text-[#5E605F] flex flex-wrap items-center gap-x-2">
                      {meta.map((m, i) => (
                        <span key={i} className="inline-flex items-center gap-2">{i > 0 && <span className="w-1 h-1 rounded-full bg-gray-300" />}{m}</span>
                      ))}
                    </p>
                  </div>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#3E4152" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-1"><path d="M9 6l6 6-6 6" /></svg>
                </button>
                {order.status === "Delivered" && pid(item) && (
                  <div className="mx-4 border-t border-gray-200 py-3.5">
                    {rated ? (
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] text-[#5E605F]">Your rating</span>
                        <span className="flex">{[1, 2, 3, 4, 5].map((n) => (
                          <svg key={n} width="16" height="16" viewBox="0 0 24 24" fill={n <= rated ? "#F59E0B" : "none"} stroke={n <= rated ? "#F59E0B" : "#D1D5DB"} strokeWidth="1.6"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>
                        ))}</span>
                      </div>
                    ) : (
                      <button type="button" onClick={() => openFeedback(item)} className="text-[15px] font-bold tracking-wide text-[#0284C7]">ADD FEEDBACK</button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Filters sheet */}
      <Sheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter Orders"
        footer={
          <div className="flex gap-3">
            <button type="button" onClick={() => setDraft({ status: "all", time: "any" })} className="flex-1 h-12 rounded-xl border border-gray-300 font-bold text-[#17181A]">Clear All</button>
            <button type="button" onClick={() => { setStatus(draft.status); setTime(draft.time); setFilterOpen(false); }} className="flex-1 h-12 rounded-xl text-white font-bold bg-linear-to-r from-[#0284C7] to-[#4F46E5]">Apply</button>
          </div>
        }
      >
        <p className="text-[13px] font-bold tracking-wide text-[#535766] mb-2">STATUS</p>
        <div className="space-y-1 mb-5">
          {STATUS_FILTERS.map((f) => {
            const on = draft.status === f.key;
            const count = f.key === "all" ? orders.length : orders.filter((o) => f.match(o.status)).length;
            return (
              <button key={f.key} type="button" onClick={() => setDraft((d) => ({ ...d, status: f.key }))} className="w-full flex items-center gap-3 py-2.5 text-left">
                <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${on ? "border-[#0284C7]" : "border-gray-400"}`}>
                  {on && <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />}
                </span>
                <span className={`flex-1 text-[15px] ${on ? "font-semibold text-[#17181A]" : "text-[#3E4152]"}`}>{f.label}</span>
                <span className="text-[13px] text-[#94969F]">{count}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[13px] font-bold tracking-wide text-[#535766] mb-2">TIME</p>
        <div className="flex flex-wrap gap-2">
          {TIME_FILTERS.map((f) => {
            const on = draft.time === f.key;
            return (
              <button key={f.key} type="button" onClick={() => setDraft((d) => ({ ...d, time: f.key }))}
                className={`h-9 px-4 rounded-full border text-[14px] ${on ? "border-[#0284C7] bg-sky-50 text-[#0284C7] font-semibold" : "border-gray-300 text-[#3E4152]"}`}>
                {f.label}
              </button>
            );
          })}
        </div>
      </Sheet>

      {/* Feedback sheet */}
      <Sheet
        open={!!fb}
        onClose={() => !fbBusy && setFb(null)}
        title="Rate this product"
        footer={
          <button type="button" onClick={submitFeedback} disabled={fbBusy} className="w-full h-12 rounded-xl text-white font-bold bg-linear-to-r from-[#0284C7] to-[#4F46E5] disabled:opacity-60">
            {fbBusy ? "Submitting…" : "Submit Feedback"}
          </button>
        }
      >
        {fb && (
          <>
            <div className="flex items-center gap-3">
              <img src={fb.item.image} alt="" className="w-14 h-16 rounded-lg object-cover object-top" />
              <p className="text-[14.5px] font-semibold text-[#17181A] line-clamp-2">{fb.item.name}</p>
            </div>
            <div className="mt-5 flex justify-center gap-3">
              {[1, 2, 3, 4, 5].map((n) => {
                const on = n <= fb.rating;
                return (
                  <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setFb((f) => ({ ...f, rating: n }))} className="transition-transform active:scale-90">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill={on ? "#F59E0B" : "none"} stroke={on ? "#F59E0B" : "#9CA3AF"} strokeWidth="1.5" strokeLinejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[14px] font-semibold text-[#5E605F] h-5">
              {["", "Very bad", "Bad", "Okay", "Good", "Loved it!"][fb.rating]}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {QUICK_TAGS.map((t) => {
                const on = fbTags.includes(t);
                return (
                  <button key={t} type="button" onClick={() => setFbTags((a) => (on ? a.filter((x) => x !== t) : [...a, t]))}
                    className={`h-8 px-3 rounded-full border text-[13px] ${on ? "border-[#0284C7] bg-sky-50 text-[#0284C7] font-semibold" : "border-gray-300 text-[#3E4152]"}`}>
                    {t}
                  </button>
                );
              })}
            </div>
            <textarea
              value={fbText}
              onChange={(e) => setFbText(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Write about the product (optional if you picked a tag)"
              className="mt-4 w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-[14px] outline-none focus:border-sky-500 resize-none"
            />
          </>
        )}
      </Sheet>
    </div>
  );
};

export default MobileMyOrders;
