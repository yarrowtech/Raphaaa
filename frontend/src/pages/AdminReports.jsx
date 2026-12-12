import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  HiOutlineArrowDownTray,
  HiOutlineArrowPath,
  HiOutlineMagnifyingGlass,
  HiArrowTrendingUp,
  HiArrowTrendingDown,
  HiXMark,
} from "react-icons/hi2";

// ─────────────────────────────────────────────────────────────────────────────
// Store Analytics — full-site report: traffic, funnel, products, customer
// journeys and abandoned carts. Data: /api/admin/reports/*
// ─────────────────────────────────────────────────────────────────────────────

const API = `${import.meta.env.VITE_BACKEND_URL}/api/admin/reports`;
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } });

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const num = (n) => Number(n || 0).toLocaleString("en-IN");
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }) : "—";
const fmtDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";
const dur = (h) => {
  if (h == null) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 48) return `${h.toFixed(1)}h`;
  return `${(h / 24).toFixed(1)}d`;
};
const ago = (d) => (d ? dur((Date.now() - new Date(d)) / 36e5) + " ago" : "—");
const iso = (d) => d.toISOString().slice(0, 10);
const productUrl = (p) =>
  `/product/${String(p?.name || "item").toLowerCase().replace(/\s+/g, "-")}/p/${p?._id || p?.productId}`;

const downloadCSV = (filename, rows, columns) => {
  const esc = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [columns.map((c) => esc(c.label)).join(","), ...rows.map((r) => columns.map((c) => esc(c.get(r))).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
};

const PRESETS = [
  { label: "Today", days: 1 },
  { label: "7D", days: 7 },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
  { label: "1Y", days: 365 },
];

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "funnel", label: "Funnel & Traffic" },
  { key: "products", label: "Products" },
  { key: "customers", label: "Customer Journeys" },
  { key: "abandoned", label: "Abandoned Carts" },
];

// ── Small UI pieces ──────────────────────────────────────────────────────────
const Card = ({ title, right, children, className = "" }) => (
  <div className={`bg-white border border-gray-100 rounded-xl shadow-sm ${className}`}>
    {(title || right) && (
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
        <h3 className="text-xs font-semibold text-gray-800">{title}</h3>
        {right}
      </div>
    )}
    <div className="px-4 pb-4">{children}</div>
  </div>
);

const Delta = ({ cur, prev, invert }) => {
  if (!prev) return null;
  const change = ((cur - prev) / prev) * 100;
  if (!isFinite(change) || Math.abs(change) < 0.05) return <span className="text-[10px] text-gray-400">0%</span>;
  const good = invert ? change < 0 : change > 0;
  const Icon = change > 0 ? HiArrowTrendingUp : HiArrowTrendingDown;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-semibold ${good ? "text-emerald-600" : "text-red-500"}`}>
      <Icon /> {Math.abs(change).toFixed(1)}%
    </span>
  );
};

const Kpi = ({ label, value, sub, cur, prev, invert }) => (
  <div className="bg-white border border-gray-100 rounded-xl p-3 shadow-sm">
    <p className="text-[10px] font-medium text-gray-500 uppercase tracking-wide">{label}</p>
    <div className="flex items-baseline gap-2 mt-0.5">
      <p className="text-lg font-bold tracking-tight text-gray-900 tabular-nums">{value}</p>
      {cur != null && <Delta cur={cur} prev={prev} invert={invert} />}
    </div>
    {sub && <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>}
  </div>
);

const Thumb = ({ src, alt, size = "w-9 h-9" }) =>
  src ? (
    <img src={src} alt={alt || ""} className={`${size} rounded-md object-cover bg-gray-100 shrink-0`} />
  ) : (
    <div className={`${size} rounded-md bg-gray-100 shrink-0`} />
  );

const Avatar = ({ u }) =>
  u?.photo ? (
    <img src={u.photo} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
  ) : (
    <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-[11px] font-semibold shrink-0">
      {(u?.name || "?").charAt(0).toUpperCase()}
    </div>
  );

const ExportBtn = ({ onClick }) => (
  <button
    onClick={onClick}
    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 border border-gray-200 rounded-lg px-2.5 py-1.5 hover:bg-gray-50"
  >
    <HiOutlineArrowDownTray /> CSV
  </button>
);

const SearchBox = ({ value, onChange, placeholder }) => (
  <div className="relative">
    <HiOutlineMagnifyingGlass className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded-lg w-56 focus:outline-none focus:ring-2 focus:ring-blue-300"
    />
  </div>
);

const STAGE_STYLES = {
  "Repeat buyer": "bg-emerald-100 text-emerald-800",
  Purchased: "bg-emerald-50 text-emerald-700",
  "Dropped at checkout": "bg-red-50 text-red-700",
  "Checkout, not paid": "bg-red-50 text-red-700",
  "Dropped at cart": "bg-amber-50 text-amber-700",
  "In cart, no checkout": "bg-amber-50 text-amber-700",
  "Wishlisted only": "bg-pink-50 text-pink-700",
  Wishlisted: "bg-pink-50 text-pink-700",
  "Browsed only": "bg-blue-50 text-blue-700",
  "Viewed only": "bg-blue-50 text-blue-700",
  "Signed up only": "bg-gray-100 text-gray-600",
};
const Stage = ({ s }) => (
  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${STAGE_STYLES[s] || "bg-gray-100 text-gray-600"}`}>{s}</span>
);

// Sortable table header
const useSort = (initial) => {
  const [sort, setSort] = useState(initial);
  const th = (key, label, align = "right") => (
    <th
      onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }))}
      className={`py-2 px-3 font-semibold cursor-pointer select-none whitespace-nowrap hover:text-gray-800 text-${align}`}
    >
      {label} {sort.key === key ? (sort.dir === "desc" ? "↓" : "↑") : ""}
    </th>
  );
  const apply = (rows) =>
    [...rows].sort((a, b) => {
      const val = (x) => {
        if (x == null || x === "") return null;
        if (typeof x === "number") return x;
        if (/^\d{4}-\d{2}-\d{2}T/.test(x)) return new Date(x).getTime();
        return String(x).toLowerCase();
      };
      const av = val(a[sort.key]), bv = val(b[sort.key]);
      if (av == null && bv == null) return 0;
      if (av == null) return 1; // empties always last
      if (bv == null) return -1;
      const r = typeof av === "string" ? av.localeCompare(bv) : av - bv;
      return sort.dir === "desc" ? -r : r;
    });
  return { th, apply };
};

const Pager = ({ page, setPage, total, per }) => {
  const pages = Math.max(1, Math.ceil(total / per));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between mt-3 text-[11px] text-gray-500">
      <span>
        {(page - 1) * per + 1}–{Math.min(page * per, total)} of {num(total)}
      </span>
      <div className="flex gap-1">
        <button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-2 py-1 border rounded disabled:opacity-40">‹</button>
        <span className="px-2 py-1">{page} / {pages}</span>
        <button disabled={page === pages} onClick={() => setPage(page + 1)} className="px-2 py-1 border rounded disabled:opacity-40">›</button>
      </div>
    </div>
  );
};

const Drawer = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
    <div className="w-full max-w-xl h-full bg-white shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
        <div className="min-w-0">{title}</div>
        <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500">
          <HiXMark className="text-lg" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-5 text-xs">{children}</div>
    </div>
  </div>
);

const Empty = ({ text = "No data for this period." }) => <p className="text-xs text-gray-400 py-8 text-center">{text}</p>;

const chartTooltip = {
  contentStyle: { fontSize: 11, borderRadius: 8, border: "1px solid #e5e7eb", padding: "6px 10px" },
  labelStyle: { fontWeight: 600, marginBottom: 2 },
};

// ── Overview tab ─────────────────────────────────────────────────────────────
const SERIES = [
  { key: "revenue", label: "Revenue", color: "#2563eb", fmt: inr },
  { key: "orders", label: "Orders", color: "#059669", fmt: num },
  { key: "visitors", label: "Visitors", color: "#7c3aed", fmt: num },
  { key: "productViews", label: "Product views", color: "#db2777", fmt: num },
  { key: "addToCart", label: "Add to cart", color: "#d97706", fmt: num },
  { key: "signups", label: "Sign-ups", color: "#0891b2", fmt: num },
];

const Overview = ({ data }) => {
  const [metric, setMetric] = useState("revenue");
  const k = data.kpis;
  const p = data.previous;
  const m = SERIES.find((s) => s.key === metric);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <Kpi label="Revenue" value={inr(k.revenue)} cur={k.revenue} prev={p.revenue} sub={`${num(k.units)} units sold`} />
        <Kpi label="Orders" value={num(k.orders)} cur={k.orders} prev={p.orders} sub={`${num(k.cancelled)} cancelled/returned`} />
        <Kpi label="Avg Order Value" value={inr(k.aov)} cur={k.aov} prev={p.aov} />
        <Kpi label="Conversion Rate" value={`${k.conversionRate}%`} sub="buyers ÷ visitors" />
        <Kpi label="Visitors" value={num(k.visitors)} cur={k.visitors} prev={p.visitors} sub={`${num(k.newVisitors)} new · ${num(k.sessions)} sessions`} />
        <Kpi label="New Sign-ups" value={num(k.signups)} cur={k.signups} prev={p.signups} sub={`${num(k.logins)} logins`} />
        <Kpi label="Page Views" value={num(k.pageviews)} cur={k.pageviews} prev={p.pageviews} sub={k.sessions ? `${(k.pageviews / k.sessions).toFixed(1)} per session` : ""} />
        <Kpi label="Product Views" value={num(k.productViews)} cur={k.productViews} prev={p.productViews} />
        <Kpi label="Add to Cart" value={num(k.addToCart)} sub={`${num(k.removeFromCart)} removed`} />
        <Kpi label="Wishlist Adds" value={num(k.wishlistAdds)} sub={`${num(k.wishlistRemoves)} removed`} />
        <Kpi label="Checkouts Started" value={num(k.checkouts)} sub={`${num(k.checkoutsPaid)} paid online`} />
        <Kpi label="Checkout Abandon" value={`${k.cartAbandonRate}%`} sub="started, not paid" />
      </div>

      <Card
        title="Trend"
        right={
          <div className="flex flex-wrap gap-1">
            {SERIES.map((s) => (
              <button
                key={s.key}
                onClick={() => setMetric(s.key)}
                className={`text-[11px] px-2 py-1 rounded-md font-medium transition ${
                  metric === s.key ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-gray-100"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        }
      >
        <div className="h-64">
          <ResponsiveContainer>
            <AreaChart data={data.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={m.color} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={m.color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#9ca3af" }} tickFormatter={(d) => d.slice(5)} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis tick={{ fontSize: 10, fill: "#9ca3af" }} axisLine={false} tickLine={false} width={48} tickFormatter={(v) => (metric === "revenue" ? `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}` : v)} />
              <Tooltip {...chartTooltip} formatter={(v) => [m.fmt(v), m.label]} />
              <Area type="monotone" dataKey={metric} stroke={m.color} strokeWidth={2} fill="url(#trendFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Sales by category">
          {data.categories.length ? (
            <BarList rows={data.categories} label={(r) => r.category} value={(r) => r.revenue} fmt={inr} sub={(r) => `${num(r.units)} units`} />
          ) : <Empty />}
        </Card>
        <Card title="Payment methods">
          {data.payments.length ? (
            <BarList rows={data.payments} label={(r) => r.method} value={(r) => r.revenue} fmt={inr} sub={(r) => `${num(r.orders)} orders`} />
          ) : <Empty />}
        </Card>
        <Card title="Devices">
          {data.devices.length ? (
            <BarList rows={data.devices} label={(r) => r.device} value={(r) => r.visitors} fmt={num} sub={() => "visitors"} />
          ) : <Empty />}
        </Card>
      </div>
    </div>
  );
};

const BarList = ({ rows, label, value, fmt, sub }) => {
  const max = Math.max(1, ...rows.map(value));
  return (
    <div className="space-y-2.5">
      {rows.map((r, i) => (
        <div key={i}>
          <div className="flex justify-between text-[11px] mb-1">
            <span className="text-gray-700 font-medium capitalize truncate">{label(r)}</span>
            <span className="text-gray-900 font-semibold tabular-nums">
              {fmt(value(r))} {sub && <span className="text-gray-400 font-normal">· {sub(r)}</span>}
            </span>
          </div>
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 rounded-full" style={{ width: `${(value(r) / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
};

// ── Funnel & traffic tab ─────────────────────────────────────────────────────
const Funnel = ({ data }) => {
  const steps = data.funnel;
  const top = Math.max(1, steps[0]?.count || 0);
  return (
    <div className="space-y-4">
      <Card title="Shopping funnel · unique shoppers">
        <div className="space-y-2 mt-1">
          {steps.map((s, i) => {
            const prev = i ? steps[i - 1].count : null;
            const drop = prev ? prev - s.count : 0;
            return (
              <div key={s.key} className="grid grid-cols-[150px_1fr_150px] items-center gap-3">
                <span className="text-[11px] font-medium text-gray-700">{s.label}</span>
                <div className="h-7 bg-gray-50 rounded-md overflow-hidden">
                  <div
                    className="h-full rounded-md bg-linear-to-r from-blue-600 to-indigo-500 flex items-center px-2 text-[11px] font-semibold text-white"
                    style={{ width: `${Math.max(2, (s.count / top) * 100)}%` }}
                  >
                    {num(s.count)}
                  </div>
                </div>
                <span className="text-[11px] text-gray-500">
                  {i === 0 ? "100%" : `${pct(s.count, top)} of visitors`}
                  {i > 0 && prev > 0 && (
                    <span className="block text-red-500">−{num(drop)} dropped ({pct(drop, prev)})</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <p className="text-[10px] text-gray-400 mt-3">
          Visitors and product views are counted per browser; cart, checkout and purchase per shopper. Cart and wishlist events are recorded from the date this report was installed.
        </p>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Traffic sources" right={<ExportBtn onClick={() => downloadCSV("traffic-sources.csv", data.sources, [{ label: "Source", get: (r) => r.source }, { label: "Visitors", get: (r) => r.visitors }])} />}>
          {data.sources.length ? <BarList rows={data.sources} label={(r) => r.source} value={(r) => r.visitors} fmt={num} /> : <Empty />}
        </Card>
        <Card title="Daily visitors vs orders">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={data.series} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#9ca3af" }} tickFormatter={(d) => d.slice(5)} axisLine={false} tickLine={false} minTickGap={20} />
                <YAxis tick={{ fontSize: 10, fill: "#9ca3af" }} axisLine={false} tickLine={false} width={32} />
                <Tooltip {...chartTooltip} />
                <Bar dataKey="visitors" name="Visitors" fill="#c7d2fe" radius={[3, 3, 0, 0]} />
                <Bar dataKey="orders" name="Orders" fill="#2563eb" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Top pages" right={<ExportBtn onClick={() => downloadCSV("top-pages.csv", data.pages, [{ label: "Path", get: (r) => r.path }, { label: "Views", get: (r) => r.views }, { label: "Visitors", get: (r) => r.visitors }])} />}>
        {data.pages.length ? (
          <table className="w-full text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-gray-500">
              <tr><th className="text-left py-2">Page</th><th className="text-right py-2">Views</th><th className="text-right py-2">Visitors</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {data.pages.map((p) => (
                <tr key={p.path}>
                  <td className="py-1.5 font-mono text-[11px] text-gray-700 truncate max-w-md">{p.path}</td>
                  <td className="py-1.5 text-right tabular-nums">{num(p.views)}</td>
                  <td className="py-1.5 text-right tabular-nums">{num(p.visitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty />}
      </Card>
    </div>
  );
};

// ── Products tab ─────────────────────────────────────────────────────────────
const PRODUCT_VIEWS = [
  { key: "all", label: "All", test: () => true },
  { key: "best", label: "Best sellers", test: (r) => r.unitsSold > 0 },
  { key: "lookers", label: "Viewed, not carted", test: (r) => r.views >= 5 && r.addToCart === 0 },
  { key: "carted", label: "Carted, not bought", test: (r) => r.addToCart > 0 && r.unitsSold === 0 },
  { key: "incart", label: "Sitting in carts", test: (r) => r.inCarts > 0 },
  { key: "wish", label: "Wishlisted", test: (r) => r.inWishlists > 0 },
  { key: "stock", label: "Demand, low stock", test: (r) => (r.views > 0 || r.inCarts > 0) && r.stock != null && r.stock <= 5 },
];

const PRODUCT_CSV = [
  { label: "Product", get: (r) => r.name },
  { label: "SKU", get: (r) => r.sku },
  { label: "Category", get: (r) => r.category },
  { label: "Price", get: (r) => r.price },
  { label: "Stock", get: (r) => r.stock },
  { label: "Views", get: (r) => r.views },
  { label: "Unique viewers", get: (r) => r.viewers },
  { label: "Wishlist adds", get: (r) => r.wishlistAdds },
  { label: "Image views", get: (r) => r.imageViews },
  { label: "Different images viewed", get: (r) => r.imagesViewed },
  { label: "Add to cart", get: (r) => r.addToCart },
  { label: "Removed from cart", get: (r) => r.removeFromCart },
  { label: "Checkouts", get: (r) => r.checkouts },
  { label: "Units sold", get: (r) => r.unitsSold },
  { label: "Revenue", get: (r) => r.revenue },
  { label: "View to cart %", get: (r) => pct(r.addToCart, r.viewers) },
  { label: "Cart to buy %", get: (r) => pct(r.orders, r.addToCart) },
  { label: "In carts now", get: (r) => r.inCarts },
  { label: "In wishlists now", get: (r) => r.inWishlists },
];

const Products = ({ rows, onOpen }) => {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [view, setView] = useState("all");
  const [page, setPage] = useState(1);
  const { th, apply } = useSort({ key: "views", dir: "desc" });
  const per = 25;

  const cats = useMemo(() => [...new Set(rows.map((r) => r.category).filter(Boolean))].sort(), [rows]);
  const test = PRODUCT_VIEWS.find((v) => v.key === view).test;
  const filtered = apply(
    rows.filter(
      (r) =>
        test(r) &&
        (!cat || r.category === cat) &&
        (!q || `${r.name} ${r.sku}`.toLowerCase().includes(q.toLowerCase()))
    )
  );
  useEffect(() => setPage(1), [q, cat, view]);

  const totals = rows.reduce(
    (a, r) => ({ views: a.views + r.views, cart: a.cart + r.addToCart, sold: a.sold + r.unitsSold, rev: a.rev + r.revenue, wish: a.wish + r.wishlistAdds }),
    { views: 0, cart: 0, sold: 0, rev: 0, wish: 0 }
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label="Products with activity" value={num(rows.length)} />
        <Kpi label="Product views" value={num(totals.views)} />
        <Kpi label="Wishlist adds" value={num(totals.wish)} />
        <Kpi label="Add to cart" value={num(totals.cart)} sub={`${pct(totals.cart, totals.views)} of views`} />
        <Kpi label="Units sold" value={num(totals.sold)} sub={inr(totals.rev)} />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 pt-3.5 pb-3">
          <div className="flex flex-wrap gap-1">
            {PRODUCT_VIEWS.map((v) => (
              <button
                key={v.key}
                onClick={() => setView(v.key)}
                className={`text-[11px] px-2.5 py-1 rounded-full border font-medium ${
                  view === v.key ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {v.label} <span className="opacity-60">{rows.filter(v.test).length}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5">
              <option value="">All categories</option>
              {cats.map((c) => <option key={c}>{c}</option>)}
            </select>
            <SearchBox value={q} onChange={setQ} placeholder="Search product or SKU" />
            <ExportBtn onClick={() => downloadCSV("product-report.csv", filtered, PRODUCT_CSV)} />
          </div>
        </div>

        <div className="overflow-x-auto border border-gray-100 rounded-lg">
          <table className="min-w-full text-xs">
            <thead className="bg-gray-50 text-[10px] uppercase tracking-wider text-gray-500">
              <tr>
                {th("name", "Product", "left")}
                {th("views", "Views")}
                {th("viewers", "Viewers")}
                {th("imageViews", "Image views")}
                {th("wishlistAdds", "Wishlist")}
                {th("addToCart", "Add to cart")}
                {th("checkouts", "Checkout")}
                {th("unitsSold", "Sold")}
                {th("revenue", "Revenue")}
                <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">View→Cart</th>
                <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Cart→Buy</th>
                {th("inCarts", "In carts")}
                {th("inWishlists", "In wishlists")}
                {th("stock", "Stock")}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.slice((page - 1) * per, page * per).map((r) => (
                <tr key={r._id} onClick={() => onOpen(r)} className="hover:bg-blue-50/40 cursor-pointer">
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-2.5 min-w-56">
                      <Thumb src={r.image} alt={r.name} />
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 truncate max-w-56">{r.name}</p>
                        <p className="text-[10px] text-gray-400">{[r.category, inr(r.price)].filter(Boolean).join(" · ")}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(r.views)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(r.viewers)}</td>
                  <td className="py-2 px-3 text-right tabular-nums" title={`${r.imagesViewed} different images`}>{num(r.imageViews)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(r.wishlistAdds)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(r.addToCart)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(r.checkouts)}</td>
                  <td className="py-2 px-3 text-right tabular-nums font-semibold">{num(r.unitsSold)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{inr(r.revenue)}</td>
                  <td className="py-2 px-3 text-right tabular-nums text-gray-500">{pct(r.addToCart, r.viewers)}</td>
                  <td className="py-2 px-3 text-right tabular-nums text-gray-500">{pct(r.orders, r.addToCart)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(r.inCarts)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(r.inWishlists)}</td>
                  <td className={`py-2 px-3 text-right tabular-nums ${r.stock != null && r.stock <= 5 ? "text-red-600 font-semibold" : ""}`}>
                    {r.stock ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <Empty text="No products match." />}
        </div>
        <Pager page={page} setPage={setPage} total={filtered.length} per={per} />
      </Card>
    </div>
  );
};

const ProductDrawer = ({ row, query, onClose, onOpenUser }) => {
  const [data, setData] = useState(null);
  useEffect(() => {
    axios.get(`${API}/products/${row._id}?${query}`, auth()).then(({ data }) => setData(data)).catch(() => setData({ users: [] }));
  }, [row._id, query]);

  const steps = [
    ["Views", row.views], ["Unique viewers", row.viewers], ["Wishlisted", row.wishlistAdds], ["Added to cart", row.addToCart],
    ["Checkouts", row.checkouts], ["Units sold", row.unitsSold], ["Revenue", inr(row.revenue)], ["In carts now", row.inCarts],
  ];

  return (
    <Drawer
      onClose={onClose}
      title={
        <div className="flex items-center gap-3">
          <Thumb src={row.image} size="w-10 h-10" />
          <div className="min-w-0">
            <a href={productUrl(row)} target="_blank" rel="noreferrer" className="text-sm font-semibold text-gray-900 hover:underline truncate block">{row.name}</a>
            <p className="text-[11px] text-gray-400">{[row.category, inr(row.price), `Stock ${row.stock ?? "—"}`].join(" · ")}</p>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-4 gap-2 mb-5">
        {steps.map(([l, v]) => (
          <div key={l} className="bg-gray-50 rounded-lg p-2">
            <p className="text-sm font-bold text-gray-900 tabular-nums">{typeof v === "number" ? num(v) : v}</p>
            <p className="text-[10px] text-gray-500">{l}</p>
          </div>
        ))}
      </div>
      {data?.visits && (
        <div className="mb-5">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">Who visited this page</p>
          <div className="grid grid-cols-4 gap-2">
            {[
              ["Page views", data.visits.views],
              ["Unique visitors", data.visits.visitors],
              ["Signed-in", data.visits.signedIn],
              ["Guests", data.visits.guests],
            ].map(([l, v]) => (
              <div key={l} className="border border-gray-100 rounded-lg p-2">
                <p className="text-sm font-bold text-gray-900 tabular-nums">{num(v)}</p>
                <p className="text-[10px] text-gray-500">{l}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {data?.images && (
        <div className="mb-5">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-2">
            Images viewed · front, back &amp; more
          </p>
          {data.images.length === 0 ? (
            <Empty text="No gallery views recorded yet for this period." />
          ) : (
            <div className="space-y-2">
              {data.images.map((im) => {
                const max = Math.max(1, ...data.images.map((x) => x.views));
                return (
                  <div key={`${im.label}-${im.index}`} className="flex items-center gap-2.5">
                    <Thumb src={im.image} size="w-9 h-11" />
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="font-medium text-gray-800 truncate">
                          {im.name || `Image ${im.index + 1}`}
                          {im.colour && <span className="text-gray-400 font-normal"> · {im.colour}</span>}
                        </span>
                        <span className="tabular-nums text-gray-900 font-semibold shrink-0">
                          {num(im.views)} <span className="text-gray-400 font-normal">· {num(im.viewers)} people</span>
                        </span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full" style={{ width: `${(im.views / max) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
              <p className="text-[10px] text-gray-400 pt-1">
                Counted once per image per visit, when the shopper opens it in the gallery or zooms in.
              </p>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest">Signed-in shoppers ({data?.users?.length ?? "…"})</p>
        {data?.users?.length > 0 && (
          <ExportBtn onClick={() => downloadCSV(`${row.name}-shoppers.csv`, data.users, [
            { label: "Name", get: (r) => r.name }, { label: "Email", get: (r) => r.email }, { label: "Mobile", get: (r) => r.mobile },
            { label: "Views", get: (r) => r.views }, { label: "First visit", get: (r) => fmtDateTime(r.firstVisit) },
            { label: "Images viewed", get: (r) => (r.imagesSeen || []).join("; ") }, { label: "Wishlist", get: (r) => r.wishlist }, { label: "Add to cart", get: (r) => r.addToCart },
            { label: "Checkouts", get: (r) => r.checkouts }, { label: "Bought", get: (r) => r.bought }, { label: "Stage", get: (r) => r.stage },
            { label: "Last activity", get: (r) => fmtDateTime(r.lastActivity) },
          ])} />
        )}
      </div>
      {!data ? (
        <p className="text-gray-400">Loading…</p>
      ) : data.users.length === 0 ? (
        <Empty text="No signed-in shopper interacted with this product in this period." />
      ) : (
        <div className="divide-y divide-gray-50 border border-gray-100 rounded-lg">
          {data.users.map((u) => (
            <button key={u.userId} onClick={() => onOpenUser({ _id: u.userId, name: u.name })} className="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-50 text-left">
              <Avatar u={u} />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-900 truncate">{u.name}</p>
                <p className="text-[10px] text-gray-400 truncate">
                  {u.views} visits · {u.imagesSeen?.length || 0}/{data.totalImages} images · {u.addToCart} cart · {u.checkouts} checkout · {u.bought} bought · {ago(u.lastActivity)}
                </p>
                {u.imagesSeen?.length > 0 && (
                  <p className="text-[10px] text-blue-600 truncate" title={u.imagesSeen.join(", ")}>
                    Saw: {u.imagesSeen.join(", ")}
                  </p>
                )}
              </div>
              <Stage s={u.stage} />
            </button>
          ))}
        </div>
      )}
    </Drawer>
  );
};

// ── Customer journeys tab ────────────────────────────────────────────────────
const STAGES = ["Repeat buyer", "Purchased", "Dropped at checkout", "Dropped at cart", "Wishlisted only", "Browsed only", "Signed up only"];

const Customers = ({ data, onOpen }) => {
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(1);
  const { th, apply } = useSort({ key: "lastSeen", dir: "desc" });
  const per = 25;

  const rows = apply(
    data.users.filter(
      (u) =>
        (!stage || u.stage === stage) &&
        (!source || u.source === source) &&
        (!q || `${u.name} ${u.email} ${u.mobile}`.toLowerCase().includes(q.toLowerCase()))
    )
  );
  useEffect(() => setPage(1), [q, stage, source]);

  const gapCards = [
    ["Sign-up → first login", data.medians.login, data.samples.login],
    ["Sign-up → first product view", data.medians.view, data.samples.view],
    ["Product view → add to cart", data.medians.cart, data.samples.cart],
    ["Add to cart → checkout", data.medians.checkout, data.samples.checkout],
    ["Checkout → purchase", data.medians.purchase, data.samples.purchase],
  ];

  return (
    <div className="space-y-4">
      <Card title="Typical time between steps (median)">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {gapCards.map(([l, v, n], i) => (
            <div key={l} className="relative bg-gray-50 rounded-lg p-3">
              <p className="text-[10px] text-gray-500">{l}</p>
              <p className="text-lg font-bold text-gray-900 tabular-nums">{dur(v)}</p>
              <p className="text-[10px] text-gray-400">{num(n)} customers</p>
              {i < gapCards.length - 1 && <span className="hidden md:block absolute -right-2 top-1/2 -translate-y-1/2 text-gray-300 z-10">›</span>}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center gap-2 pt-3.5 pb-3">
          <div className="flex flex-wrap gap-1">
            <button onClick={() => setStage("")} className={`text-[11px] px-2.5 py-1 rounded-full border font-medium ${!stage ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600"}`}>
              All <span className="opacity-60">{data.users.length}</span>
            </button>
            {STAGES.map((s) => (
              <button key={s} onClick={() => setStage(s)} className={`text-[11px] px-2.5 py-1 rounded-full border font-medium ${stage === s ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                {s} <span className="opacity-60">{data.stageCounts[s] || 0}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <select value={source} onChange={(e) => setSource(e.target.value)} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5">
              <option value="">All sources</option>
              <option value="self">Self sign-up</option>
              <option value="admin">Admin created</option>
            </select>
            <SearchBox value={q} onChange={setQ} placeholder="Name, email or phone" />
            <ExportBtn
              onClick={() =>
                downloadCSV("customer-journeys.csv", rows, [
                  { label: "Name", get: (r) => r.name }, { label: "Email", get: (r) => r.email }, { label: "Mobile", get: (r) => r.mobile },
                  { label: "Source", get: (r) => r.source }, { label: "Signed up", get: (r) => fmtDateTime(r.signup) },
                  { label: "First login", get: (r) => fmtDateTime(r.firstLogin) }, { label: "First product view", get: (r) => fmtDateTime(r.firstView) },
                  { label: "First wishlist", get: (r) => fmtDateTime(r.firstWishlist) }, { label: "First add to cart", get: (r) => fmtDateTime(r.firstCart) },
                  { label: "First checkout", get: (r) => fmtDateTime(r.firstCheckout) }, { label: "First order", get: (r) => fmtDateTime(r.firstOrder) },
                  { label: "Time to first order", get: (r) => dur(r.hoursToFirstOrder) }, { label: "Sessions", get: (r) => r.sessions },
                  { label: "Product views", get: (r) => r.productViews }, { label: "Wishlist adds", get: (r) => r.wishlistAdds },
                  { label: "Add to cart", get: (r) => r.addToCart }, { label: "Checkouts", get: (r) => r.checkouts },
                  { label: "Unpaid checkouts", get: (r) => r.unpaidCheckouts }, { label: "Orders", get: (r) => r.orders },
                  { label: "Revenue", get: (r) => r.revenue }, { label: "Stage", get: (r) => r.stage }, { label: "Last seen", get: (r) => fmtDateTime(r.lastSeen) },
                ])
              }
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-gray-100 rounded-lg">
          <table className="min-w-full text-xs">
            <thead className="bg-gray-50 text-[10px] uppercase tracking-wider text-gray-500">
              <tr>
                {th("name", "Customer", "left")}
                {th("signup", "Signed up", "left")}
                <th className="py-2 px-3 text-left font-semibold">Journey</th>
                {th("hoursToFirstOrder", "To 1st order")}
                {th("sessions", "Sessions")}
                {th("productViews", "Views")}
                {th("addToCart", "Cart")}
                {th("checkouts", "Checkouts")}
                {th("orders", "Orders")}
                {th("revenue", "Spent")}
                {th("lastSeen", "Last seen")}
                {th("stage", "Stage", "left")}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.slice((page - 1) * per, page * per).map((u) => (
                <tr key={u._id} onClick={() => onOpen(u)} className="hover:bg-blue-50/40 cursor-pointer">
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-2 min-w-44">
                      <Avatar u={u} />
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 truncate max-w-40">{u.name}</p>
                        <p className="text-[10px] text-gray-400 truncate max-w-40">{u.email || (u.mobile && `+91 ${u.mobile}`)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    {fmtDate(u.signup)}
                    <span className={`ml-1.5 text-[9px] font-semibold px-1.5 py-0.5 rounded ${u.source === "admin" ? "bg-indigo-50 text-indigo-700" : "bg-gray-100 text-gray-500"}`}>
                      {u.source === "admin" ? "ADMIN" : "SELF"}
                    </span>
                  </td>
                  <td className="py-2 px-3">
                    <JourneyDots u={u} />
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums">{dur(u.hoursToFirstOrder)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(u.sessions)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(u.productViews)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{num(u.addToCart)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">
                    {num(u.checkouts)}
                    {u.unpaidCheckouts > 0 && <span className="text-red-500 text-[10px]"> ({u.unpaidCheckouts} unpaid)</span>}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums font-semibold">{num(u.orders)}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{inr(u.revenue)}</td>
                  <td className="py-2 px-3 text-right whitespace-nowrap text-gray-500">{ago(u.lastSeen)}</td>
                  <td className="py-2 px-3"><Stage s={u.stage} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty text="No customers match." />}
        </div>
        <Pager page={page} setPage={setPage} total={rows.length} per={per} />
      </Card>
    </div>
  );
};

// Compact signup → login → view → wishlist → cart → checkout → order progress
const JOURNEY = [
  ["signup", "Sign-up"], ["firstLogin", "Login"], ["firstView", "Viewed product"], ["firstWishlist", "Wishlist"],
  ["firstCart", "Add to cart"], ["firstCheckout", "Checkout"], ["firstOrder", "Order"],
];
const JourneyDots = ({ u }) => (
  <div className="flex items-center">
    {JOURNEY.map(([k, label], i) => (
      <React.Fragment key={k}>
        {i > 0 && <span className={`w-2.5 h-px ${u[k] ? "bg-emerald-400" : "bg-gray-200"}`} />}
        <span
          title={`${label}: ${u[k] ? fmtDateTime(u[k]) : "not yet"}`}
          className={`w-2.5 h-2.5 rounded-full border ${u[k] ? "bg-emerald-500 border-emerald-500" : "bg-white border-gray-300"}`}
        />
      </React.Fragment>
    ))}
  </div>
);

const EVENT_META = {
  signup: { label: "Signed up", dot: "bg-cyan-500" },
  password_reset: { label: "Changed password", dot: "bg-gray-400" },
  login: { label: "Logged in", dot: "bg-gray-500" },
  pageview: { label: "Visited", dot: "bg-gray-300" },
  click: { label: "Clicked", dot: "bg-gray-200" },
  campaign: { label: "Arrived from campaign", dot: "bg-purple-400" },
  product_view: { label: "Viewed product", dot: "bg-blue-500" },
  image_view: { label: "Looked at image", dot: "bg-indigo-300" },
  wishlist_add: { label: "Added to wishlist", dot: "bg-pink-500" },
  wishlist_remove: { label: "Removed from wishlist", dot: "bg-pink-300" },
  add_to_cart: { label: "Added to cart", dot: "bg-amber-500" },
  remove_from_cart: { label: "Removed from cart", dot: "bg-amber-300" },
  checkout: { label: "Started checkout (not paid)", dot: "bg-red-500" },
  checkout_paid: { label: "Checkout paid", dot: "bg-emerald-400" },
  order: { label: "Placed order", dot: "bg-emerald-600" },
};

const TimelineDrawer = ({ user, onClose }) => {
  const [data, setData] = useState(null);
  const [hideNoise, setHideNoise] = useState(true);
  useEffect(() => {
    axios.get(`${API}/users/${user._id}/timeline`, auth()).then(({ data }) => setData(data)).catch(() => setData({ items: [] }));
  }, [user._id]);

  const items = (data?.items || []).filter((i) => !hideNoise || !["click", "pageview"].includes(i.type));

  return (
    <Drawer
      onClose={onClose}
      title={
        <div>
          <p className="text-sm font-semibold text-gray-900">{data?.user?.name || user.name}</p>
          <p className="text-[11px] text-gray-400">
            {[data?.user?.email && !/@phone\.raphaaa$/i.test(data.user.email) ? data.user.email : "", data?.user?.mobile && `+91 ${data.user.mobile}`].filter(Boolean).join(" · ") || "Activity timeline"}
          </p>
        </div>
      }
    >
      <label className="flex items-center gap-2 text-[11px] text-gray-500 mb-4">
        <input type="checkbox" checked={hideNoise} onChange={(e) => setHideNoise(e.target.checked)} />
        Hide page visits and clicks
      </label>
      {!data ? (
        <p className="text-gray-400">Loading…</p>
      ) : !items.length ? (
        <Empty text="No activity recorded." />
      ) : (
        <ol className="relative border-l border-gray-100 ml-1.5 space-y-3">
          {items.map((it, i) => {
            const meta = EVENT_META[it.type] || { label: it.type, dot: "bg-gray-300" };
            return (
              <li key={i} className="pl-4 relative">
                <span className={`absolute -left-[5px] top-1 w-2.5 h-2.5 rounded-full ring-2 ring-white ${meta.dot}`} />
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-medium text-gray-800">
                    {meta.label}
                    {it.type === "click" && it.label && <span className="text-gray-400 font-normal"> “{it.label}”</span>}
                    {it.type === "image_view" && it.label && <span className="text-indigo-500 font-normal"> {it.label}</span>}
                    {it.type === "pageview" && <span className="text-gray-400 font-mono font-normal text-[10px]"> {it.path}</span>}
                  </p>
                  <span className="text-[10px] text-gray-400 whitespace-nowrap">{fmtDateTime(it.at)}</span>
                </div>
                {it.detail && <p className="text-[11px] text-gray-500">{it.detail}{it.value ? ` · ${inr(it.value)}` : ""}</p>}
                {it.product && (
                  <a href={productUrl(it.product)} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-2 hover:bg-gray-50 rounded-md p-1 -ml-1">
                    <Thumb src={it.product.image} size="w-8 h-8" />
                    <span className="text-[11px] text-gray-700 truncate">{it.product.name}</span>
                    <span className="text-[11px] text-gray-400 ml-auto">{it.quantity ? `×${it.quantity} · ` : ""}{inr(it.value || it.product.price)}</span>
                  </a>
                )}
                {it.items?.length > 0 && (
                  <div className="mt-1 flex gap-1.5 flex-wrap">
                    {it.items.map((p, j) => (
                      <div key={j} title={`${p.name} ×${p.quantity}`} className="relative">
                        <Thumb src={p.image} size="w-9 h-9" />
                        {p.quantity > 1 && <span className="absolute -top-1 -right-1 bg-gray-900 text-white text-[9px] rounded-full px-1">{p.quantity}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Drawer>
  );
};

// ── Abandoned tab ────────────────────────────────────────────────────────────
const Abandoned = ({ data, onOpenUser }) => {
  const [mode, setMode] = useState("checkouts");
  const [showRecovered, setShowRecovered] = useState(false);
  const t = data.totals;
  const checkouts = data.checkouts.filter((c) => showRecovered || !c.recovered);
  const list = mode === "carts" ? data.carts : checkouts;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label="Unpaid checkouts" value={num(t.checkouts)} sub={inr(t.checkoutValue)} />
        <Kpi label="Recovered later" value={num(t.recovered)} sub={`${pct(t.recovered, t.checkouts)} ordered afterwards`} />
        <Kpi label="Idle carts (>1h)" value={num(t.carts)} sub={inr(t.cartValue)} />
        <Kpi label="Guest carts" value={num(t.guestCarts)} sub="not signed in" />
        <Kpi label="Signed-in carts" value={num(t.carts - t.guestCarts)} sub="can be contacted" />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 pt-3.5 pb-3">
          {[["checkouts", "Abandoned checkouts"], ["carts", "Idle carts"]].map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`text-[11px] px-3 py-1 rounded-full border font-medium ${mode === k ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600"}`}>
              {l}
            </button>
          ))}
          {mode === "checkouts" && (
            <label className="flex items-center gap-1.5 text-[11px] text-gray-500 ml-2">
              <input type="checkbox" checked={showRecovered} onChange={(e) => setShowRecovered(e.target.checked)} /> Include recovered
            </label>
          )}
          <div className="ml-auto">
            <ExportBtn
              onClick={() =>
                downloadCSV(`abandoned-${mode}.csv`, list, [
                  { label: "Customer", get: (r) => r.user?.name || "Guest" },
                  { label: "Email", get: (r) => r.user?.email || "" },
                  { label: "Mobile", get: (r) => r.user?.mobile || "" },
                  { label: "Items", get: (r) => r.items.map((i) => `${i.name} x${i.quantity}`).join("; ") },
                  { label: "Value", get: (r) => r.value },
                  { label: mode === "carts" ? "Last updated" : "Started", get: (r) => fmtDateTime(r.updatedAt || r.createdAt) },
                  ...(mode === "checkouts" ? [{ label: "Recovered", get: (r) => (r.recovered ? "Yes" : "No") }] : []),
                ])
              }
            />
          </div>
        </div>

        {!list.length ? (
          <Empty text="Nothing abandoned. 🎉" />
        ) : (
          <div className="divide-y divide-gray-50 border border-gray-100 rounded-lg">
            {list.map((r) => (
              <div key={r._id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <button
                  disabled={!r.user}
                  onClick={() => r.user && onOpenUser(r.user)}
                  className="flex items-center gap-2 w-52 text-left disabled:cursor-default"
                >
                  <Avatar u={r.user || { name: "G" }} />
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate text-xs">{r.user?.name || "Guest visitor"}</p>
                    <p className="text-[10px] text-gray-400 truncate">{r.user ? r.user.email || (r.user.mobile && `+91 ${r.user.mobile}`) : r.guestId}</p>
                  </div>
                </button>
                <div className="flex gap-1.5 flex-1 min-w-40">
                  {r.items.slice(0, 6).map((i, j) => (
                    <a key={j} href={productUrl(i)} target="_blank" rel="noreferrer" title={`${i.name} ×${i.quantity}`} className="relative">
                      <Thumb src={i.image} />
                      {i.quantity > 1 && <span className="absolute -top-1 -right-1 bg-gray-900 text-white text-[9px] rounded-full px-1">{i.quantity}</span>}
                    </a>
                  ))}
                  {r.items.length > 6 && <span className="text-[11px] text-gray-400 self-center">+{r.items.length - 6}</span>}
                </div>
                <div className="text-right w-28">
                  <p className="font-semibold text-gray-900 text-xs tabular-nums">{inr(r.value)}</p>
                  <p className="text-[10px] text-gray-400">{mode === "carts" ? `idle ${dur(r.idleHours)}` : ago(r.createdAt)}</p>
                </div>
                {mode === "checkouts" && (
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${r.recovered ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                    {r.recovered ? "Recovered" : r.paymentMethod || "Unpaid"}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

// ── Page ─────────────────────────────────────────────────────────────────────
const AdminReports = () => {
  const [tab, setTab] = useState("overview");
  const [days, setDays] = useState(30);
  const [custom, setCustom] = useState({ from: iso(new Date(Date.now() - 29 * 864e5)), to: iso(new Date()) });
  const [cache, setCache] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [productOpen, setProductOpen] = useState(null);
  const [userOpen, setUserOpen] = useState(null);

  const query = useMemo(() => {
    if (days) {
      const to = new Date();
      return `from=${iso(new Date(to.getTime() - (days - 1) * 864e5))}&to=${iso(to)}`;
    }
    return `from=${custom.from}&to=${custom.to}`;
  }, [days, custom]);

  const endpoint = { overview: "overview", funnel: "overview", products: "products", customers: "journeys", abandoned: "abandoned" }[tab];
  const cacheKey = `${endpoint}?${query}`;

  const load = useCallback(
    (force) => {
      if (!force && cache[cacheKey]) return;
      setLoading(true);
      setError("");
      axios
        .get(`${API}/${cacheKey}`, auth())
        .then(({ data }) => setCache((c) => ({ ...c, [cacheKey]: data })))
        .catch((e) => setError(e.response?.data?.message || "Failed to load report"))
        .finally(() => setLoading(false));
    },
    [cacheKey, cache]
  );

  useEffect(() => {
    load(false);
  }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = cache[cacheKey];

  return (
    <div className="max-w-[1400px] mx-auto p-4 md:p-6 text-sm">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-gray-900">Store Analytics</h2>
          <p className="text-xs text-gray-500">Traffic, conversion, products and every customer's journey</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white border border-gray-200 rounded-lg p-0.5">
            {PRESETS.map((p) => (
              <button
                key={p.days}
                onClick={() => setDays(p.days)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${days === p.days ? "bg-gray-900 text-white" : "text-gray-500 hover:text-gray-800"}`}
              >
                {p.label}
              </button>
            ))}
            <button onClick={() => setDays(0)} className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${!days ? "bg-gray-900 text-white" : "text-gray-500 hover:text-gray-800"}`}>
              Custom
            </button>
          </div>
          {!days && (
            <div className="flex items-center gap-1 text-xs">
              <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="border border-gray-200 rounded-lg px-2 py-1" />
              <span className="text-gray-400">–</span>
              <input type="date" value={custom.to} min={custom.from} max={iso(new Date())} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="border border-gray-200 rounded-lg px-2 py-1" />
            </div>
          )}
          <button onClick={() => load(true)} title="Refresh" className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50">
            <HiOutlineArrowPath className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      <div className="flex gap-1 border-b border-gray-200 mb-5 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 -mb-px transition ${
              tab === t.key ? "border-gray-900 text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 mb-4">{error}</p>}
      {!data && loading && <p className="text-xs text-gray-400 py-16 text-center">Loading report…</p>}

      {data && tab === "overview" && <Overview data={data} />}
      {data && tab === "funnel" && <Funnel data={data} />}
      {data && tab === "products" && <Products rows={data} onOpen={setProductOpen} />}
      {data && tab === "customers" && <Customers data={data} onOpen={setUserOpen} />}
      {data && tab === "abandoned" && <Abandoned data={data} onOpenUser={setUserOpen} />}

      {productOpen && (
        <ProductDrawer row={productOpen} query={query} onClose={() => setProductOpen(null)} onOpenUser={(u) => { setProductOpen(null); setUserOpen(u); }} />
      )}
      {userOpen && <TimelineDrawer user={userOpen} onClose={() => setUserOpen(null)} />}
    </div>
  );
};

export default AdminReports;
