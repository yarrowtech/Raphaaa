import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import { SiGooglepay, SiPaytm, SiPhonepe } from "react-icons/si";
import Logo from "../../assets/logo1.png";
import { addToCart } from "../../redux/slices/cartSlice";
import { cachedGet } from "../../utils/httpCache";
import { displayColorName } from "../../utils/colorCatalog";
import useCartOffers, { offerSaving } from "../../hooks/useCartOffers";
import useModalFocus from "../../hooks/useModalFocus";
import useShippingConfig from "../../hooks/useShippingConfig";
import { AddressTypeTag } from "../Common/DeliveryLocationSheet";

/* Checkout for tablet, laptop and desktop: one scrolling modal over the page
   the shopper came from. All order logic lives in Checkout.jsx. */

const API = import.meta.env.VITE_BACKEND_URL;
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(Number(n || 0)) ? 0 : 2, maximumFractionDigits: 2 })}`;

const Icon = ({ d, size = 18, width = 1.8, className = "" }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
    <path d={d} />
  </svg>
);
const D = {
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6L6 18",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  cart: "M3 4h2l2.5 11h10l2.5-8H6M9 20h.01M17 20h.01",
  pin: "M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12zM12 11.500a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  down: "M6 9l6 6 6-6",
  right: "M9 5l7 7-7 7",
  percent: "M12 3l2.3 1.8 2.9-.2.8 2.8 2.4 1.6-1 2.7 1 2.7-2.4 1.6-.8 2.8-2.9-.2L12 21l-2.3-1.8-2.9.2-.8-2.8-2.4-1.6 1-2.7-1-2.700L6 7.400l.8-2.8 2.9.2zM9.5 14.500l5-5M9.5 9.500h.01M14.5 14.500h.01",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  bank: "M3 10l9-6 9 6zM5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18",
  wallet: "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4zM4 7l10-3v3M16 13h1",
  cash: "M2 6h20v12H2zM12 14.500a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 12h.01M18 12h.01",
  user: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 12.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 18.500a6 6 0 0 1 11 0",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
};

const Spinner = ({ className = "w-4 h-4 border-2" }) => (
  <span className={`${className} inline-block rounded-full border-current border-t-transparent animate-spin`} />
);
const Title = ({ children }) => <h3 className="px-0.5 pt-3.5 pb-1.5 text-[12px] font-medium uppercase tracking-wide text-gray-500">{children}</h3>;
const card = "bg-white rounded-xl border border-gray-200 shadow-[0_1px_2px_rgba(0,0,0,0.03)]";

const SHEET_OUT_MS = 220;
// Still scrolls, just without the bar.
const noScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/* Panel that slides up over the modal's footer. Clicking above it closes it. */
const Sheet = ({ role = "dialog", labelledBy, describedBy, closing = false, onClose, className = "", children }) => (
  <div className="co-anim absolute inset-0 z-10 flex items-end bg-black/45" style={{ animation: closing ? `coFadeOut ${SHEET_OUT_MS}ms ease-in forwards` : "coFade .3s ease-out" }} onClick={onClose}>
    <div
      role={role}
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={(e) => e.stopPropagation()}
      className={`co-anim w-full rounded-t-2xl bg-white shadow-[0_-8px_24px_rgba(0,0,0,0.15)] ${className}`}
      style={{ animation: closing ? `coDown ${SHEET_OUT_MS}ms ease-in forwards` : "coUp .38s cubic-bezier(.32,.72,0,1)" }}
    >
      {children}
    </div>
  </div>
);

const OrderSummary = ({ quantity, total, onOpen }) => (
  <button type="button" onClick={onOpen} aria-haspopup="dialog" className={`${card} w-full flex items-center gap-2.5 px-3 py-2 text-left hover:border-gray-400`}>
    <Icon d={D.cart} className="text-gray-600" />
    <span className="flex-1 text-[12.5px] font-bold">Order Summary</span>
    <span className="text-right leading-tight">
      <span className="block text-[11px] text-gray-500">{quantity} item{quantity !== 1 ? "s" : ""}</span>
      <span className="block text-[13px] font-bold">{inr(total)}</span>
    </span>
    <Icon d={D.down} />
  </button>
);

const SheetHeader = ({ id, title, closeLabel, onClose }) => (
  <div className="flex shrink-0 items-center border-b border-gray-100 py-1.5 pl-4 pr-2">
    <p id={id} className="flex-1 text-[13px] font-bold">{title}</p>
    <button type="button" autoFocus onClick={onClose} aria-label={closeLabel} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-gray-100"><Icon d={D.close} size={16} width={2.2} /></button>
  </div>
);

const OrderDetails = ({ items, itemKey, priceOf, stockOf, quantity, total, rows, onStep, onRemove, disabled, closing, onClose }) => (
  <Sheet closing={closing} labelledBy="order-details-title" onClose={onClose} className="flex max-h-[85%] flex-col">
    <SheetHeader
      id="order-details-title"
      title={<>Order Summary <span className="font-normal text-gray-500">({quantity} item{quantity !== 1 ? "s" : ""})</span></>}
      closeLabel="Close order summary"
      onClose={onClose}
    />
    <div className={`min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-2.5 ${noScrollbar}`}>
      {items.map((p) => {
        const stock = Number(stockOf(p) || 0);
        return (
          <div key={itemKey(p)} className="flex gap-3">
            <img src={p.image} alt="" className="w-11 h-14 rounded-md object-cover object-top bg-gray-100 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between gap-2 text-[12px]">
                <span className="font-semibold line-clamp-2">{p.name}</span>
                <span className="shrink-0 font-semibold">{inr(priceOf(p) * p.quantity)}</span>
              </div>
              <p className="text-[11px] text-gray-500 truncate">{[p.color && displayColorName(p.color), p.size && `Size ${p.size}`].filter(Boolean).join(" · ")}</p>
              <div className="mt-1 flex items-center gap-3">
                <span className="flex items-center h-6 rounded-md border border-gray-200 text-[12px]">
                  <button type="button" aria-label={`Decrease quantity of ${p.name}`} disabled={disabled || p.quantity <= 1} onClick={() => onStep(p, -1)} className="w-6 h-full disabled:text-gray-300">-</button>
                  <span className="w-6 text-center">{p.quantity}</span>
                  <button type="button" aria-label={`Increase quantity of ${p.name}`} disabled={disabled || quantity >= 10 || (stock > 0 && p.quantity >= stock)} onClick={() => onStep(p, 1)} className="w-6 h-full disabled:text-gray-300">+</button>
                </span>
                <button type="button" disabled={disabled} onClick={() => onRemove(p)} className="text-[11px] font-semibold text-gray-500 underline hover:text-red-600 disabled:opacity-40">Remove</button>
              </div>
            </div>
          </div>
        );
      })}
      <div className="border-t border-dashed border-gray-200 pt-2 space-y-1 text-[12px] text-gray-600">
        {rows.map(([label, value, green]) => (
          <p key={label} className="flex justify-between gap-3"><span>{label}</span><span className={green ? "font-semibold text-emerald-600" : "text-gray-900"}>{typeof value === "number" ? `${value < 0 ? "- " : ""}${inr(Math.abs(value))}` : value}</span></p>
        ))}
        <p className="flex justify-between pt-1 text-[13px] font-bold text-gray-900"><span>Total</span><span>{inr(total)}</span></p>
      </div>
    </div>
  </Sheet>
);

const addressName = (a, fallback) => [a?.firstName, a?.lastName].filter(Boolean).join(" ") || fallback;

const AddressSheet = ({ addresses, selectedIndex, fallbackName, onSelect, onAdd, closing, onClose }) => (
  <Sheet closing={closing} labelledBy="address-sheet-title" onClose={onClose} className="flex max-h-[85%] flex-col">
    <SheetHeader id="address-sheet-title" title="Select delivery address" closeLabel="Close addresses" onClose={onClose} />
    <div className="shrink-0 px-4 pt-3">
      <button type="button" onClick={() => { onClose(); onAdd(); }} className="h-9 w-full rounded-lg border border-dashed border-gray-400 text-[12px] font-bold hover:border-gray-900">+ Add new address</button>
      <p className="pt-3 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-500">Saved addresses</p>
    </div>
    <div className={`min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 space-y-2 ${noScrollbar}`}>
      {addresses.map((a, i) => {
        const selected = selectedIndex === i;
        const phone = String(a.phone || "").replace(/^\+91/, "");
        return (
          <button
            key={a._id || i}
            type="button"
            aria-pressed={selected}
            onClick={() => { onSelect(a, i); onClose(); }}
            className={`flex w-full gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12px] ${selected ? "border-gray-900 bg-gray-50" : "border-gray-200 hover:border-gray-400"}`}
          >
            <span aria-hidden className={`mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full ${selected ? "border-4 border-[#38B6F1]" : "border border-gray-400"}`} />
            <span className="min-w-0 flex-1">
              <span className="font-bold">{addressName(a, fallbackName)}</span> <AddressTypeTag type={a.addressType || "Home"} />
              <span className="mt-0.5 block text-gray-600">{[a.address, a.landmark, a.city, a.state, a.postalCode].filter(Boolean).join(", ")}</span>
              {phone && <span className="block text-[11px] text-gray-500">+91 {phone}</span>}
            </span>
          </button>
        );
      })}
    </div>
  </Sheet>
);

const Delivery = ({ loading, address, meta, fallbackName, email, phoneError, onAdd, onChange, eta, shippingFee, note, onNote }) => {
  const [noteOpen, setNoteOpen] = useState(false);
  const phone = String(address.phone || "").replace(/^\+91/, "");

  if (loading) return <div className="mt-2 h-32 animate-pulse rounded-xl bg-gray-200/70" />;
  if (!address.address) {
    return (
      <button type="button" onClick={onAdd} className="mt-2 w-full h-12 rounded-xl border-2 border-dashed border-gray-300 bg-white text-[12.5px] font-bold hover:border-gray-900">
        + Add delivery address
      </button>
    );
  }
  return (
    <div className={`${card} mt-2 p-3`}>
      <div className="flex gap-3">
        <Icon d={D.pin} className="mt-0.5 text-gray-600" />
        <div className="flex-1 min-w-0 text-[12px] leading-snug">
          <p className="font-bold">Deliver To {addressName(address, fallbackName)}</p>
          <p className="truncate">{[address.address, meta?.landmark].filter(Boolean).join(", ")}</p>
          <p>{[address.city, meta?.state, address.postalCode].filter(Boolean).join(", ")}</p>
          <p className="truncate text-[11px] text-gray-500">{[phone && `+91 ${phone}`, email].filter(Boolean).join("  |  ")}</p>
          {phoneError && <p className="text-[11px] text-red-600">{phoneError}</p>}
          <button type="button" onClick={() => setNoteOpen((v) => !v)} aria-expanded={noteOpen} className="mt-0.5 text-[11px] font-medium underline underline-offset-4">
            {note.trim() ? "Edit order note" : "+ Add order note"}
          </button>
        </div>
        <button type="button" onClick={onChange} aria-haspopup="dialog" className="self-center shrink-0 h-7 px-2.5 rounded-md border border-gray-900 text-[12px] font-bold hover:bg-gray-50">
          Change
        </button>
      </div>

      {noteOpen && (
        <textarea
          rows={2}
          maxLength={300}
          value={note}
          onChange={(e) => onNote(e.target.value)}
          aria-label="Order note"
          placeholder="E.g. Please leave at the door"
          className="mt-2 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-[12px] resize-none outline-none focus:border-gray-900"
        />
      )}

      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-[12px]">
        <p>{shippingFee === 0 ? "Free Shipping" : "Shipping"}{eta && <span className="text-gray-500"> · Get it by <b className="text-gray-900">{eta}</b></span>}</p>
        <span className={`shrink-0 rounded px-1.5 text-[11px] font-bold ${shippingFee === 0 ? "bg-[#0FA958] text-white" : "bg-gray-200 text-gray-900"}`}>{shippingFee == null ? "…" : shippingFee === 0 ? "Free" : inr(shippingFee)}</span>
      </div>
    </div>
  );
};

const CouponSheet = ({ offers, subtotal, closing, onApply, onClose }) => (
  <Sheet labelledBy="coupon-sheet-title" closing={closing} onClose={onClose} className="flex max-h-[85%] flex-col">
    <SheetHeader id="coupon-sheet-title" title="Available coupons" closeLabel="Close coupons" onClose={onClose} />
    <div className={`min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-2 ${noScrollbar}`}>
      {offers.map((o) => {
        const short = Math.max(0, Number(o.minCartSubtotal || 0) - subtotal);
        const saving = offerSaving(o, subtotal);
        return (
          <div key={o.couponCode} className="flex items-center gap-2.5 rounded-lg border border-gray-200 p-2.5">
            <Icon d={D.percent} size={20} className="text-emerald-600" />
            <div className="flex-1 min-w-0 text-[11px]">
              <p className="text-[12.5px] font-bold">{o.couponCode}</p>
              <p className="text-emerald-700">{o.title}{saving > 0 && ` · save ${inr(saving)}`}</p>
              {short > 0
                ? <p className="font-semibold text-amber-700">Add {inr(short)} more to use this coupon</p>
                : o.minCartSubtotal > 0 && <p className="text-gray-500">On orders above {inr(o.minCartSubtotal)}</p>}
            </div>
            <button type="button" disabled={short > 0} onClick={() => { onApply(o.couponCode); onClose(); }} aria-label={`Apply coupon ${o.couponCode}`} className="h-7 px-3 rounded-md bg-[#38B6F1] text-[12px] font-bold text-black hover:bg-[#25a8e6] disabled:opacity-40">Apply</button>
          </div>
        );
      })}
    </div>
  </Sheet>
);

const Offers = ({ available, applied, discount, code, onCode, error, checking, onSubmit, onRemove, onViewAll }) => {
  return (
    <div className={`${card} p-2`}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="flex h-9 items-center rounded-lg border border-gray-300 pl-3 pr-1 focus-within:border-gray-900">
        <input value={code} onChange={(e) => onCode(e.target.value)} aria-label="Coupon code" placeholder="Enter coupon code" autoComplete="off" className="flex-1 min-w-0 bg-transparent text-[12.5px] uppercase placeholder:normal-case outline-none" />
        {code.trim() && <button type="submit" disabled={checking} className="h-7 px-3 rounded-md bg-black text-white text-[12px] font-bold disabled:opacity-50">{checking ? <Spinner /> : "Apply"}</button>}
      </form>
      {error && <p role="alert" className="mt-1.5 px-1 text-[11px] text-red-600">{error}</p>}
      {applied.map((c) => (
        <div key={c} className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-emerald-50 pl-2 pr-0.5 h-8 text-[12px]">
          <Icon d={D.percent} size={18} className="text-emerald-600" />
          <span className="min-w-0 truncate"><b>{c}</b> applied</span>
          {applied.length === 1 && discount > 0 && <span className="shrink-0 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Saved {inr(discount)}</span>}
          <button type="button" onClick={() => onRemove(c)} aria-label={`Remove coupon ${c}`} className="ml-auto w-7 h-7 flex items-center justify-center rounded hover:bg-emerald-100"><Icon d={D.close} size={15} width={2.4} /></button>
        </div>
      ))}
      {available.length > 0 && (
        <>
          <button type="button" onClick={onViewAll} aria-haspopup="dialog" className="mt-2 w-full flex items-center gap-2 px-1 text-left text-[12px]">
            <Icon d={D.percent} size={20} className="text-gray-600" />
            <span className="flex-1">{available.length} coupon{available.length !== 1 ? "s" : ""} available <span className="ml-0.5 rounded bg-[#0FA958] px-1.5 py-0.5 text-[10px] font-medium text-white">Specially For You</span></span>
            <span className="font-bold">View All</span>
          </button>
        </>
      )}
    </div>
  );
};

const BestSellers = ({ cartIds, userId, disabled }) => {
  const dispatch = useDispatch();
  const [products, setProducts] = useState([]);
  const [sizes, setSizes] = useState({});
  const [adding, setAdding] = useState("");
  const listRef = useRef(null);
  const slide = (dir) => listRef.current?.scrollBy({ left: dir * 213, behavior: "smooth" });
  useEffect(() => {
    let alive = true;
    cachedGet("best-sellers", () => axios.get(`${API}/api/products/best-seller`), 5 * 60_000)
      .then((list) =>
        Promise.all(
          (Array.isArray(list) ? list : [])
            .filter((p) => p.productId && p.isPublished !== false)
            .slice(0, 6)
            .map((p) => axios.get(`${API}/api/products/${p.productId}`).then((r) => r.data).catch(() => null))
        )
      )
      .then((list) => alive && setProducts(list.filter(Boolean)))
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const rows = products
    .filter((p) => !cartIds.includes(String(p._id)))
    .map((p) => {
      const variant = (p.colorVariants || []).find((cv) => cv.sizes?.some((s) => Number(s.countInStock) > 0));
      return { p, variant, options: (variant?.sizes || []).filter((s) => Number(s.countInStock) > 0) };
    })
    .filter((r) => r.options.length)
    .slice(0, 4);
  if (!rows.length) return null;

  const add = async ({ p, variant, options }) => {
    const entry = options.find((s) => s.size === sizes[p._id]) || options[0];
    setAdding(p._id);
    const res = await dispatch(addToCart({ productId: p._id, quantity: 1, size: entry.size, color: variant.colorName || variant.color, sku: entry.sku, userId }));
    setAdding("");
    if (res.error) toast.error(res.payload?.message || "Couldn't add this product. Please try again.");
  };

  return (
    <div className="mt-2.5 rounded-xl border border-gray-200 bg-white p-2.5">
      <div className="flex items-center gap-1">
        <p className="flex-1 text-[12.5px] font-bold">You may also like</p>
        {rows.length > 1 && [[-1, "Previous products", D.back], [1, "Next products", D.right]].map(([dir, label, d]) => (
          <button key={label} type="button" aria-label={label} onClick={() => slide(dir)} className="flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 text-gray-600 hover:border-gray-900 hover:text-gray-900"><Icon d={d} size={12} width={2.4} /></button>
        ))}
      </div>
      <div ref={listRef} className={`mt-2 flex gap-2 overflow-x-auto snap-x ${noScrollbar}`}>
        {rows.map((r) => (
          <div key={r.p._id} className="snap-start shrink-0 w-[205px] flex gap-2 rounded-lg border border-gray-200 bg-white p-2">
            <img src={r.variant.images?.[0]?.url || r.p.images?.[0]?.url} alt="" className="w-[52px] h-[68px] rounded-md object-cover object-top bg-gray-100 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="truncate text-[12px]">{r.p.name}</p>
              <p className="text-[12.5px] font-bold">{inr(r.p.displayPrice || r.p.discountPrice || r.p.price)}</p>
              <div className="mt-1 flex items-center gap-1.5">
              <select aria-label={`Size of ${r.p.name}`} value={sizes[r.p._id] || r.options[0].size} onChange={(e) => setSizes((s) => ({ ...s, [r.p._id]: e.target.value }))} className="h-6 min-w-0 rounded border border-gray-300 bg-white text-[11px]">
                {r.options.map((s) => <option key={s.size} value={s.size}>{s.size}</option>)}
              </select>
              <button type="button" disabled={disabled || Boolean(adding)} onClick={() => add(r)} className="h-6 px-2 rounded whitespace-nowrap bg-[#15803D] text-white text-[11px] font-bold hover:bg-[#166534] disabled:opacity-50">
                {adding === r.p._id ? "Adding…" : "Add to Cart"}
              </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const Ribbon = ({ children }) => (
  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-b-md rounded-t-sm bg-[#0FA958] px-2 text-[10px] leading-[14px] font-bold text-white whitespace-nowrap">{children}</span>
);

/* Payment QR, shown by itself once the order can be paid. */
const QrBox = ({ qr }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (qr.status !== "open") return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [qr.status, qr.expiresAt]);
  const left = qr.status === "open" ? Math.max(0, Math.floor((new Date(qr.expiresAt) - now) / 1000)) : 0;
  const live = qr.status === "open" && left > 0;
  return (
    <div className="shrink-0 w-[124px] text-center">
      <div className="flex h-[124px] w-[124px] items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white p-1.5 text-[11px] text-gray-500">
        {live ? (
          <img src={qr.image} alt={`QR code to pay ${inr(qr.amount)}`} className="h-full w-full" />
        ) : qr.status === "loading" ? (
          <Spinner className="h-6 w-6 border-[3px] text-[#38B6F1]" />
        ) : qr.status === "idle" ? (
          <span className="px-1">Add a delivery address to see the QR code</span>
        ) : (
          <span>
            {qr.status === "error" ? "Couldn't load the QR code" : "QR code expired"}
            <button type="button" onClick={qr.reload} className="mt-1.5 block w-full font-bold text-gray-900 underline">{qr.status === "error" ? "Try again" : "Get a new one"}</button>
          </span>
        )}
      </div>
      {live && <p className="mt-1 text-[10.5px] text-gray-500">Valid for <b className="tabular-nums text-gray-900">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b> mins</p>}
    </div>
  );
};

const Payments = ({ qr, method, onlineKey, totals, disabled, busy, failed, onOnline, onCod, onPlaceCod }) => {
  const online = totals.razorpay;
  const cod = totals.cash_on_delivery;
  // Only claimed when the store's real prices differ between the two.
  const saving = online != null && cod != null ? Math.max(0, cod - online) : 0;
  const price = (n) => (n != null ? inr(n) : failed ? null : <Spinner />);
  const isCod = method === "cash_on_delivery";
  const waiting = (key) => busy && !isCod && onlineKey === key;
  const row = "relative w-full flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 h-10 text-left text-[13px] font-bold shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-gray-400 disabled:opacity-60";
  return (
    <>
      {saving > 0 && <p className="mb-3 rounded-md bg-gray-200/80 px-2.5 py-1 text-[12px]">Save {inr(saving)} when you pay online</p>}
      <div className="space-y-2.5">
        <div className={`${card} relative px-3 py-2.5`}>
          {saving > 0 && <Ribbon>Get {inr(saving)} off</Ribbon>}
          <div className="flex items-center justify-between text-[13px] font-bold"><span>UPI</span><span>{price(online)}</span></div>
          <div className="mt-2 flex items-center gap-3">
            <QrBox qr={qr} />
            <div className="min-w-0 flex-1 text-[12px]">
              <p className="font-semibold">Scan with your phone&apos;s camera</p>
              <p className="mt-0.5 text-[11px] text-gray-500">Then pay with any UPI app. Your order is placed automatically.</p>
              <span aria-hidden className="mt-1.5 flex -space-x-1">
                {[[SiPaytm, "#00BAF2", 16], [SiPhonepe, "#5F259F", 14], [SiGooglepay, "#4285F4", 18]].map(([Brand, color, size]) => (
                  <span key={color} className="w-6 h-6 rounded-full border border-gray-200 bg-white flex items-center justify-center" style={{ color }}><Brand size={size} /></span>
                ))}
              </span>
              <button type="button" disabled={disabled} onClick={() => onOnline("upi")} className="mt-2 h-7 px-3 rounded-md bg-[#38B6F1] text-[12px] font-bold text-black hover:bg-[#25a8e6] disabled:opacity-60">
                {waiting("upi") ? <Spinner /> : "Pay with UPI ID"}
              </button>
            </div>
          </div>
        </div>
        {[["card", "Debit/Credit Cards", D.card], ["netbanking", "Netbanking", D.bank], ["wallet", "Wallets", D.wallet]].map(([key, label, icon]) => (
          <button key={key} type="button" disabled={disabled} onClick={() => onOnline(key)} className={row}>
            {saving > 0 && <Ribbon>Get {inr(saving)} off</Ribbon>}
            <Icon d={icon} />
            <span className="flex-1">{label}</span>
            {waiting(key) ? <Spinner /> : price(online)}
            <Icon d={D.right} size={14} width={2.4} />
          </button>
        ))}
        <div>
          <button type="button" disabled={busy} aria-expanded={isCod} onClick={onCod} className={row}>
            <Icon d={D.cash} />
            <span className="flex-1">Cash on Delivery</span>
            {price(cod)}
            <Icon d={D.right} size={14} width={2.4} className={`transition-transform ${isCod ? "rotate-90" : ""}`} />
          </button>
          {isCod && (
            <div className={`${card} mt-1.5 p-3`}>
              <p className="text-[12px] text-gray-600">Pay {cod == null ? "" : inr(cod)} by cash or UPI when your order arrives.</p>
              <button type="button" disabled={disabled} onClick={onPlaceCod} className="mt-2 w-full h-9 rounded-lg bg-[#38B6F1] text-[13px] font-bold text-black hover:bg-[#25a8e6] disabled:opacity-60">
                {busy ? <Spinner /> : "Place Order"}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

const ExitConfirm = ({ onStay, onExit }) => (
  <Sheet role="alertdialog" labelledBy="exit-title" describedBy="exit-text" onClose={onStay} className="p-4 text-center">
    <p id="exit-title" className="text-[15px] font-bold">Are you sure you want to exit?</p>
    <p id="exit-text" className="mt-1 text-[12px] text-gray-500">Your order isn&apos;t placed yet. Your items will stay in your cart.</p>
    <div className="mt-3.5 flex gap-2.5">
      <button type="button" onClick={onExit} className="h-9 flex-1 rounded-lg border border-gray-300 text-[12.5px] font-bold hover:bg-gray-50">Yes, Exit</button>
      <button type="button" autoFocus onClick={onStay} className="h-9 flex-1 rounded-lg bg-[#38B6F1] text-[12.5px] font-bold text-black hover:bg-[#25a8e6]">Continue Checkout</button>
    </div>
  </Sheet>
);

const CheckoutModal = ({ onClose, confirmingExit, onStay, onExit, trapFocus, busy, loading, error, onRetry, items, user, summary, delivery, offers, payments, onLogout, children }) => {
  const [openSheet, setOpenSheet] = useState(""); // "order" | "address" | "coupons"
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (!closing) return undefined;
    // Let the panel slide down before it is removed.
    const timer = setTimeout(() => { setOpenSheet(""); setClosing(false); }, SHEET_OUT_MS);
    return () => clearTimeout(timer);
  }, [closing]);
  const sheet = items.length ? openSheet : "";
  const closeSheet = () => setClosing(true);
  const close = () => (sheet ? closeSheet() : onClose());
  const covered = confirmingExit || sheet ? "" : undefined;

  // Runs before scrolling is locked, while the scrollbar can still be measured.
  useEffect(() => {
    const previous = document.body.style.paddingRight;
    const bar = window.innerWidth - document.documentElement.clientWidth;
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
    return () => { document.body.style.paddingRight = previous; };
  }, []);
  const modalRef = useModalFocus(trapFocus, close);
  // Keep the page behind still, also while Razorpay's own popup has the focus.
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [trapFocus]);
  const shipConfig = useShippingConfig();
  const [sale, setSale] = useState("");
  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/api/offers/public`)
      .then(({ data }) => {
        const live = (Array.isArray(data) ? data : []).find((o) => o.title && new Date(o.startDate) <= new Date());
        if (alive && live) setSale(`${live.title} is Live`);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const strip = sale || (shipConfig && (shipConfig.base <= 0 || shipConfig.freeAbove <= 0
    ? "Free Shipping on all orders"
    : `Free Shipping on orders above ${inr(shipConfig.freeAbove)}`));

  const mobile = String(user?.mobile || "").replace(/\D/g, "").slice(-10);
  const cartIds = items.map((p) => String(p.productId));
  const coupons = useCartOffers([...new Set(cartIds)].sort().join(","), true, user?._id);
  const availableCoupons = coupons.filter((o) => !offers.applied.includes(o.couponCode));

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" style={{ fontFamily: "Inter, 'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <style>{`@keyframes coFade{from{opacity:0}}@keyframes coPop{from{opacity:0;transform:translateY(24px) scale(.98)}}@keyframes coUp{from{transform:translateY(100%)}}@keyframes coDown{to{transform:translateY(100%)}}@keyframes coFadeOut{to{opacity:0}}@media (prefers-reduced-motion:reduce){.co-anim{animation:none!important}}`}</style>
      <div aria-hidden onClick={close} className="co-anim absolute inset-0 bg-black/55 backdrop-blur-[2px]" style={{ animation: "coFade .25s ease-out" }} />
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Checkout"
        tabIndex={-1}
        className="co-anim relative flex w-full max-w-[400px] max-h-[88dvh] flex-col overflow-hidden rounded-2xl bg-[#F7F7F8] text-gray-900 shadow-2xl outline-none"
        style={{ animation: "coPop .32s cubic-bezier(.32,.72,0,1)" }}
      >
        <header inert={covered} className="shrink-0">
          <div className="flex h-11 items-center gap-0.5 bg-white pl-1 pr-3">
            <button type="button" onClick={onClose} aria-label="Close checkout" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-gray-100"><Icon d={D.back} size={18} width={2.2} /></button>
            <img src={Logo} alt="Raphaaa" className="h-5 w-auto" />
            <span className="ml-auto flex items-center gap-1.5 text-[12px] text-slate-500">100% Secured Payment <Icon d={D.lock} size={13} /></span>
          </div>
          {strip && <p className="bg-linear-to-r from-[#0369A1] to-[#4F46E5] px-3 py-1 text-center text-[12px] font-medium text-white">{strip}</p>}
        </header>

        {!items.length ? (
          <div className="flex flex-col items-center gap-3 px-6 py-20 text-center">
            {busy || loading ? <Spinner className="h-9 w-9 border-4 text-[#38B6F1]" /> : (
              <>
                <p className="text-[13px] font-bold">Your cart is empty</p>
                <p className="text-[12px] text-gray-500">{error || "Add some products before checking out."}</p>
                <Link to="/collections/all" className="mt-1 flex h-11 items-center rounded-lg bg-[#38B6F1] px-6 text-[12.5px] font-bold text-black">Continue Shopping</Link>
              </>
            )}
          </div>
        ) : (
          <div inert={covered} className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-4 ${noScrollbar}`}>
            <Title>Delivery details</Title>
            <OrderSummary quantity={summary.quantity} total={summary.total} onOpen={() => setOpenSheet("order")} />
            <Delivery {...delivery} onChange={() => setOpenSheet("address")} />

            <Title>Offers &amp; rewards</Title>
            <Offers available={availableCoupons} {...offers} onViewAll={() => setOpenSheet("coupons")} />
            <BestSellers cartIds={cartIds} userId={user?._id} disabled={busy || loading} />

            <Title>Payment options</Title>
            {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}{onRetry && <button type="button" onClick={onRetry} className="ml-2 font-bold underline">Try again</button>}</p>}
            <Payments busy={busy} failed={Boolean(error)} {...payments} />

            <div className={`${card} mt-3 flex items-center gap-2 px-3 py-2 text-[12px]`}>
              <Icon d={D.user} className="text-gray-600" />
              <span className="flex-1 min-w-0 truncate">Logged in using {(mobile && `+91 ${mobile}`) || user?.email || user?.name}</span>
              <button type="button" disabled={busy} onClick={onLogout} className="font-bold hover:underline disabled:opacity-40">Logout</button>
            </div>

            <div className="mt-3 flex justify-center gap-4 text-[11px] font-medium text-slate-500">
              {["Secured Payments", "Payments by Razorpay"].map((t) => <span key={t} className="flex items-center gap-1.5"><Icon d={D.shield} size={14} />{t}</span>)}
            </div>
            <p className="mt-1.5 text-center text-[11px] text-gray-600">
              By proceeding, I agree to the <a href="/privacy-policy" target="_blank" rel="noreferrer" className="underline text-gray-900">Privacy Policy</a> and <a href="/terms" target="_blank" rel="noreferrer" className="underline text-gray-900">T&amp;C</a>
            </p>
          </div>
        )}
        {sheet === "order" && <OrderDetails items={items} disabled={busy || loading} {...summary} closing={closing} onClose={closeSheet} />}
        {sheet === "address" && (
          <AddressSheet
            addresses={delivery.addresses}
            selectedIndex={delivery.selectedIndex}
            fallbackName={delivery.fallbackName}
            onSelect={delivery.onSelect}
            onAdd={delivery.onAdd}
            closing={closing}
            onClose={closeSheet}
          />
        )}
        {sheet === "coupons" && <CouponSheet offers={availableCoupons} subtotal={offers.subtotal} closing={closing} onApply={offers.onApply} onClose={closeSheet} />}
        {confirmingExit && <ExitConfirm onStay={onStay} onExit={onExit} />}
        {children}
      </div>
    </div>
  );
};

export default CheckoutModal;
