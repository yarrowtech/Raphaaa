import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import { SiGooglepay, SiPaytm, SiPhonepe } from "react-icons/si";
import { addToCart, fetchCart, removeFromCart, updateCartItemQuantity } from "../../redux/slices/cartSlice";
import { addPendingCoupon, getPendingCoupons, isCouponDismissed, onPendingCouponsChange, removePendingCoupon } from "../../utils/pendingCoupons";
import { displayColorName } from "../../utils/colorCatalog";
import useCartDrawer from "../../hooks/useCartDrawer";
import useCartOffers, { offerSaving } from "../../hooks/useCartOffers";
import useModalFocus from "../../hooks/useModalFocus";
import ConfettiBurst from "../Common/ConfettiBurst";

const API = import.meta.env.VITE_BACKEND_URL;
const SFL_KEY = "saveForLater";
const CELEBRATED_KEY = "celebratedCoupons";
const SLIDE_MS = 420;
const MAX_ITEMS = 10;
const MAX_COUPONS = 5;

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const same = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const keyOf = (p) => `${p?.productId || ""}__${p?.size || ""}__${p?.color || ""}`;
const productUrl = (p) =>
  `/product/${encodeURIComponent(String(p.name || "").toLowerCase().replace(/\s+/g, "-"))}/p/${p.productId}`;
const authHeaders = () => {
  const t = localStorage.getItem("userToken");
  return t ? { Authorization: `Bearer ${t}` } : {};
};
const loadSaved = () => {
  try {
    const list = JSON.parse(localStorage.getItem(SFL_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const sizeOptions = (meta, color) => {
  const variants = meta?.colorVariants || [];
  const cv = variants.find((v) => same(v?.color, color) || same(v?.colorName, color)) || variants[0];
  if (cv?.sizes?.length) return cv.sizes.map((s) => ({ size: s.size, stock: Number(s.countInStock || 0), sku: s.sku }));
  if (meta?.variants?.length) {
    return meta.variants
      .filter((v) => !color || same(v.color, color))
      .map((v) => ({ size: v.size, stock: Number(v.countInStock || 0), sku: v.sku }));
  }
  return (meta?.sizes || []).map((s) => ({ size: s, stock: Number(meta?.countInStock || 0) }));
};

const Icon = ({ children, size = 20, className = "", width = 1.8 }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
    {children}
  </svg>
);
const ChevronDown = (props) => <Icon width={2.4} {...props}><path d="M6 9l6 6 6-6" /></Icon>;
const TagIcon = () => (
  <span className="w-[30px] h-[30px] shrink-0 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
    <Icon size={17}><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><path d="M7.5 7.5h.01" /></Icon>
  </span>
);

const CouponRow = ({ coupon, onApply }) => (
  <div className="flex items-center gap-3 p-2.5">
    <TagIcon />
    <div className="flex-1 min-w-0">
      <p className="text-[13px] font-bold text-gray-900 truncate">{coupon.couponCode}</p>
      <p className="text-[11.5px] font-semibold text-emerald-600 truncate" title={coupon.title}>
        {coupon.title || `Use coupon ${coupon.couponCode}`}
      </p>
      {coupon.shortBy > 0 ? (
        <p className="text-[11px] font-semibold text-amber-700">Add {inr(coupon.shortBy)} more to use this coupon</p>
      ) : (coupon.minCartSubtotal > 0 || coupon.newUserOnly) && (
        <p className="text-[11px] text-gray-500 truncate">
          {[coupon.minCartSubtotal > 0 && `On orders above ${inr(coupon.minCartSubtotal)}`, coupon.newUserOnly && "First order only"].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
    <button
      type="button"
      onClick={onApply}
      aria-label={`Apply coupon ${coupon.couponCode}`}
      className={`shrink-0 h-[34px] px-4 rounded-lg text-[13px] font-bold transition-colors bg-[#38B6F1] text-black hover:bg-[#25a8e6] ${coupon.shortBy > 0 ? "opacity-50" : ""}`}
    >
      Apply
    </button>
  </div>
);

const AppliedCoupon = ({ code, saved, shortBy, onRemove }) => (
  <div className="flex items-center gap-2 h-9 pl-2.5 pr-1 rounded-lg bg-[#F3F4F8]">
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" className="shrink-0">
      <path fill="#14B8A0" d="M12 0l3 2.6 3.9-.6 1.1 3.8 3.6 1.7-1.1 3.8 1.5 3.7-3.4 2-.8 3.9-4 .1L13 24l-3.2-2.3-3.9.9-1.4-3.700L.7 17.500l.8-3.900L0 10l3.2-2.300L3.7 3.700l4 .1z" />
      <path d="M8 16l8-8M8.5 8.500h.01M15.5 15.500h.01" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
    <p className="min-w-0 truncate text-[13.5px]"><span className="font-semibold">{code}</span> applied</p>
    {saved > 0 ? (
      <span className="shrink-0 rounded bg-[#D5EFE8] px-2 py-0.5 text-[11px] font-bold text-[#0F9F8A]">Saved {inr(saved)}</span>
    ) : shortBy > 0 ? (
      <span className="min-w-0 truncate text-[11px] font-semibold text-amber-700">Add {inr(shortBy)} more</span>
    ) : null}
    <button type="button" onClick={onRemove} aria-label={`Remove coupon ${code}`} className="ml-auto shrink-0 w-8 h-8 flex items-center justify-center rounded-md hover:bg-gray-200">
      <Icon size={15} width={2.6}><path d="M5 5l14 14M19 5L5 19" /></Icon>
    </button>
  </div>
);

const CartDrawer = () => {
  const { isOpen, closeCart } = useCartDrawer();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, guestId } = useSelector((s) => s.auth);
  const { cart, loading } = useSelector((s) => s.cart);
  const userId = user?._id || null;
  const products = useMemo(() => cart?.products || [], [cart]);
  const totalQty = products.reduce((n, p) => n + Number(p.quantity || 0), 0);

  // Going back in history is async, so ignore a second tap while closing.
  const closing = useRef(false);
  const openedAt = useRef(0);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    closeCart();
  };

  // Runs before useModalFocus locks scrolling, while the scrollbar can still be measured.
  useEffect(() => {
    closing.current = false;
    if (!isOpen) return undefined;
    openedAt.current = Date.now();
    const previous = document.body.style.paddingRight;
    const bar = window.innerWidth - document.documentElement.clientWidth;
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
    return () => { document.body.style.paddingRight = previous; };
  }, [isOpen]);
  const modalRef = useModalFocus(isOpen, close);

  useEffect(() => {
    if (!isOpen) return;
    if (userId) dispatch(fetchCart({ userId }));
    else if (guestId) dispatch(fetchCart({ guestId }));
  }, [dispatch, isOpen, userId, guestId]);

  // Buy Now skips the drawer, so prices and coupons are also loaded at checkout.
  const active = isOpen || location.pathname === "/checkout" || Boolean(location.state?.checkoutOpen);

  /* ── live price / sizes / stock ── */
  const [meta, setMeta] = useState({});
  const idsKey = [...new Set(products.map((p) => String(p.productId || "")))].filter(Boolean).sort().join(",");
  useEffect(() => {
    if (!active || !idsKey) return;
    idsKey.split(",").forEach((id) =>
      axios.get(`${API}/api/products/${id}`).then(({ data }) => setMeta((m) => ({ ...m, [id]: data }))).catch(() => {})
    );
  }, [active, idsKey]);
  const priceOf = (p) => {
    const m = meta[String(p.productId)] || {};
    const price = Number(m.displayPrice ?? m.discountPrice ?? p.discountPrice ?? p.price ?? 0) || Number(p.price || 0);
    return { price, mrp: Math.max(Number(m.price ?? p.price ?? 0), price) };
  };
  const subtotal = products.reduce((t, p) => t + priceOf(p).price * Number(p.quantity || 0), 0);

  /* ── shipping ── */
  const [ship, setShip] = useState(null);
  useEffect(() => {
    if (!isOpen || ship) return;
    axios
      .get(`${API}/api/shipping-config`)
      .then(({ data }) => data && setShip({ base: Number(data.baseShippingFee ?? 99), free: Number(data.freeShippingThreshold ?? 999) }))
      .catch(() => {});
  }, [isOpen, ship]);
  const alwaysFree = ship && (ship.free <= 0 || ship.base <= 0);
  const shippingFee = ship && !alwaysFree && subtotal < ship.free ? ship.base : 0;

  /* ── coupons ── */
  const coupons = useCartOffers(idsKey, active, userId);
  const [applied, setApplied] = useState(getPendingCoupons);
  const [codeOpen, setCodeOpen] = useState(false);
  const [offersOpen, setOffersOpen] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [checking, setChecking] = useState(false);
  useEffect(() => onPendingCouponsChange(setApplied), []);
  const rows = coupons.map((c) => ({
    ...c,
    saving: offerSaving(c, subtotal),
    shortBy: Math.max(0, Number(c.minCartSubtotal || 0) - subtotal),
  }));
  const featured = rows.reduce((best, c) => (!best || c.saving > best.saving ? c : best), null);
  // Applied coupons get their own row, so don't repeat them in the list below.
  const listed = rows.filter((c) => !applied.includes(c.couponCode));
  const otherCodes = applied.filter((c) => !rows.some((r) => r.couponCode === c));
  const estimatedSaving = rows.filter((c) => applied.includes(c.couponCode)).reduce((m, c) => Math.max(m, c.saving), 0);

  /* Logged-in shoppers get the exact checkout price; guests (or while it loads) get an estimate. */
  const [quoted, setQuoted] = useState(null);
  const quoteKey = userId && products.length
    ? JSON.stringify([userId, products.map((p) => [p.productId, p.sku, p.size, p.color, p.quantity]), applied])
    : "";
  useEffect(() => {
    if (!isOpen || !quoteKey || !localStorage.getItem("userToken")) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      axios
        .post(
          `${API}/api/checkout/quote`,
          {
            checkoutItems: products.map(({ productId, name, image, price, quantity, size, color, sku }) => ({ productId, name, image, price, quantity, size, color, sku })),
            paymentMethod: "Razorpay",
            couponCodes: applied,
          },
          { headers: authHeaders() }
        )
        .then(({ data }) => alive && data?.quote && setQuoted({ key: quoteKey, quote: data.quote }))
        .catch(() => {});
    }, 200);
    return () => { alive = false; clearTimeout(timer); };
  }, [isOpen, quoteKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const quote = quoted?.key === quoteKey ? quoted.quote : null;
  const itemsTotal = quote ? Number(quote.subtotal) : subtotal;
  const discount = quote ? Number(quote.itemDiscountTotal || 0) + Number(quote.cartDiscount || 0) : estimatedSaving;
  const shipping = quote ? Math.max(0, Number(quote.shipping || 0) - Number(quote.shippingDiscount || 0)) : shippingFee;
  const total = Math.max(0, itemsTotal - discount);
  const discountPercent = itemsTotal > 0 ? Math.round((discount / itemsTotal) * 100) : 0;

  const applyCode = (c) => {
    if (applied.length >= MAX_COUPONS) {
      toast.error(`You can apply up to ${MAX_COUPONS} coupons`);
      return false;
    }
    addPendingCoupon(c);
    return true;
  };
  /* Confetti once per applied coupon, not every time the cart is reopened. */
  const [burst, setBurst] = useState(0);
  const appliedKey = [...applied].sort().join(",");
  const celebrateKey = isOpen && discount > 0 ? appliedKey : "";
  useEffect(() => {
    if (!appliedKey) sessionStorage.removeItem(CELEBRATED_KEY);
  }, [appliedKey]);
  useEffect(() => {
    if (!celebrateKey || sessionStorage.getItem(CELEBRATED_KEY) === celebrateKey) return undefined;
    // Let the drawer finish sliding in first.
    const timer = setTimeout(() => {
      sessionStorage.setItem(CELEBRATED_KEY, celebrateKey);
      setBurst((n) => n + 1);
    }, Math.max(0, openedAt.current + SLIDE_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [celebrateKey]);

  /* Apply the best coupon by itself once the cart qualifies, unless one is
     already applied or the shopper removed it. */
  const autoCode = (() => {
    if (!active || applied.length) return "";
    // Items in a timed sale can't be combined with coupons at checkout.
    if (products.some((p) => Number(meta[String(p.productId)]?.activeSalePrice || 0) > 0 || meta[String(p.productId)]?.activeSaleOfferId)) return "";
    const best = rows
      .filter((c) => c.saving > 0 && !c.paymentMethods?.length && !(c.newUserOnly && !userId) && !isCouponDismissed(c.couponCode))
      .sort((a, b) => b.saving - a.saving)[0];
    return best?.couponCode || "";
  })();
  useEffect(() => {
    if (autoCode) addPendingCoupon(autoCode);
  }, [autoCode]);

  const applyOffer = (c) => {
    if (c.shortBy > 0) toast.error(`Add ${inr(c.shortBy)} more to use ${c.couponCode}`);
    else applyCode(c.couponCode);
  };
  const submitCode = async (e) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c || checking) return;
    if (applied.includes(c)) { setCodeError("This coupon is already applied."); return; }
    setCodeError("");
    setChecking(true);
    try {
      const { data } = await axios.post(`${API}/api/offers/validate`, { code: c }, { headers: authHeaders() });
      if (!data?.valid) setCodeError(data?.message || "No coupon found for this code");
      else if (Number(data.minCartSubtotal || 0) > subtotal) setCodeError(`Add ${inr(data.minCartSubtotal - subtotal)} more to use this coupon`);
      else if (applyCode(c)) setCode("");
    } catch (err) {
      setCodeError(err?.response?.status === 404 ? "No coupon found for this code" : "Could not check that coupon. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  /* ── item actions ── */
  const [busy, setBusy] = useState(false);
  const run = async (action) => {
    const result = await dispatch(action);
    if (result.error) {
      toast.error(result.payload?.message || "Something went wrong. Please try again.");
      return false;
    }
    return true;
  };
  const guard = (fn) => async (...args) => {
    if (busy) return;
    setBusy(true);
    try { await fn(...args); } finally { setBusy(false); }
  };
  const lineOf = (p) => ({ productId: p.productId, size: p.size, color: p.color, userId, guestId });
  const setQty = guard((p, quantity) => run(updateCartItemQuantity({ ...lineOf(p), quantity })));
  const remove = guard((p) => run(removeFromCart(lineOf(p))));
  const changeSize = guard(async (p, opt) => {
    const quantity = Math.max(1, Math.min(p.quantity, opt.stock || p.quantity));
    const add = addToCart({ ...lineOf(p), size: opt.size, sku: opt.sku, quantity });
    if (totalQty + quantity <= MAX_ITEMS) {
      // Add the new size first so a failure never loses the item.
      if (await run(add)) await run(removeFromCart(lineOf(p)));
    } else if (await run(removeFromCart(lineOf(p)))) {
      // No room for both under the item limit: swap, and restore on failure.
      if (!(await run(add))) await run(addToCart({ ...lineOf(p), sku: p.sku, quantity: p.quantity }));
    }
  });

  /* ── items saved for later from the previous cart ── */
  const [saved, setSaved] = useState(loadSaved);
  useEffect(() => { if (isOpen) setSaved(loadSaved()); }, [isOpen]);
  const dropSaved = (item) => {
    const next = saved.filter((s) => keyOf(s) !== keyOf(item));
    setSaved(next);
    localStorage.setItem(SFL_KEY, JSON.stringify(next));
  };
  const moveToCart = guard(async (item) => {
    if (await run(addToCart({ ...lineOf(item), sku: item.sku, quantity: item.quantity || 1 }))) dropSaved(item);
  });

  const checkout = () => {
    if (location.pathname === "/checkout") close();
    else if (!user) navigate("/login?redirect=%2Fcheckout");
    else navigate("/checkout", { state: { fromCart: true } });
  };

  const card = "bg-white rounded-xl border border-gray-200/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)]";

  return (
    <>
      <div
        aria-hidden
        onClick={close}
        className={`fixed inset-0 z-[1000] bg-black/45 transition-opacity duration-400 ease-out motion-reduce:transition-none ${isOpen ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      />

      {/* Stays mounted so it can slide both ways; hidden only after sliding out. */}
      <div
        ref={modalRef}
        role="dialog"
        aria-modal={isOpen ? true : undefined}
        aria-label="Your cart"
        tabIndex={-1}
        className="fixed top-0 right-0 z-[1000] w-full max-w-[420px] h-dvh bg-[#F3F4F8] text-gray-900 flex flex-col outline-none will-change-transform motion-reduce:transition-none!"
        style={{
          transform: isOpen ? "translate3d(0,0,0)" : "translate3d(100%,0,0)",
          visibility: isOpen ? "visible" : "hidden",
          transition: `transform ${SLIDE_MS}ms cubic-bezier(0.32,0.72,0,1)${isOpen ? "" : ", visibility 0s linear ${SLIDE_MS}ms"}`,
        }}
      >
        <ConfettiBurst burst={burst} />
        <div className="shrink-0 bg-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
          <div className="flex items-center justify-between h-12 pl-3 pr-1.5">
            <h2 className="text-[16px] font-medium">Your Cart ({totalQty} {totalQty === 1 ? "item" : "items"})</h2>
            <button type="button" onClick={close} aria-label="Close cart" className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100">
              <Icon size={22} width={2.2}><path d="M5 5l14 14M19 5L5 19" /></Icon>
            </button>
          </div>
          {ship && (
            <p className="rounded-b-xl bg-[#38B6F1] px-3 py-1.5 text-center text-[14px] font-bold text-black">
              {alwaysFree ? "Free Shipping on all orders" : `Unlock Free Shipping on orders above ₹${ship.free.toLocaleString("en-IN")}`} <span aria-hidden>🚚💨</span>
            </p>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 pt-2.5 space-y-3">
          {!products.length && (loading ? (
            <div className="py-24 flex justify-center" role="status" aria-label="Loading your cart">
              <div className="w-9 h-9 border-4 border-[#38B6F1] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="py-16 px-6 flex flex-col items-center text-center gap-3">
              <img src="/trolley.gif" alt="" className="w-28 h-28 opacity-80" />
              <h3 className="text-[16px] font-bold">Your cart is empty</h3>
              <p className="text-[13px] text-gray-500">Looks like you haven't added anything yet.</p>
              <Link to="/collections/all" className="mt-1 h-11 px-6 rounded-lg bg-[#38B6F1] text-black text-[14px] font-bold flex items-center">Continue Shopping</Link>
            </div>
          ))}

          {products.map((p) => {
            const m = meta[String(p.productId)];
            const { price, mrp } = priceOf(p);
            const offPercent = mrp > price ? Math.round((1 - price / mrp) * 100) : 0;
            const opts = sizeOptions(m, p.color).filter((o) => o.size);
            const current = opts.find((o) => o.size === p.size);
            const stock = current ? current.stock : Number(m?.countInStock || 0);
            const stockLimit = stock > 0 && p.quantity >= stock;
            const cannotAdd = busy || totalQty >= MAX_ITEMS || stockLimit;
            return (
              <div key={keyOf(p)} className={`${card} p-2.5 flex gap-2.5`}>
                <Link to={productUrl(p)} className="shrink-0 w-20 h-[92px] rounded-md overflow-hidden bg-gray-100">
                  <img src={p.image} alt={p.name} className="w-full h-full object-cover object-top" />
                </Link>
                <div className="flex-1 min-w-0">
                  <Link to={productUrl(p)} className="block text-[14px] leading-snug font-semibold line-clamp-2">{p.name}</Link>
                  <div className="mt-1 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {p.color && <p className="text-[12px] leading-5 text-gray-500 truncate">{displayColorName(p.color)}</p>}
                      {offPercent > 0 && <p className="text-[15px] font-extrabold text-emerald-600">{offPercent}% OFF</p>}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[14px] leading-5 font-medium">{inr(price * p.quantity)}</p>
                      {mrp > price && <p className="text-[12px] text-gray-400 line-through">{inr(mrp * p.quantity)}</p>}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    {p.size && (
                      <div className="relative min-w-0">
                        <select
                          aria-label={`Size of ${p.name}`}
                          value={p.size}
                          disabled={busy || opts.length < 2}
                          onChange={(e) => changeSize(p, opts.find((o) => o.size === e.target.value))}
                          className="appearance-none w-full max-w-[110px] h-[30px] pl-2.5 pr-7 rounded-md border border-gray-500 bg-gray-50 text-[13px] text-gray-900 truncate disabled:opacity-100"
                        >
                          {!current && <option value={p.size}>{p.size}</option>}
                          {opts.map((o) => (
                            <option key={o.size} value={o.size} disabled={o.stock <= 0 && o.size !== p.size}>
                              {o.size}{o.stock <= 0 ? " (Sold out)" : ""}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={14} className="absolute right-2 top-2 pointer-events-none" />
                      </div>
                    )}
                    <div className="ml-auto shrink-0 flex items-center h-[30px] rounded-lg border border-gray-200 bg-gray-50 text-[13px]">
                      <button type="button" aria-label="Decrease quantity" disabled={busy || p.quantity <= 1} onClick={() => setQty(p, p.quantity - 1)} className="w-7 h-full disabled:text-gray-300">-</button>
                      <span className="w-7 text-center border-x border-gray-200" aria-live="polite">{p.quantity}</span>
                      <button type="button" aria-label="Increase quantity" disabled={cannotAdd} onClick={() => setQty(p, p.quantity + 1)} className="w-7 h-full disabled:text-gray-300">+</button>
                    </div>
                    <button type="button" aria-label={`Remove ${p.name}`} disabled={busy} onClick={() => remove(p)} className="shrink-0 w-8 h-8 flex items-center justify-center rounded-md hover:bg-gray-100 hover:text-red-600 disabled:opacity-40">
                      <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M9 2h6l1 2h4v2H4V4h4zM5.5 8h13l-1 13a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1zM9 11v8h1.5v-8zm4.5 0v8H15v-8z" /></svg>
                    </button>
                  </div>
                  {(totalQty >= MAX_ITEMS || stockLimit) && (
                    <p className="mt-1 text-right text-[11px] font-medium text-amber-700">
                      {stockLimit ? `Only ${stock} in stock` : `Max ${MAX_ITEMS} items per order`}
                    </p>
                  )}
                </div>
              </div>
            );
          })}

          {products.length > 0 && (
            <div className={`${card} overflow-hidden`}>
              {applied.length > 0 ? (
                <div className="p-2.5 space-y-2">
                  {applied.map((c) => {
                    const row = rows.find((x) => x.couponCode === c);
                    return (
                      <AppliedCoupon
                        key={c}
                        code={c}
                        saved={applied.length === 1 ? discount : row?.saving}
                        shortBy={row?.shortBy}
                        onRemove={() => removePendingCoupon(c)}
                      />
                    );
                  })}
                </div>
              ) : (
              <>
              {featured && <CouponRow coupon={featured} onApply={() => applyOffer(featured)} />}
              <button type="button" onClick={() => setCodeOpen((v) => !v)} aria-expanded={codeOpen} className="flex items-center gap-1.5 px-2.5 py-2.5 text-[12.5px] font-bold">
                Enter coupon code <ChevronDown size={13} className={`transition-transform duration-200 ${codeOpen ? "rotate-180" : ""}`} />
              </button>
              {codeOpen && (
                <form onSubmit={submitCode} className="px-2.5 pb-3">
                  <div className="flex gap-2">
                    {/* 16px text stops iOS from zooming in on focus */}
                    <input
                      value={code}
                      onChange={(e) => { setCode(e.target.value); setCodeError(""); }}
                      aria-label="Coupon code"
                      placeholder="Coupon code"
                      autoComplete="off"
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-gray-300 text-[16px] uppercase placeholder:normal-case placeholder:text-[14px] outline-none focus:border-[#38B6F1]"
                    />
                    <button type="submit" disabled={checking || !code.trim()} className="h-10 px-4 rounded-lg bg-[#38B6F1] text-black hover:bg-[#25a8e6] text-[13px] font-bold disabled:opacity-40">{checking ? "…" : "Apply"}</button>
                  </div>
                  {codeError && <p role="alert" className="mt-1.5 text-[12px] text-red-600">{codeError}</p>}
                </form>
              )}
              </>
              )}
              {listed.length > 0 && (
                <>
                  <button type="button" onClick={() => setOffersOpen((v) => !v)} aria-expanded={offersOpen} className="w-full flex items-center gap-3 p-2.5 border-t border-gray-200 text-left">
                    <span className="w-[30px] h-[30px] shrink-0 rounded-md bg-gray-200 flex items-center justify-center">
                      <Icon size={17}><path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S10.5 3 8 3a2.5 2.5 0 0 0 0 5zM12 8s1.5-5 4-5a2.5 2.5 0 0 1 0 5z" /></Icon>
                    </span>
                    <span className="flex-1">
                      <span className="block text-[13px] font-bold">View all offers</span>
                      <span className="block text-[12px] text-gray-500">Coupons</span>
                    </span>
                    <span className="min-w-[20px] h-[18px] px-1.5 rounded-full bg-black text-white text-[11px] font-bold flex items-center justify-center">{listed.length}</span>
                    <ChevronDown size={18} className={`transition-transform duration-200 ${offersOpen ? "" : "-rotate-90"}`} />
                  </button>
                  {offersOpen && (
                    <div className="border-t border-gray-200 divide-y divide-gray-100">
                      {listed.map((c) => (
                        <CouponRow key={c.couponCode} coupon={c} onApply={() => applyOffer(c)} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {saved.length > 0 && (
            <div className={`${card} p-2.5`}>
              <p className="text-[13px] font-bold">Saved for later ({saved.length})</p>
              {saved.map((item) => (
                <div key={keyOf(item)} className="mt-2.5 flex items-center gap-2.5">
                  <img src={item.image} alt="" className="w-11 h-13 shrink-0 rounded-md object-cover object-top bg-gray-100" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12.5px] font-medium truncate">{item.name}</p>
                    {item.size && <p className="text-[11.5px] text-gray-500">Size: {item.size}</p>}
                  </div>
                  <button type="button" disabled={busy} onClick={() => moveToCart(item)} className="h-8 px-2.5 rounded-md border border-gray-400 text-[12px] font-bold disabled:opacity-40">Move to cart</button>
                  <button type="button" onClick={() => dropSaved(item)} aria-label={`Remove ${item.name} from saved items`} className="w-7 h-8 text-[18px] text-gray-500">×</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {products.length > 0 && (
          <div className={`relative shrink-0 bg-white rounded-t-xl px-4 ${discount > 0 ? "pt-5" : "pt-3"} shadow-[0_-4px_14px_rgba(0,0,0,0.05)]`} style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
            {discount > 0 && (
              <div className="absolute -top-1.5 inset-x-9">
                {/* folded ribbon ends */}
                <span aria-hidden className="absolute top-0 -left-1.5 border-b-[6px] border-l-[6px] border-b-[#0B7A6B] border-l-transparent" />
                <span aria-hidden className="absolute top-0 -right-1.5 border-b-[6px] border-r-[6px] border-b-[#0B7A6B] border-r-transparent" />
                <p className="rounded-b-md bg-[#14B8A0] py-0.5 text-center text-[11.5px] font-bold text-white">{inr(discount)} Saved so far!</p>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <svg aria-hidden width="18" height="21" viewBox="0 0 18 21" className="shrink-0"><path d="M0 0h18v21l-3-2-3 2-3-2-3 2-3-2-3 2z" fill="#222" /><path d="M5.5 5h7M5.5 8h7M5.5 5H8a2.5 2.5 0 0 1 0 5.500H5.500L10 15.5" fill="none" stroke="#fff" strokeWidth="1.3" /></svg>
              <span className="flex-1 text-[15.5px] font-medium">Estimated Total</span>
              <span className="shrink-0 text-right leading-tight">
                {discount > 0 && <span className="mr-1.5 text-[14px] text-gray-400 line-through">{inr(itemsTotal)}</span>}
                <span className="text-[17px] font-semibold">{inr(total)}</span>
                {discountPercent > 0 && <span className="block text-[12px] font-bold text-emerald-600">({discountPercent}% OFF)</span>}
              </span>
            </div>
            {((otherCodes.length > 0 && !quote) || shipping > 0) && (
              <p className="mt-0.5 text-right text-[11.5px] text-gray-500">
                {[
                  otherCodes.length > 0 && !quote && "Coupon discount confirmed at checkout",
                  shipping > 0 && `+ ${inr(shipping)} shipping`,
                ].filter(Boolean).join(" · ")}
              </p>
            )}
            <button type="button" onClick={checkout} disabled={busy} className="relative mt-3 w-full h-[52px] rounded-lg bg-[#38B6F1] hover:bg-[#25a8e6] text-black text-[14px] font-bold transition-colors disabled:opacity-60">
              <span className="block pr-16">Checkout</span>
              <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 flex -space-x-1.5">
                <span className="w-7 h-7 rounded-full bg-white shadow-sm flex items-center justify-center text-[#00BAF2]"><SiPaytm size={20} /></span>
                <span className="w-7 h-7 rounded-full bg-white shadow-sm flex items-center justify-center text-[#5F259F]"><SiPhonepe size={17} /></span>
                <span className="w-7 h-7 rounded-full bg-white shadow-sm flex items-center justify-center text-[#4285F4]"><SiGooglepay size={21} /></span>
              </span>
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export default CartDrawer;
