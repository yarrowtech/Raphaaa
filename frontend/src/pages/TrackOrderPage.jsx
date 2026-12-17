import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { logout } from "../redux/slices/authSlice";
import { Helmet } from "react-helmet-async";
import CollectionMobileHeader from "../components/Products/CollectionMobileHeader";
import { displayColorName } from "../utils/colorCatalog";
import { fetchOrderDetails } from "../redux/slices/orderSlice";
import {
  buildOrderTimeline,
  formatTimelineHeaderDate,
  formatTimelineDetailDate,
} from "../utils/orderTimeline";

// Full progress path shown even before a stage is reached (Flipkart-style).
const PATH = ["Order Confirmed", "Shipped", "In Transit", "Out For Delivery", "Delivered"];

const itemImage = (it) =>
  it?.image || it?.productId?.images?.[0]?.url || it?.productId?.image || "/no-image.png";

const TrackOrderPage = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { orderDetails, loading, error } = useSelector((s) => s.orders);

  const { user } = useSelector((s) => s.auth);

  const navigate = useNavigate();
  const loginUrl = `/login?redirect=${encodeURIComponent(`/track/${id}`)}`;

  useEffect(() => {
    if (!user) return;
    dispatch(fetchOrderDetails(id)).then((res) => {
      // Logged in, but with a different account than the one that placed the order
      // → sign out and ask them to log in with the right account.
      if (res.meta.requestStatus === "rejected" && res.payload?.status === 403) {
        dispatch(logout());
        toast.info("This order belongs to another account. Please log in with the number used to place it.");
        navigate(loginUrl, { replace: true });
      }
    });
  }, [dispatch, id, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from the WhatsApp "Track Order" button while logged out → log in first.
  if (!user) return <Navigate to={loginUrl} replace />;

  const order = orderDetails && String(orderDetails._id) === String(id) ? orderDetails : null;

  if (loading && !order) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-sky-200 border-t-sky-600 rounded-full animate-spin" />
      </div>
    );
  }
  if (error && !order) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-red-500">{String(error)}</div>;
  }
  if (!order) return null;

  const timeline = buildOrderTimeline(order);
  const reached = new Map(timeline.map((g) => [g.stage, g]));
  const isCancelled = order.status === "Cancelled" || reached.has("Cancelled");
  const isRto = reached.has("RTO");

  // Reached stages from the real timeline + upcoming (greyed) stages of the normal path.
  const lastReachedIdx = PATH.reduce((m, st, i) => (reached.has(st) ? i : m), 0);
  const ALERTS = ["Cancelled", "RTO"];
  const steps = [
    // 1) stages already reached, in order
    ...PATH.filter((st) => reached.has(st)).map((st) => ({ ...reached.get(st), done: true })),
    // 2) other live courier updates
    ...timeline.filter((g) => !PATH.includes(g.stage) && !ALERTS.includes(g.stage)).map((g) => ({ ...g, done: true })),
    // 3) cancelled / returned-to-origin
    ...timeline.filter((g) => ALERTS.includes(g.stage)).map((g) => ({ ...g, done: true, alert: true })),
    // 4) upcoming stages (greyed) for an active order
    ...(isCancelled || isRto
      ? []
      : PATH.filter((st, i) => !reached.has(st) && i > lastReachedIdx).map((stage) => ({ stage, updates: [], done: false }))),
  ];

  const items = order.orderItems || [];
  const awb = order.shiprocket?.awbCode;
  const courier = order.shiprocket?.courierName;

  return (
    <>
    <CollectionMobileHeader compact title="Track Order" showAccount onBack={() => navigate(`/order/${order._id}`)} />
    <div className="min-h-screen bg-[#f6f7f9] py-4 lg:py-6 px-4">
      <Helmet>
        <title>Track Order #{order.orderId || ""} | Raphaaa</title>
      </Helmet>
      <div className="max-w-2xl mx-auto space-y-4">
        <Link
          to={`/order/${order._id}`}
          className="hidden lg:inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-sky-700"
        >
          ← Order details
        </Link>

        {/* Products */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-3">
            Order #{order.orderId || order._id}
          </p>
          <div className="space-y-3">
            {items.map((it, i) => (
              <div key={i} className="flex items-center gap-3">
                <img
                  src={itemImage(it)}
                  alt={it.name}
                  className="w-14 h-14 rounded-lg object-cover bg-gray-100 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{it.name}</p>
                  <p className="text-xs text-gray-500">
                    {[it.color && displayColorName("", it.color), it.size && `Size ${it.size}`, it.quantity && `Qty ${it.quantity}`].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
            ))}
          </div>
          {(awb || courier) && (
            <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
              {courier && <span>Courier: <b className="text-gray-700">{courier}</b></span>}
              {awb && <span>AWB: <b className="font-mono text-gray-700">{awb}</b></span>}
            </div>
          )}
        </div>

        {/* Timeline */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-6">
          <ol className="relative">
            {steps.map((step, idx) => {
              const last = idx === steps.length - 1;
              const nextDone = steps[idx + 1]?.done;
              const color = step.alert ? "bg-red-500" : step.done ? "bg-green-500" : "bg-gray-300";
              return (
                <li key={`${step.stage}-${idx}`} className="relative pl-10 pb-8 last:pb-0">
                  {!last && (
                    <span
                      className={`absolute left-[11px] top-6 bottom-0 w-[3px] rounded-full ${
                        step.done && nextDone ? (steps[idx + 1]?.alert ? "bg-red-400" : "bg-green-500") : "bg-gray-200"
                      }`}
                    />
                  )}
                  <span
                    className={`absolute left-0 top-0.5 w-[25px] h-[25px] rounded-full flex items-center justify-center ring-4 ring-white ${color}`}
                  >
                    {step.done && (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                        {step.alert ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M5 12.5l4.5 4.5L19 7.5" />}
                      </svg>
                    )}
                  </span>

                  <p className={`text-[16px] font-semibold leading-tight ${step.done ? (step.alert ? "text-red-600" : "text-gray-900") : "text-gray-400"}`}>
                    {step.stage}
                    {step.eventAt && (
                      <span className="ml-2 text-[13px] font-normal text-gray-500">
                        {formatTimelineHeaderDate(step.eventAt)}
                      </span>
                    )}
                  </p>

                  {step.updates?.length > 0 && (
                    <div className="mt-2.5 space-y-2.5">
                      {step.updates.map((u, ui) => (
                        <div key={ui}>
                          <p className="text-sm text-gray-700 leading-snug">{u.message}</p>
                          {u.eventAt && (
                            <p className="text-xs text-gray-400 mt-0.5">{formatTimelineDetailDate(u.eventAt)}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
    </>
  );
};

export default TrackOrderPage;
