import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { FiCalendar, FiCheck, FiGift, FiHome, FiShoppingCart, FiTag } from "react-icons/fi";
import { addPendingCoupon, getPendingCoupons, onPendingCouponsChange, removePendingCoupon } from "../../utils/pendingCoupons";

const MAX_APPLIED = 5;
const rupees = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const day = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const headline = (c) => {
  if (c.scope === "shipping" || c.benefitType === "free_shipping") return "Free Shipping";
  if (c.benefitType === "flat" && c.amount) return `Flat ${rupees(c.amount)} OFF`;
  if (c.percent) return c.maxDiscount ? `${c.percent}% OFF up to ${rupees(c.maxDiscount)}` : `Flat ${c.percent}% OFF`;
  return c.title || "Discount coupon";
};
const condition = (c) => {
  const where = c.newUserOnly ? "On your first order" : c.targeted ? "On selected products" : c.minCartSubtotal ? `On orders above ${rupees(c.minCartSubtotal)}` : "On your order";
  return c.paymentMethods?.length ? `${where} · Pay by ${c.paymentMethods.join(" / ")}` : where;
};

/* The shopper's own coupons and the store's coupons as one list. A store coupon that is
   still live stays active even after it was used, because it can be used again. */
const mergeCoupons = (mine, store) => {
  const byCode = new Map(store.map((c) => [c.couponCode, { ...c, code: c.couponCode, status: c.expired ? "expired" : "active" }]));
  mine.forEach((m) => {
    const known = byCode.get(m.code);
    if (known?.status === "active") return;
    byCode.set(m.code, {
      newUserOnly: m.source === "welcome", percent: m.discount, endDate: m.expiresAt,
      ...known, code: m.code, usedInOrderId: m.usedInOrderId, status: m.status === "unused" ? "active" : m.status,
    });
  });
  return [...byCode.values()];
};

const BADGE = { active: "bg-green-100 text-green-700", expired: "bg-gray-100 text-gray-600", used: "bg-gray-100 text-gray-600" };
const NOTCH = "absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border bg-white";

const Ticket = ({ coupon: c, solid, applied, onApply, onRemove }) => {
  const active = c.status === "active";
  const line = active ? "border-sky-300" : "border-gray-300";
  const left = !active ? "bg-gray-100 text-gray-500" : solid ? "bg-linear-to-br from-sky-600 to-sky-500 text-white" : "bg-sky-100 text-sky-700";
  return (
    <li className={`relative flex min-h-[104px] overflow-hidden rounded-lg border ${line} ${active ? "bg-sky-50/40" : "bg-white"}`}>
      <div className={`flex w-[200px] shrink-0 flex-col items-center justify-center gap-1.5 border-r border-dashed px-5 py-3 ${line} ${left}`}>
        <span className={`max-w-full break-all rounded-md border border-dashed border-current px-3 py-1 text-center font-extrabold ${c.code.length > 12 ? "text-xs" : "text-[15px]"}`}>{c.code}</span>
        <span className="flex items-center gap-1.5 text-[11px]"><FiGift /> Coupon Code</span>
      </div>
      <span aria-hidden="true" className={`${NOTCH} -left-2.5 ${line}`} />
      <span aria-hidden="true" className={`${NOTCH} left-[190px] ${line}`} />
      <span aria-hidden="true" className={`${NOTCH} -right-2.5 ${line}`} />

      <div className="flex min-w-0 flex-1 items-center gap-4 py-3 pl-6 pr-6">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold leading-tight">{headline(c)}</h2>
          <p className="mt-0.5 text-xs text-gray-600">{condition(c)}</p>
          <p className={`mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-dashed pt-2 text-[11px] text-gray-700 ${line}`}>
            {c.minCartSubtotal > 0 && <span className="flex items-center gap-1.5"><FiShoppingCart /> Min. order: {rupees(c.minCartSubtotal)}</span>}
            {c.endDate && <span className="flex items-center gap-1.5"><FiCalendar /> {c.status === "expired" ? "Expired on" : "Valid till"}: {day(c.endDate)}</span>}
            {c.status === "used" && c.usedInOrderId && <span>Used in order #{String(c.usedInOrderId).replace(/^#/, "")}</span>}
          </p>
        </div>
        <div className="flex w-[92px] shrink-0 flex-col items-center gap-2">
          <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${BADGE[c.status]}`}>{c.status}</span>
          {active && !applied && <button type="button" onClick={onApply} aria-label={`Apply coupon ${c.code}`} className={`h-8 w-full rounded-md border border-sky-500 text-xs font-bold ${solid ? "bg-sky-500 text-white hover:bg-sky-600" : "bg-white text-sky-600 hover:bg-sky-50"}`}>Apply</button>}
          {active && applied && (
            <>
              <span className="flex items-center gap-1 text-xs font-bold text-green-700"><FiCheck /> Applied</span>
              <button type="button" onClick={onRemove} aria-label={`Remove coupon ${c.code}`} className="text-[11px] font-semibold text-gray-500 hover:underline">Remove</button>
            </>
          )}
        </div>
      </div>
    </li>
  );
};

/* Laptop / desktop "Coupons & Offers". Applied coupons are used at checkout. */
const CouponsDesktop = ({ mine, loading }) => {
  const [store, setStore] = useState(null); // null while loading
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState("active");
  const [applied, setApplied] = useState(getPendingCoupons);

  useEffect(() => onPendingCouponsChange(setApplied), []);
  useEffect(() => {
    let alive = true;
    axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/offers/coupons`, { headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } })
      .then(({ data }) => { if (alive) setStore(Array.isArray(data) ? data : []); })
      .catch(() => { if (alive) { setFailed(true); setStore([]); } });
    return () => { alive = false; };
  }, []);

  const busy = loading || store === null;
  const coupons = busy ? [] : mergeCoupons(mine, store);
  const count = (status) => coupons.filter((c) => c.status === status).length;
  const tabs = [["active", "Active Coupons"], ["expired", "Expired Coupons"], ...(count("used") ? [["used", "Used Coupons"]] : [])];
  const list = coupons.filter((c) => c.status === tab);

  const apply = (code) => {
    if (applied.length >= MAX_APPLIED) { toast.error(`You can apply up to ${MAX_APPLIED} coupons.`); return; }
    addPendingCoupon(code);
    toast.success(`${code} will be used at checkout`);
  };

  return (
    <div className="text-[#17181A]">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
        <Link to="/" className="flex items-center gap-1.5 hover:text-sky-600"><FiHome /> Home</Link> ›
        <Link to="/profile" className="hover:text-sky-600">My Account</Link> ›
        <span className="text-[#17181A]">Coupons & Offers</span>
      </nav>
      <div className="mt-3 flex items-center gap-3">
        <FiTag className="-scale-x-100 text-[28px] text-sky-600" />
        <div>
          <h1 className="text-xl font-extrabold leading-tight">Coupons & Offers</h1>
          <p className="text-[13px] text-gray-600">Use coupon codes to get instant discounts on your orders.</p>
        </div>
      </div>

      <div className="mt-4 flex gap-2.5">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`h-8 rounded-md border px-4 text-xs font-bold ${tab === id ? "border-sky-500 bg-sky-500 text-white" : "border-gray-300 bg-white hover:border-sky-500"}`}>{label}{!busy && ` (${count(id)})`}</button>
        ))}
      </div>

      {list.length === 0 && <p className="py-14 text-center text-[13px] text-gray-500">{busy ? "Loading your coupons…" : failed ? "We couldn't load the coupons. Please refresh the page." : tab === "active" ? "No active coupons right now." : "No expired coupons."}</p>}
      <ul className="mt-4 max-w-[960px] space-y-3">
        {list.map((c, i) => <Ticket key={c.code} coupon={c} solid={i === 0} applied={applied.includes(c.code)} onApply={() => apply(c.code)} onRemove={() => removePendingCoupon(c.code)} />)}
      </ul>
    </div>
  );
};

export default CouponsDesktop;
