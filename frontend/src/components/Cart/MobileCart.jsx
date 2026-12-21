import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import { removeFromCart, updateCartItemQuantity, addToCart } from "../../redux/slices/cartSlice";
import { cachedGet } from "../../utils/httpCache";
import { getPendingCoupons, addPendingCoupon, removePendingCoupon } from "../../utils/pendingCoupons";
import DeliveryLocationSheet, { AddAddressPage, readSavedLocation, saveLocation, addressToLoc } from "../Common/DeliveryLocationSheet";

/* Mobile / tablet shopping bag (Myntra-style). Desktop keeps CartContents. */

const API = import.meta.env.VITE_BACKEND_URL;
const SFL_KEY = "saveForLater";
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const keyOf = (p) => `${p?.productId || ""}__${p?.size || ""}__${p?.color || ""}`;
const authHeaders = () => {
  const t = localStorage.getItem("userToken");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

const findVariant = (meta, color) => {
  const c = String(color || "").toLowerCase();
  return (meta?.colorVariants || []).find(
    (cv) => String(cv?.color || "").toLowerCase() === c || String(cv?.colorName || "").toLowerCase() === c
  ) || (meta?.colorVariants || [])[0];
};
const sizeOptions = (meta, color) => {
  const cv = findVariant(meta, color);
  if (cv?.sizes?.length) return cv.sizes.map((s) => ({ size: s.size, stock: Number(s.countInStock || 0), sku: s.sku }));
  if (Array.isArray(meta?.variants) && meta.variants.length) {
    return meta.variants
      .filter((v) => !color || String(v.color || "").toLowerCase() === String(color).toLowerCase())
      .map((v) => ({ size: v.size, stock: Number(v.countInStock || 0), sku: v.sku }));
  }
  return (meta?.sizes || []).map((s) => ({ size: s, stock: Number(meta?.countInStock || 0) }));
};

const offerSaving = (offer, subtotal) => {
  if (!subtotal || offer.scope === "shipping") return 0;
  if (offer.minCartSubtotal && subtotal < offer.minCartSubtotal) return 0;
  let s = offer.benefitType === "flat" ? Number(offer.amount) || 0 : (subtotal * (Number(offer.percent) || 0)) / 100;
  if (offer.maxDiscount != null) s = Math.min(s, Number(offer.maxDiscount));
  return Math.max(0, Math.min(subtotal, Math.round(s)));
};

const Chevron = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
);

const MobileCart = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, guestId } = useSelector((s) => s.auth);
  const { cart, loading } = useSelector((s) => s.cart);
  const userId = user?._id || null;
  const products = useMemo(() => cart?.products || [], [cart]);

  /* ── product details (price/MRP/sizes/stock/returns) ── */
  const [meta, setMeta] = useState({});
  useEffect(() => {
    const ids = [...new Set(products.map((p) => String(p.productId)))].filter((id) => id && !meta[id]);
    if (!ids.length) return;
    ids.forEach((id) =>
      axios.get(`${API}/api/products/${id}`).then(({ data }) => setMeta((m) => ({ ...m, [id]: data }))).catch(() => {})
    );
  }, [products]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── selection ── */
  const [deselected, setDeselected] = useState(() => new Set());
  const isSel = (p) => !deselected.has(keyOf(p));
  const toggle = (p) => setDeselected((s) => { const n = new Set(s); n.has(keyOf(p)) ? n.delete(keyOf(p)) : n.add(keyOf(p)); return n; });
  const selected = products.filter(isSel);
  const allSelected = products.length > 0 && selected.length === products.length;
  const toggleAll = () => setDeselected(allSelected ? new Set(products.map(keyOf)) : new Set());

  const priceOf = (p) => {
    const m = meta[String(p.productId)] || {};
    const price = Number(m.displayPrice ?? m.discountPrice ?? p.discountPrice ?? p.price ?? 0) || Number(p.price || 0);
    const mrp = Math.max(Number(m.price ?? p.price ?? 0), price);
    return { price, mrp };
  };
  const totals = selected.reduce(
    (t, p) => { const { price, mrp } = priceOf(p); t.mrp += mrp * p.quantity; t.price += price * p.quantity; t.qty += p.quantity; return t; },
    { mrp: 0, price: 0, qty: 0 }
  );
  const totalQtyAll = products.reduce((n, p) => n + Number(p.quantity || 0), 0);

  /* ── delivery location ── */
  const [savedAddrs, setSavedAddrs] = useState([]);
  const [loc, setLoc] = useState(readSavedLocation);
  const [locSheet, setLocSheet] = useState(false);
  const [addPage, setAddPage] = useState(false);
  useEffect(() => {
    if (!user || !localStorage.getItem("userToken")) { setSavedAddrs([]); return; }
    axios.get(`${API}/api/user/addresses`, { headers: authHeaders() })
      .then(({ data }) => setSavedAddrs(Array.isArray(data) ? data : data?.addresses || []))
      .catch(() => {});
  }, [user]);
  const defaultLoc = useMemo(() => addressToLoc(savedAddrs.find((a) => a.isDefault) || savedAddrs[0]), [savedAddrs]);
  const activeLoc = loc || defaultLoc;
  const pickLoc = (l) => { setLoc(l); saveLocation(l); setLocSheet(false); };

  const [eta, setEta] = useState(null);
  useEffect(() => {
    setEta(null);
    const pin = activeLoc?.pin;
    if (!/^\d{6}$/.test(pin || "")) return undefined;
    let alive = true;
    cachedGet(`delivery-eta:${pin}`, () => axios.get(`${API}/api/products/delivery/check?pincode=${pin}`).then((r) => r.data), 10 * 60_000)
      .then((d) => {
        if (!alive || !d) return;
        if (!d.isDeliverable) { setEta({ notDeliverable: true }); return; }
        const dt = new Date(d.deliveryDate);
        if (isNaN(dt)) return;
        const later = new Date(dt.getTime() + 2 * 86400000);
        const f = (x) => x.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
        setEta({ text: `${f(dt)} - ${f(later)}` });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [activeLoc?.pin]);

  /* ── offers ── */
  const [coupons, setCoupons] = useState([]);
  const [applied, setApplied] = useState(getPendingCoupons);
  const [offersOpen, setOffersOpen] = useState(true);
  const idsKey = [...new Set(products.map((p) => String(p.productId)))].sort().join(",");
  useEffect(() => {
    if (!idsKey) { setCoupons([]); return; }
    Promise.all(
      idsKey.split(",").map((id) =>
        axios.get(`${API}/api/offers/for-product/${id}`, { headers: authHeaders() }).then((r) => r.data).catch(() => [])
      )
    ).then((lists) => {
      const map = new Map();
      const now = Date.now();
      lists.flat().forEach((o) => {
        if (!o?.couponCode || map.has(o.couponCode)) return;
        if (o.endDate && new Date(o.endDate).getTime() < now) return; // expired
        map.set(o.couponCode, o);
      });
      setCoupons([...map.values()]);
    });
  }, [idsKey]);
  const couponRows = coupons.map((c) => ({ ...c, saving: offerSaving(c, totals.price) }));
  const bestSave = couponRows.reduce((m, c) => Math.max(m, c.saving), 0);
  const appliedSaving = couponRows.filter((c) => applied.includes(c.couponCode)).reduce((m, c) => Math.max(m, c.saving), 0);
  const toggleCoupon = (c) => {
    if (applied.includes(c.couponCode)) { setApplied(removePendingCoupon(c.couponCode)); toast.success(`Removed ${c.couponCode}`); }
    else { setApplied(addPendingCoupon(c.couponCode)); toast.success(`${c.couponCode} applied — final discount at checkout`); }
  };

  /* ── shipping ── */
  const [ship, setShip] = useState({ base: 99, free: 999 });
  useEffect(() => {
    axios.get(`${API}/api/shipping-config`).then(({ data }) => data && setShip({ base: Number(data.baseShippingFee ?? 99), free: Number(data.freeShippingThreshold ?? 999) })).catch(() => {});
  }, []);
  const shippingFee = totals.price >= ship.free || totals.price === 0 ? 0 : ship.base;
  const grandTotal = Math.max(0, totals.price - appliedSaving + shippingFee);
  const youSave = totals.mrp - totals.price + appliedSaving;

  /* ── size / quantity picker sheet ── */
  const [picker, setPicker] = useState(null); // { type: "size"|"qty"|"add", item, opts, product }
  const [pickSize, setPickSize] = useState("");
  useEffect(() => {
    if (!picker) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [picker]);
  const addRecommended = async (r) => {
    try {
      const m = meta[String(r.productId)] || (await axios.get(`${API}/api/products/${r.productId}`)).data;
      setMeta((x) => ({ ...x, [String(r.productId)]: m }));
      const color = m?.colorVariants?.[0]?.colorName || m?.colorVariants?.[0]?.color || m?.colors?.[0] || "";
      const opts = sizeOptions(m, m?.colorVariants?.[0]?.color || color).filter((o) => o.size);
      if (opts.length <= 1) {
        const o = opts[0];
        if (o && o.stock <= 0) { toast.error("This product is out of stock"); return; }
        await dispatch(addToCart({ productId: r.productId, quantity: 1, size: o?.size, color, sku: o?.sku, userId, guestId }));
        toast.success("Added to bag");
        return;
      }
      setPickSize("");
      setPicker({ type: "add", product: m, color, opts });
    } catch {
      toast.error("Couldn't add this product. Try again.");
    }
  };

  /* ── item actions ── */
  const remove = (p) => dispatch(removeFromCart({ productId: p.productId, guestId, userId, size: p.size, color: p.color }));
  const setQty = (p, q) => dispatch(updateCartItemQuantity({ productId: p.productId, quantity: q, guestId, userId, size: p.size, color: p.color }));
  const changeSize = async (p, size) => {
    if (size === p.size) return;
    const opt = sizeOptions(meta[String(p.productId)], p.color).find((o) => o.size === size);
    await dispatch(removeFromCart({ productId: p.productId, guestId, userId, size: p.size, color: p.color }));
    await dispatch(addToCart({ productId: p.productId, quantity: Math.min(p.quantity, opt?.stock || p.quantity), size, color: p.color, sku: opt?.sku, userId, guestId }));
    toast.success(`Size changed to ${size}`);
  };
  /* Remove confirmation popup: { items: [...] } */
  const [confirmRm, setConfirmRm] = useState(null);
  const [busy, setBusy] = useState(false);
  const removeSelected = () => { if (selected.length) setConfirmRm({ items: selected, bulk: true }); };
  const askRemove = (p) => setConfirmRm({ items: [p] });
  const doRemove = async (items) => {
    setBusy(true);
    await Promise.all(items.map((p) => remove(p)));
    setBusy(false);
    setConfirmRm(null);
    toast.success(items.length > 1 ? `${items.length} items removed` : "Item removed from bag");
  };
  const moveToWishlist = async (items) => {
    if (!items.length) return;
    if (!user) { toast.warning("Please log in to use your wishlist"); navigate(`/login?redirect=/cart`); return; }
    setBusy(true);
    await Promise.all(items.map((p) => axios.post(`${API}/api/wishlist/add/${p.productId}`, {}, { headers: authHeaders() }).catch(() => null)));
    await Promise.all(items.map((p) => remove(p)));
    setBusy(false);
    setConfirmRm(null);
    window.dispatchEvent(new Event("wishlist-updated"));
    toast.success("Moved to wishlist");
  };
  const moveSelectedToWishlist = () => moveToWishlist(selected);

  const placeOrder = async () => {
    if (!selected.length) { toast.error("Select at least one item to place the order"); return; }
    const unselected = products.filter((p) => !isSel(p));
    if (unselected.length) {
      // Only the selected items go to checkout; the rest are kept in "Saved for later".
      let saved = [];
      try { saved = JSON.parse(localStorage.getItem(SFL_KEY) || "[]"); } catch { saved = []; }
      unselected.forEach((p) => {
        saved = saved.filter((s) => !(s.productId === p.productId && s.size === p.size && s.color === p.color));
        saved.push({ ...p, savedAt: Date.now() });
      });
      await Promise.all(unselected.map((p) => remove(p)));
      localStorage.setItem(SFL_KEY, JSON.stringify(saved));
      toast.info(`${unselected.length} unselected item${unselected.length > 1 ? "s" : ""} moved to Saved for later`);
    }
    navigate("/checkout");
  };

  /* ── fixed header height (spacer) ── */
  const headerRef = useRef(null);
  const [headerH, setHeaderH] = useState(56);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setHeaderH(el.offsetHeight));
    ro.observe(el);
    setHeaderH(el.offsetHeight);
    return () => ro.disconnect();
  });

  /* ── tabs (scroll spy) ── */
  const [tab, setTab] = useState("items");
  const refs = { items: useRef(null), offers: useRef(null), price: useRef(null) };
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setTab(e.target.dataset.tab)),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    Object.values(refs).forEach((r) => r.current && io.observe(r.current));
    return () => io.disconnect();
  }, [products.length, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (k) => { setTab(k); refs[k].current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  /* ── recommendations ── */
  const [recs, setRecs] = useState([]);
  useEffect(() => {
    cachedGet("best-sellers", () => axios.get(`${API}/api/products/best-seller`).then((r) => r.data), 5 * 60_000)
      .then((d) => Array.isArray(d) && setRecs(d)).catch(() => {});
  }, []);
  const inCartIds = new Set(products.map((p) => String(p.productId)));
  const recCards = recs.filter((r) => r.productId && !inCartIds.has(String(r.productId)) && r.isPublished !== false).slice(0, 10);

  const sel = activeLoc?.addr;
  const selName = sel ? [sel.firstName, sel.lastName].filter(Boolean).join(" ") : "";
  const header = (
    <>
    <div ref={headerRef} className="fixed top-0 inset-x-0 z-30 bg-white shadow-[0_1px_0_#EEE]">
      <div className="flex items-center gap-3 h-14 px-2">
        <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))} aria-label="Back" className="w-10 h-10 flex items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="text-[17px] font-semibold tracking-[0.06em] text-[#17181A]">SHOPPING BAG</h1>
      </div>
      {products.length > 0 && (
        <>
          <button type="button" onClick={() => setLocSheet(true)} className="w-full flex items-center gap-3 px-4 py-2.5 border-t border-gray-100 text-left bg-white">
            <svg className="shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#17181A" strokeWidth="1.8"><path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>
            <span className="flex-1 min-w-0">
              {activeLoc ? (
                <>
                  <span className="block text-[14.5px] text-[#17181A] truncate">Deliver to: <b>{selName || (sel ? sel.city : activeLoc.label.split(" - ")[0]) || "You"}</b>, <b>{activeLoc.pin}</b></span>
                  <span className="block text-[13px] text-[#5E605F] truncate">
                    {sel ? [sel.address, sel.landmark].filter(Boolean).join(", ") || [sel.city, sel.state].filter(Boolean).join(", ") : activeLoc.label || "Selected pincode"}
                  </span>
                </>
              ) : (
                <span className="block text-[14.5px] text-[#5E605F]">Enter pincode for delivery details</span>
              )}
            </span>
            <span className="shrink-0 text-[15px] font-bold text-sky-600">{activeLoc ? "Change" : "Enter"}</span>
          </button>
        </>
      )}
    </div>
    <div style={{ height: headerH }} aria-hidden />
    </>
  );

  if (loading && !products.length) {
    return (
      <div className="min-h-screen bg-[#F5F5F6]">
        {header}
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <div className="w-9 h-9 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-[#5D6275]">Loading your bag…</p>
        </div>
      </div>
    );
  }

  if (!products.length) {
    return (
      <div className="min-h-screen bg-[#F5F5F6]">
        {header}
        <div className="flex flex-col items-center justify-center h-[65vh] text-center px-6 gap-3">
          <img src="/trolley.gif" alt="" className="w-28 h-28 opacity-80" />
          <h3 className="text-[17px] font-bold text-[#17181A]">Hey, it feels so light!</h3>
          <p className="text-[14px] text-[#5E605F]">There is nothing in your bag. Let's add some items.</p>
          <Link to="/wishlist" className="mt-2 h-11 px-6 rounded-xl border border-sky-500 text-sky-700 font-bold text-[14px] flex items-center">Add items from wishlist</Link>
          <Link to="/collections/all" className="text-[14px] font-semibold text-[#17181A] underline underline-offset-4">Continue shopping</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5F6] pb-36" style={{ fontFamily: "'Plus Jakarta Sans', Inter, sans-serif" }}>
      {header}

      {/* ── Items ── */}
      <section ref={refs.items} data-tab="items" className="scroll-mt-40 px-4 pt-5">
        <h2 className="text-[19px] font-bold text-[#3E4152]">Your Bag</h2>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={toggleAll} className="flex items-center gap-2.5 text-[14.5px] font-semibold text-[#17181A]">
            <span className={`w-5 h-5 rounded flex items-center justify-center ${allSelected ? "bg-sky-600" : "border-2 border-gray-400 bg-white"}`}>
              {allSelected && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
            </span>
            {selected.length}/{products.length} Items Selected <span className="text-sky-700">({inr(totals.price)})</span>
          </button>
          <span className="flex-1" />
          <button type="button" onClick={removeSelected} aria-label="Remove selected" className="w-9 h-9 flex items-center justify-center text-[#17181A]">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          </button>
          <button type="button" onClick={moveSelectedToWishlist} aria-label="Move selected to wishlist" className="w-9 h-9 flex items-center justify-center text-[#17181A]">
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M13.5 19.2c-.6.4-1.1.8-1.5 1.1 0 0-7.5-4.6-9.4-9.1C1.2 7.7 3.4 4.3 6.9 4.3c2 0 3.5 1.1 5.1 3 1.6-1.9 3.1-3 5.1-3 3.2 0 5.3 2.8 4.6 6" /><path d="M18.5 14v6M15.5 17h6" /></svg>
          </button>
        </div>

        <div className="mt-3 space-y-3">
          {products.map((p) => {
            const m = meta[String(p.productId)] || {};
            const { price, mrp } = priceOf(p);
            const off = Math.max(0, mrp - price);
            const opts = sizeOptions(m, p.color);
            const cur = opts.find((o) => o.size === p.size);
            const stock = cur ? cur.stock : Number(m.countInStock || 10);
            const maxQ = Math.max(Number(p.quantity), Math.min(10, stock || 10, 10 - (totalQtyAll - Number(p.quantity))));
            const ret = m?.returnPolicy;
            const checked = isSel(p);
            return (
              <div key={keyOf(p)} className="relative bg-white rounded-2xl p-3 flex gap-3 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
                <div className="relative shrink-0 w-[96px] h-[124px] rounded-xl overflow-hidden bg-[#F1F2F4]">
                  <Link to={`/product/${String(p.name || "").toLowerCase().replace(/\s+/g, "-")}/p/${p.productId}`}>
                    <img src={p.image} alt={p.name} className="w-full h-full object-cover object-top" />
                  </Link>
                  <button type="button" onClick={() => toggle(p)} aria-label={checked ? "Deselect" : "Select"} className={`absolute top-1.5 left-1.5 w-5 h-5 rounded flex items-center justify-center ${checked ? "bg-sky-600" : "bg-white border-2 border-gray-400"}`}>
                    {checked && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                  </button>
                </div>
                <div className="flex-1 min-w-0 pr-6">
                  <Link to={`/product/${String(p.name || "").toLowerCase().replace(/\s+/g, "-")}/p/${p.productId}`} className="block text-[15px] font-bold text-[#17181A] truncate active:text-[#0284C7]">{p.name}</Link>
                  <p className="text-[13px] text-[#5E605F] truncate">{m.brand || "Raphaaa"}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" onClick={() => opts.length > 1 && setPicker({ type: "size", item: p, opts })} className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-gray-300 text-[13px] font-semibold text-[#17181A]">
                      Size: {p.size || "-"} <Chevron />
                    </button>
                    <button type="button" onClick={() => setPicker({ type: "qty", item: p, maxQ })} className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-gray-300 text-[13px] font-semibold text-[#17181A]">
                      Qty: {p.quantity} <Chevron />
                    </button>
                  </div>
                  <p className="mt-2 flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-[16px] font-bold text-[#17181A]">{inr(price)}</span>
                    {off > 0 && <span className="text-[13px] text-[#94969F] line-through">{inr(mrp)}</span>}
                    {off > 0 && <span className="text-[13px] font-semibold text-[#F57C3A]">{inr(off)} Off</span>}
                  </p>
                  {eta?.text && (
                    <p className="mt-2 flex items-center gap-1.5 text-[13px] text-[#3E4152]">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4h13v11H1zM14 8h4.5L22 11.5V15h-8" /><circle cx="5.5" cy="17.5" r="2" /><circle cx="17.5" cy="17.5" r="2" /></svg>
                      Delivery between <b className="font-semibold">{eta.text}</b>
                    </p>
                  )}
                  {eta?.notDeliverable && <p className="mt-1 text-[13px] font-semibold text-[#E11B22]">Not deliverable to {activeLoc?.pin}</p>}
                </div>
                <button type="button" onClick={() => askRemove(p)} aria-label="Remove item" className="absolute top-2 right-2 w-8 h-8 flex items-center justify-center text-[#17181A]">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </div>
            );
          })}
        </div>

        <Link to="/wishlist" className="mt-4 flex items-center gap-3 bg-white rounded-2xl px-4 h-14 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
          <span className="flex-1 text-[15.5px] font-bold text-[#17181A]">Add More From Wishlist</span>
          <span className="text-[20px] text-[#17181A]">›</span>
        </Link>
      </section>

      {/* ── You may also like ── */}
      {recCards.length > 0 && (
        <section className="pt-6">
          <h2 className="px-4 text-[18px] font-bold text-[#3E4152]">You May Also Like</h2>
          <div className="mt-3 flex gap-3 overflow-x-auto px-4 pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {recCards.map((r) => {
              const pr = Number(r.discountPrice) > 0 && Number(r.discountPrice) < Number(r.price) ? Number(r.discountPrice) : Number(r.price);
              const pct = Number(r.price) > pr ? Math.round((1 - pr / Number(r.price)) * 100) : 0;
              return (
                <Link key={r.productId} to={`/product/${String(r.name || "").toLowerCase().replace(/\s+/g, "-")}/p/${r.productId}`} className="snap-start shrink-0 w-[30vw] max-w-[140px] bg-white rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
                  <img src={r.image} alt={r.name} loading="lazy" className="w-full aspect-[3/4] object-cover object-top bg-[#F1F2F4]" />
                  <div className="p-2">
                    <p className="text-[11.5px] font-bold text-[#17181A] truncate">{r.name}</p>
                    <p className="text-[11.5px]"><b>{inr(pr)}</b>{pct > 0 && <span className="ml-1 text-[#F57C3A] font-semibold">{pct}%</span>}</p>
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); addRecommended(r); }}
                      className="mt-1.5 w-full h-7 rounded-md border border-sky-500 text-sky-700 text-[11.5px] font-bold active:bg-sky-50"
                    >
                      + Add
                    </button>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Coupons ── */}
      {couponRows.length > 0 && (
      <section ref={refs.offers} data-tab="offers" className="scroll-mt-40 px-4 pt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-[#3E4152]">Coupons</h2>
        </div>
        <div className="mt-3 bg-white rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.05)] overflow-hidden">
          <button type="button" onClick={() => setOffersOpen((v) => !v)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left bg-linear-to-r from-white via-white to-amber-50">
            <span className="w-9 h-9 rounded-full bg-linear-to-br from-amber-300 to-amber-500 text-white font-bold flex items-center justify-center shadow-inner">₹</span>
            <span className="flex-1">
              <span className="block text-[16px] font-bold text-[#16A34A]">{bestSave > 0 ? `Save upto ${inr(bestSave)}` : "Offers for you"}</span>
              <span className="block text-[13px] text-[#5E605F]">{couponRows.length} Coupon{couponRows.length !== 1 ? "s" : ""} Available</span>
            </span>
            <span className={`transition-transform ${offersOpen ? "rotate-180" : ""}`}><Chevron /></span>
          </button>
          {offersOpen && (
            <div className="divide-y divide-gray-100">
              {couponRows.map((c) => {
                const on = applied.includes(c.couponCode);
                return (
                  <div key={c.couponCode} className="flex items-center gap-3 px-4 py-3.5">
                    <svg className="shrink-0 text-indigo-500" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" opacity=".85" /><circle cx="7.5" cy="7.5" r="1.5" fill="#fff" /></svg>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-bold text-[#17181A]">{c.couponCode}</p>
                      {c.saving > 0 && <p className="text-[13px] font-semibold text-[#5E605F]">Extra {inr(c.saving)} OFF</p>}
                      <p className="text-[12.5px] text-[#707072]">{c.title}{c.minCartSubtotal ? ` · min ${inr(c.minCartSubtotal)}` : ""}{c.newUserOnly ? " · first order only" : ""}</p>
                    </div>
                    <button type="button" onClick={() => toggleCoupon(c)} className={`shrink-0 h-10 px-5 rounded-xl border text-[14px] font-bold ${on ? "border-[#16A34A] text-[#16A34A] bg-green-50" : "border-gray-300 text-[#17181A] bg-white"}`}>
                      {on ? "Applied ✓" : "Apply"}
                    </button>
                  </div>
                );
              })}
              {!couponRows.length && <p className="px-4 py-3 text-[13px] text-[#707072]">No coupons available right now.</p>}
            </div>
          )}
        </div>
      </section>

      )}

      {/* ── Price details ── */}
      <section ref={refs.price} data-tab="price" className="scroll-mt-40 px-4 pt-6">
        <h2 className="text-[18px] font-bold text-[#3E4152]">Price Details</h2>
        <div className="mt-3 bg-white rounded-2xl p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)] text-[15px] text-[#17181A] space-y-2.5">
          <div className="flex justify-between"><span>Total MRP</span><span>{inr(totals.mrp)}</span></div>
          {totals.mrp > totals.price && (
            <div className="flex justify-between"><span>Discount on MRP</span><span className="text-[#16A34A]">- {inr(totals.mrp - totals.price)}</span></div>
          )}
          {appliedSaving > 0 && (
            <div className="flex justify-between"><span>Coupon Discount <span className="text-[12px] text-[#707072]">(est.)</span></span><span className="text-[#16A34A]">- {inr(appliedSaving)}</span></div>
          )}
          <div className="flex justify-between">
            <span>Shipping Fee {shippingFee > 0 && <span className="text-[12px] text-[#707072]">· free above {inr(ship.free)}</span>}</span>
            <span>{shippingFee > 0 ? inr(shippingFee) : <span className="text-[#16A34A] font-semibold">FREE</span>}</span>
          </div>
          <div className="border-t border-dashed border-gray-300 pt-3 flex justify-between text-[17px] font-bold">
            <span>Total Amount</span><span>{inr(grandTotal)}</span>
          </div>
          {youSave > 0 && (
            <div className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-green-100 to-lime-100 border border-green-200 py-2.5 text-[14.5px] text-[#17181A]">
              <span className="w-6 h-6 rounded-full bg-[#16A34A] text-white text-[12px] font-bold flex items-center justify-center">%</span>
              You're saving <b className="underline decoration-[#16A34A] decoration-2 underline-offset-4">{inr(youSave)}</b> on this order
            </div>
          )}
        </div>

      </section>

      {/* ── Bottom bar ── */}
      {!confirmRm && <div className="fixed inset-x-0 bottom-0 z-40 bg-white shadow-[0_-4px_14px_rgba(0,0,0,0.06)]" style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}>
        <p className="py-2 text-center text-[14px] font-semibold text-[#17181A] bg-linear-to-r from-sky-50 via-indigo-50 to-sky-50">
          {selected.length} Item{selected.length !== 1 ? "s" : ""} selected for order
        </p>
        <div className="px-4 pt-2">
          <button
            type="button"
            onClick={placeOrder}
            disabled={!selected.length}
            className="w-full h-12 rounded-xl font-bold text-[16px] text-white bg-linear-to-r from-[#0284C7] to-[#4F46E5] shadow-md shadow-indigo-200 disabled:from-gray-300 disabled:to-gray-300 disabled:shadow-none"
          >
            Continue
          </button>
        </div>
      </div>}

      {confirmRm && createPortal(
        <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label="Remove item">
          <style>{"@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
          <div className="absolute inset-0 bg-black/40" onClick={() => !busy && setConfirmRm(null)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-5 pt-5" style={{ animation: "sheetUp .25s ease-out", paddingBottom: "max(18px, env(safe-area-inset-bottom))" }}>
            {!confirmRm.bulk && confirmRm.items.length === 1 ? (
              <div className="flex items-start gap-3">
                <img src={confirmRm.items[0].image} alt="" className="w-16 h-20 rounded-lg object-cover object-top bg-[#F1F2F4] shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[16px] font-bold text-[#17181A]">Remove Item</p>
                  <p className="mt-0.5 text-[13.5px] text-[#5E605F] leading-snug">Are you sure you want to remove <b className="text-[#17181A]">{confirmRm.items[0].name}</b>{confirmRm.items[0].size ? ` (Size ${confirmRm.items[0].size})` : ""} from your bag?</p>
                </div>
                <button type="button" onClick={() => setConfirmRm(null)} aria-label="Close" className="w-8 h-8 -mt-1 flex items-center justify-center text-[24px] leading-none">×</button>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[16px] font-bold text-[#17181A]">Remove {confirmRm.items.length} Item{confirmRm.items.length > 1 ? "s" : ""}</p>
                  <p className="mt-0.5 text-[13.5px] text-[#5E605F]">Are you sure you want to remove {confirmRm.items.length} item{confirmRm.items.length > 1 ? "s" : ""} from your bag?</p>
                </div>
                <button type="button" onClick={() => setConfirmRm(null)} aria-label="Close" className="w-8 h-8 -mt-1 flex items-center justify-center text-[24px] leading-none">×</button>
              </div>
            )}
            <div className="mt-5 flex gap-3">
              <button type="button" disabled={busy} onClick={() => doRemove(confirmRm.items)} className="flex-1 h-12 rounded-xl border border-gray-300 text-[15px] font-bold text-[#17181A] disabled:opacity-50">
                Remove
              </button>
              <button type="button" disabled={busy} onClick={() => moveToWishlist(confirmRm.items)} className="flex-1 h-12 rounded-xl text-[15px] font-bold text-white bg-linear-to-r from-[#0284C7] to-[#4F46E5] disabled:opacity-60">
                {busy ? "Please wait…" : "Move to Wishlist"}
              </button>
            </div>
          </div>
        </div>
      , document.body)}

      {picker && (
        <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true">
          <style>{"@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
          <div className="absolute inset-0 bg-black/40" onClick={() => setPicker(null)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-5 pt-5" style={{ animation: "sheetUp .25s ease-out", paddingBottom: "max(18px, env(safe-area-inset-bottom))" }}>
            <div className="flex items-center justify-between">
              <p className="text-[17px] font-bold text-[#17181A]">{picker.type === "qty" ? "Select Quantity" : "Select Size"}</p>
              <button type="button" onClick={() => setPicker(null)} aria-label="Close" className="w-9 h-9 flex items-center justify-center text-[26px] leading-none">×</button>
            </div>
            {picker.type === "add" && <p className="mt-0.5 text-[13px] text-[#5E605F] truncate">{picker.product?.name}</p>}
            <div className="mt-4 flex flex-wrap gap-2.5">
              {picker.type === "qty"
                ? Array.from({ length: picker.maxQ }, (_, i) => i + 1).map((q) => {
                    const on = q === picker.item.quantity;
                    return (
                      <button key={q} type="button" onClick={() => { if (!on) setQty(picker.item, q); setPicker(null); }}
                        className={`w-[52px] h-[52px] rounded-full text-[15px] font-bold ${on ? "bg-sky-600 text-white" : "border border-gray-300 text-[#17181A]"}`}>{q}</button>
                    );
                  })
                : picker.opts.map((o) => {
                    const cur = picker.type === "size" ? o.size === picker.item.size : o.size === pickSize;
                    const out = o.stock <= 0 && !(picker.type === "size" && o.size === picker.item.size);
                    return (
                      <div key={o.size} className="flex flex-col items-center">
                        <button
                          type="button"
                          disabled={out}
                          onClick={() => {
                            if (picker.type === "size") { changeSize(picker.item, o.size); setPicker(null); }
                            else setPickSize(o.size);
                          }}
                          className={`relative overflow-hidden min-w-[56px] h-[56px] px-3 rounded-full text-[15px] font-bold ${out ? "border border-gray-200 text-gray-300" : cur ? "bg-sky-600 text-white" : "border border-gray-300 text-[#17181A]"}`}
                        >
                          {o.size}
                          {out && <svg aria-hidden className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100"><line x1="10" y1="90" x2="90" y2="10" stroke="#D1D5DB" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>}
                        </button>
                        {out ? <span className="mt-1 text-[10.5px] font-semibold text-[#E11B22]">Sold out</span>
                          : o.stock <= 5 ? <span className="mt-1 text-[10.5px] font-semibold text-[#F57C3A]">{o.stock} left</span> : null}
                      </div>
                    );
                  })}
            </div>
            {picker.type === "add" && (
              <button
                type="button"
                disabled={!pickSize}
                onClick={async () => {
                  const o = picker.opts.find((x) => x.size === pickSize);
                  await dispatch(addToCart({ productId: picker.product._id, quantity: 1, size: pickSize, color: picker.color, sku: o?.sku, userId, guestId }));
                  toast.success("Added to bag");
                  setPicker(null);
                }}
                className="mt-6 w-full h-12 rounded-xl font-bold text-[15px] text-white bg-[#38BDF8] disabled:bg-gray-200 disabled:text-gray-400"
              >
                {pickSize ? "Add to Bag" : "Select a size"}
              </button>
            )}
          </div>
        </div>
      )}

      <DeliveryLocationSheet
        open={locSheet}
        onClose={() => setLocSheet(false)}
        activeLoc={activeLoc}
        savedAddrs={savedAddrs}
        isLoggedIn={Boolean(user)}
        onPick={pickLoc}
        onAddNew={() => { setLocSheet(false); setAddPage(true); }}
      />
      <AddAddressPage
        open={addPage}
        onClose={() => { setAddPage(false); setLocSheet(true); }}
        onSaved={(list) => {
          if (Array.isArray(list) && list.length) {
            setSavedAddrs(list);
            const l = addressToLoc(list[list.length - 1]);
            if (l) pickLoc(l);
          }
          setAddPage(false);
        }}
      />
    </div>
  );
};

export default MobileCart;
