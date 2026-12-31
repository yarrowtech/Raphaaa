import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { FaHeart, FaStar } from "react-icons/fa";
import { FiBell, FiCheck, FiHeart, FiShoppingCart, FiTrash2 } from "react-icons/fi";
import useBestsellers from "../../hooks/useBestsellers";
import { rupees } from "../../utils/orderStatus";
import { displayColorName } from "../../utils/colorCatalog";
import { displayEmail } from "../../utils/orderTimeline";
import { wishlistChoice } from "../../utils/wishlistChoice";
import AccountPageLayout from "./AccountPageLayout";
import BestsellerTag from "./BestsellerTag";

const cx = (...c) => c.filter(Boolean).join(" ");
const PRIMARY = "flex h-8 items-center justify-center gap-1.5 rounded-md bg-sky-500 px-4 text-xs font-bold text-white hover:bg-sky-600 disabled:bg-gray-100 disabled:text-gray-500";
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-3";

const API = import.meta.env.VITE_BACKEND_URL;
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("userToken")}` });
const alertKey = (id, sku) => `${id}|${String(sku || "").trim().toLowerCase()}`;

const onSale = (p) => Number(p.discountPrice) > 0 && Number(p.discountPrice) < Number(p.price);
const priceOf = (p) => Number(onSale(p) ? p.discountPrice : p.price);
const offOf = (p) => (onSale(p) ? Math.round((1 - p.discountPrice / p.price) * 100) : 0);
const SORTS = {
  recent: ["Recently Added", () => 0],
  low: ["Price: Low to High", (a, b) => priceOf(a) - priceOf(b)],
  high: ["Price: High to Low", (a, b) => priceOf(b) - priceOf(a)],
  off: ["Biggest Discount", (a, b) => offOf(b) - offOf(a)],
};

const Card = ({ item, url, bestseller, checked, onCheck, busy, notified, notifying, onRemove, onAdd, onNotify }) => {
  // The colour and size that were saved; with no saved size, the first in stock.
  const saved = wishlistChoice(item);
  const variant = saved.variant;
  const sizes = variant?.sizes || [];
  const colourName = displayColorName(variant?.colorName, variant?.color || item.colors?.[0]);
  const chosen = saved.size || sizes.find((s) => s.countInStock > 0) || sizes[0];
  const soldOut = !(Number(chosen ? chosen.countInStock : item.countInStock) > 0);
  const sku = chosen?.sku || item.skuCode || item.sku || "";
  const asked = notified.has(alertKey(item._id, sku));
  const image = variant?.images?.[0]?.url || item.images?.[0]?.url || "/placeholder.png";
  const add = () => onAdd(item, chosen && { color: variant.color || variant.colorName || "", size: chosen.size, sku: chosen.sku });

  return (
    <article className={cx("flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white", busy && "opacity-60")}>
      <div className="relative aspect-[9/10] bg-gray-100">
        <Link to={url} className="absolute inset-0"><img src={image} alt={item.name} loading="lazy" className="h-full w-full object-cover object-top" /></Link>
        <input type="checkbox" aria-label={`Select ${item.name}`} checked={checked} onChange={onCheck} className="absolute left-2 top-2 h-4 w-4 cursor-pointer accent-sky-500" />
        <button type="button" aria-label={`Remove ${item.name} from wishlist`} title="Remove" disabled={busy} onClick={onRemove} className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm text-red-600 shadow hover:text-red-700"><FaHeart /></button>
        {soldOut && <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-[10px] font-bold text-white">Out of Stock</span>}
        {!soldOut && bestseller && <BestsellerTag size="sm" className="absolute bottom-2 left-0" />}
      </div>
      <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-2">
        <div className="flex items-center justify-between gap-2 text-[10px] text-gray-600">
          <span className="truncate uppercase">{item.brand || "Raphaaa"}</span>
          {item.numReviews > 0 && <span className="flex shrink-0 items-center gap-0.5"><FaStar className="text-amber-400" /> <strong className="text-[#17181A]">{Number(item.rating).toFixed(1)}</strong> ({item.numReviews})</span>}
        </div>
        <Link to={url} className="truncate text-[13px] font-bold hover:text-sky-600">{item.name}</Link>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
          <strong className="text-sm">{rupees(priceOf(item))}</strong>
          {onSale(item) && <><s className="text-[11px] text-gray-500">{rupees(item.price)}</s><span className="text-[11px] font-bold text-red-600">{offOf(item)}% OFF</span></>}
        </p>
        <div className="mb-2 mt-1 flex h-5 items-center gap-1.5 text-[11px] text-gray-700">
          {variant && <span aria-hidden className="h-4 w-4 rounded-full border border-gray-300" style={{ background: String(variant.color || variant.colorName || "").toLowerCase() }} />}
          {colourName && <span className="truncate capitalize">{colourName}</span>}
          {chosen && <span className={cx("shrink-0", colourName && "border-l border-gray-300 pl-1.5")}>Size: <strong>{chosen.size}</strong></span>}
        </div>
        {soldOut
          ? <button type="button" disabled={asked || notifying || busy} onClick={() => onNotify(item, sku)} className="mt-auto flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-sky-500 text-xs font-bold text-sky-600 hover:bg-sky-50 disabled:opacity-70">{asked ? <FiCheck /> : <FiBell />} {asked ? "We'll Notify You" : notifying ? "Saving…" : "Notify Me"}</button>
          : <button type="button" disabled={busy} onClick={add} className={cx(PRIMARY, "mt-auto w-full")}><FiShoppingCart /> Add to Cart</button>}
      </div>
    </article>
  );
};

/* Laptop / desktop view of /wishlist, inside the account layout. */
const WishlistDesktop = ({ user, items, loading, busyId, productUrl, onRemove, onAdd }) => {
  const isBestseller = useBestsellers();
  const [tab, setTab] = useState("All");
  const [sort, setSort] = useState("recent");
  const [picked, setPicked] = useState([]);
  const [removing, setRemoving] = useState(false);
  const [notifying, setNotifying] = useState(null);
  const [notified, setNotified] = useState(() => new Set());

  useEffect(() => {
    axios.get(`${API}/api/alerts/my`, { headers: authHeaders() })
      .then(({ data }) => setNotified(new Set((Array.isArray(data) ? data : []).filter((a) => a.type === "back_in_stock").map((a) => alertKey(a.productId, a.sku)))))
      .catch(() => {});
  }, []);

  const groups = new Map([["All", items]]);
  for (const name of ["Men", "Women", ...items.map((p) => p.gender)]) {
    const own = items.filter((p) => p.gender === name);
    if (own.length) groups.set(name, own);
  }
  const active = groups.has(tab) ? tab : "All";
  // The server lists the newest last.
  const list = [...groups.get(active)].reverse().sort(SORTS[sort][1]);
  const selected = list.filter((p) => picked.includes(p._id)).map((p) => p._id);

  const removeSelected = async () => {
    setRemoving(true);
    await onRemove(selected);
    setRemoving(false);
  };

  // Same alert as on the product page: WhatsApp first, email if there is no number.
  const notify = async (item, sku) => {
    const mobile = String(user?.mobile || "").replace(/\D/g, "").slice(-10);
    const email = displayEmail(user?.email);
    if (mobile.length !== 10 && !email) {
      toast.error("Please add your mobile number in My Account first");
      return;
    }
    setNotifying(item._id);
    try {
      await axios.post(`${API}/api/alerts/subscribe`, { type: "back_in_stock", productId: item._id, sku, name: user?.name || "", ...(mobile.length === 10 && { phone: mobile }), ...(email && { email }) }, { headers: authHeaders() });
      setNotified((old) => new Set(old).add(alertKey(item._id, sku)));
      toast.success(`Done! We'll ${mobile.length === 10 ? "WhatsApp" : "email"} you when it's back in stock.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save your request");
    } finally {
      setNotifying(null);
    }
  };

  return (
    <AccountPageLayout user={user} title="Wishlist" tab="wishlist">
      <div className="mt-3 flex items-center gap-3">
        <FiHeart className="text-[28px] text-sky-600" />
        <div className="flex-1">
          <h1 className="text-xl font-extrabold leading-tight">My Wishlist</h1>
          <p className="text-[13px] text-gray-600">Your saved items, all in one place</p>
        </div>
        {items.length > 0 && (
          <>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={selected.length === list.length} onChange={(e) => setPicked(e.target.checked ? list.map((p) => p._id) : [])} className="h-4 w-4 accent-sky-500" /> Select All
            </label>
            <button type="button" disabled={!selected.length || removing} onClick={removeSelected} className="flex h-8 items-center gap-1.5 rounded-md bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-50 disabled:text-red-600"><FiTrash2 /> {removing ? "Removing…" : `Remove Selected${selected.length ? ` (${selected.length})` : ""}`}</button>
          </>
        )}
      </div>

      {loading ? (
        <div className={cx(GRID, "mt-5")}>{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-80 animate-pulse rounded-lg bg-gray-100" />)}</div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center">
          <FiHeart className="text-4xl text-sky-500" />
          <p className="mt-3 text-base font-bold">Nothing saved yet</p>
          <p className="mb-4 mt-1 text-[13px] text-gray-600">Tap the heart on anything you love and it will show here.</p>
          <Link to="/collections/all" className={PRIMARY}>Start Shopping</Link>
        </div>
      ) : (
        <>
          <div className="mb-3 mt-4 flex items-center gap-2">
            {[...groups].map(([name, own]) => (
              <button key={name} type="button" aria-pressed={active === name} onClick={() => { setTab(name); setPicked([]); }} className={cx("h-8 rounded-md border px-4 text-xs font-semibold", active === name ? "border-sky-500 bg-sky-500 text-white" : "border-gray-200 hover:border-sky-500 hover:text-sky-600")}>{name} ({own.length})</button>
            ))}
            <label className="ml-auto flex h-8 items-center rounded-md border border-gray-200 pl-3 text-xs focus-within:border-sky-500">
              Sort by:
              <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-full cursor-pointer bg-transparent px-1.5 font-semibold outline-none">
                {Object.entries(SORTS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </div>
          <div className={GRID}>
            {list.map((p) => (
              <Card key={p._id} item={p} url={productUrl(p)} bestseller={isBestseller(p)} checked={selected.includes(p._id)} busy={busyId === p._id || (removing && selected.includes(p._id))}
                onCheck={() => setPicked(selected.includes(p._id) ? selected.filter((id) => id !== p._id) : [...selected, p._id])} onRemove={() => onRemove([p._id])} onAdd={onAdd} notified={notified} notifying={notifying === p._id} onNotify={notify} />
            ))}
          </div>
        </>
      )}
    </AccountPageLayout>
  );
};

export default WishlistDesktop;
