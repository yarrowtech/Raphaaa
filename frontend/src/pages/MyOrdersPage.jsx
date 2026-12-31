import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { FaStar } from "react-icons/fa";
import { FiCheck, FiChevronDown, FiChevronRight, FiMessageSquare, FiRefreshCw, FiSearch, FiShoppingBag, FiTruck } from "react-icons/fi";
import { fetchMyReturnRequests, fetchUserOrders } from "../redux/slices/orderSlice";
import { addToCart } from "../redux/slices/cartSlice";
import useCartDrawer from "../hooks/useCartDrawer";
import OrderProgress from "../components/Common/OrderProgress";
import { StatusPill, StoppedNote } from "../components/Common/OrderStatus";
import FeedbackModal from "../components/Common/FeedbackModal";
import StarInput from "../components/Common/StarInput";
import ReturnRequestModal from "../components/Common/ReturnRequestModal";
import { canAskReturn, returnLabel } from "../utils/returns";
import { isDelivered, shortDate, stockOf, STOPPED } from "../utils/orderStatus";

const cx = (...c) => c.filter(Boolean).join(" ");
const API = import.meta.env.VITE_BACKEND_URL;
const PAGE = 5;
const BUTTON = "flex w-full h-8 items-center justify-center gap-1.5 rounded-md text-xs font-bold transition disabled:opacity-60";
const PRIMARY = cx(BUTTON, "bg-sky-500 text-white hover:bg-sky-600");
const OUTLINE = cx(BUTTON, "border border-sky-500 bg-white text-sky-600 hover:bg-sky-50");
const MENU_ITEM = "block w-full px-3 py-2 text-left text-xs font-semibold hover:bg-sky-50";

const productIdOf = (item) => String(item.productId?._id || item.productId || "");
const longDate = (d) => shortDate(d, "numeric");

// Shown on delivered orders only.
const MoreActions = ({ order }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full h-7 items-center justify-center gap-1 text-xs font-semibold hover:text-sky-600">More Actions <FiChevronDown className={cx("transition", open && "rotate-180")} /></button>
      {open && (
        <>
          <div aria-hidden className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-30 w-52 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
            {order.isPaid && <Link to={`/order/${order._id}#invoice`} className={MENU_ITEM}>Invoice</Link>}
            <Link to="/profile?tab=complaint" className={MENU_ITEM}>Need Help?</Link>
          </div>
        </>
      )}
    </div>
  );
};

/* Delivered orders: the status on the left, rating and feedback on the right. */
const DeliveredRow = ({ order, reviewed, onFeedback }) => {
  const ids = [...new Set(order.orderItems.map(productIdOf).filter(Boolean))];
  const waiting = ids.filter((id) => !reviewed.has(id)).map((id) => {
    const { name, image } = order.orderItems.find((it) => productIdOf(it) === id);
    return { id, name, image };
  });
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-600 text-white"><FiCheck /></span>
        <div>
          <p className="text-sm font-bold text-green-700">Delivered</p>
          {order.deliveredAt && <p className="text-[11px] text-gray-500">{shortDate(order.deliveredAt)}</p>}
        </div>
      </div>
      {waiting.length > 0 ? (
        <div className="flex items-center gap-3">
          <StarInput value={0} onChange={(n) => onFeedback(waiting, n)} />
          <button type="button" onClick={() => onFeedback(waiting, 0)} className={cx(OUTLINE, "w-auto! px-3")}><FiMessageSquare /> Feedback</button>
        </div>
      ) : ids.length > 0 && (
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-600">
          {ids.length === 1 && <span role="img" aria-label={`${reviewed.get(ids[0])} out of 5 stars`} className="flex gap-0.5 text-base">{[1, 2, 3, 4, 5].map((n) => <FaStar key={n} className={n <= reviewed.get(ids[0]) ? "text-amber-400" : "text-gray-300"} />)}</span>}
          Feedback sent
        </div>
      )}
    </div>
  );
};

const OrderCard = ({ order, returnRequest, canReturn, reviewed, onReturn, onFeedback }) => {
  const dispatch = useDispatch();
  const { openCart } = useCartDrawer();
  const [adding, setAdding] = useState(false);
  const delivered = isDelivered(order);
  const stopped = STOPPED.includes(order.status);
  const count = order.orderItems.reduce((n, it) => n + it.quantity, 0);
  const extra = order.orderItems.length - 2;

  // Puts the same items in the cart again, at today's price, if they are in stock.
  const buyAgain = async () => {
    setAdding(true);
    const missed = [];
    for (const it of order.orderItems) {
      try {
        const { data: product } = await axios.get(`${API}/api/products/${productIdOf(it)}`);
        const quantity = Math.min(it.quantity, stockOf(product, it), 10);
        if (quantity < 1) throw new Error("out of stock");
        await dispatch(addToCart({ productId: productIdOf(it), quantity, size: it.size, color: it.color, sku: it.sku })).unwrap();
      } catch {
        missed.push(it.name);
      }
    }
    setAdding(false);
    if (missed.length) toast.error(`Not available now: ${missed.join(", ")}`);
    if (missed.length < order.orderItems.length) openCart();
  };

  return (
    <article className="rounded-xl border border-gray-200 bg-white">
      <header className="flex items-center gap-4 border-b border-gray-100 px-4 py-2.5">
        <div className="w-52 text-xs">
          <p className="font-bold">Order ID: #{order.orderId}</p>
          <p className="mt-0.5 text-[11px] text-gray-500">Placed on: {longDate(order.createdAt)}</p>
        </div>
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {!delivered && <StatusPill order={order} />}
          {returnRequest && (
            <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
              {returnRequest.requestType === "replace" ? "Exchange" : "Return"}: {returnLabel(returnRequest.status)}
            </span>
          )}
        </div>
        <div className="text-right">
          <p className="text-sm font-extrabold">₹{Math.round((order.totalPrice || 0) + (order.walletApplied || 0)).toLocaleString("en-IN")}</p>
          <p className="text-[11px] text-gray-500">{count} item{count > 1 ? "s" : ""}</p>
        </div>
      </header>
      <div className="flex flex-col gap-4 px-4 py-3 lg:flex-row lg:items-stretch">
        <Link to={`/order/${order._id}`} aria-label={`Order ${order.orderId}`} className="flex w-[152px] shrink-0 items-center gap-2">
          {order.orderItems.slice(0, 2).map((it, i) => (
            <span key={i} className="relative h-20 w-[72px] overflow-hidden rounded-lg bg-gray-100">
              <img src={it.image || "/no-image.png"} alt={it.name} loading="lazy" className="h-full w-full object-cover object-top" />
              {i === 1 && extra > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-sm font-bold text-white">+{extra}</span>}
            </span>
          ))}
        </Link>
        <div className="flex min-w-0 flex-1 items-center">{delivered ? <DeliveredRow order={order} reviewed={reviewed} onFeedback={onFeedback} /> : stopped ? <StoppedNote order={order} /> : <OrderProgress order={order} />}</div>
        <div className="shrink-0 space-y-1.5 border-gray-200 lg:w-40 lg:border-l lg:pl-4">
          {!delivered && !stopped && <Link to={`/track/${order._id}`} className={PRIMARY}><FiTruck /> Track Order</Link>}
          <Link to={`/order/${order._id}`} className={OUTLINE}>View Details <FiChevronRight /></Link>
          {canReturn && <button type="button" onClick={onReturn} className={OUTLINE}><FiRefreshCw /> Return / Exchange</button>}
          {(delivered || stopped) && <button type="button" disabled={adding} onClick={buyAgain} className={OUTLINE}><FiShoppingBag /> {adding ? "Adding…" : delivered ? "Buy Again" : "Order Again"}</button>}
          {delivered && <MoreActions order={order} />}
        </div>
      </div>
    </article>
  );
};

const MyOrders = () => {
  const dispatch = useDispatch();
  const { orders, loading, error, returnRequests } = useSelector((s) => s.orders);
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [reviewed, setReviewed] = useState(() => new Map()); // product id → stars
  const [feedback, setFeedback] = useState(null);
  const [returning, setReturning] = useState(null);

  useEffect(() => {
    dispatch(fetchUserOrders());
    dispatch(fetchMyReturnRequests());
    axios.get(`${API}/api/reviews/my-reviews`, { headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } })
      .then(({ data }) => setReviewed(new Map((data || []).map((r) => [String(r.product?._id || r.product), r.rating]))))
      .catch(() => {});
  }, [dispatch]);

  // A new tab or search starts from its first order.
  const restart = () => {
    setShown(PAGE);
    if (window.matchMedia("(min-width: 1024px)").matches) window.scrollTo(0, 0);
  };

  // Newest request of each order (the list comes newest first).
  const returnOf = new Map();
  for (const r of returnRequests || []) {
    const id = String(r.order?._id || r.order);
    if (!returnOf.has(id)) returnOf.set(id, r);
  }

  const sorted = [...orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const groups = {
    all: sorted,
    progress: sorted.filter((o) => !isDelivered(o) && !STOPPED.includes(o.status)),
    delivered: sorted.filter(isDelivered),
    cancelled: sorted.filter((o) => o.status === "Cancelled"),
    returns: sorted.filter((o) => returnOf.has(String(o._id)) || (STOPPED.includes(o.status) && o.status !== "Cancelled")),
  };
  const tabs = [["all", "All Orders"], ["progress", "In Progress"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["returns", "Returns"]];
  const q = query.trim().toLowerCase().replace(/^#/, "");
  const list = groups[tab].filter((o) => !q || [o.orderId, longDate(o.createdAt), ...o.orderItems.map((it) => it.name)].some((t) => String(t || "").toLowerCase().includes(q)));

  return (
    <div className="space-y-4 text-[#17181A]">
      {/* Desktop: stays under the navbar while the orders scroll. */}
      <div className="space-y-4 lg:sticky lg:bg-white lg:top-[72px] lg:z-20 lg:-mx-6 lg:-mt-5 lg:px-6 lg:pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold leading-tight">My Orders</h1>
            <p className="text-[13px] text-gray-600">Track, manage and view your past orders</p>
          </div>
          <label className="flex h-9 w-72 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 focus-within:border-sky-500">
            <input type="search" aria-label="Search orders" value={query} onChange={(e) => { setQuery(e.target.value); restart(); }} placeholder="Search by order ID, product or date..." className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
            <FiSearch />
          </label>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-gray-200">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); restart(); }} className={cx("shrink-0 border-b-2 px-4 pb-2 pt-1 text-[13px]", tab === id ? "border-sky-500 font-bold text-sky-600" : "border-transparent text-gray-700 hover:text-sky-600")}>
              {label} ({groups[id].length})
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <p className="py-14 text-center text-[13px] text-gray-500">
          {loading ? "Loading your orders…"
            : error ? <>Could not load your orders. <button type="button" onClick={() => dispatch(fetchUserOrders())} className="font-bold text-sky-600 hover:underline">Try again</button></>
            : orders.length ? "No orders found here."
            : <>You have no orders yet. <Link to="/collections/all" className="font-bold text-sky-600 hover:underline">Start shopping</Link></>}
        </p>
      ) : (
        <div className="space-y-3">
          {list.slice(0, shown).map((o) => <OrderCard key={o._id} order={o} returnRequest={returnOf.get(String(o._id))} canReturn={canAskReturn(o, returnRequests)} reviewed={reviewed} onReturn={() => setReturning(o)} onFeedback={(items, rating) => setFeedback({ items, rating })} />)}
        </div>
      )}
      {list.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className={cx(OUTLINE, "mx-auto w-auto! px-4")}>Load More Orders <FiChevronDown /></button>
      )}
      {feedback && <FeedbackModal items={feedback.items} initialRating={feedback.rating} onClose={() => setFeedback(null)} onSaved={(id, stars) => setReviewed((m) => new Map(m).set(id, stars))} />}
      {returning && <ReturnRequestModal order={returning} onClose={() => setReturning(null)} />}
    </div>
  );
};

export default MyOrders;
