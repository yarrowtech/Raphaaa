import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { RETURN_LABELS, isDoneReturn, returnLabel } from "../utils/returns";
import { rupees, shortDate } from "../utils/orderStatus";

const API = `${import.meta.env.VITE_BACKEND_URL}/api/returns`;
const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } });
const FIELD = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-sky-500";
const cx = (...c) => c.filter(Boolean).join(" ");
const COD = "cash_on_delivery";

/* What the admin can do at each step. "main" is the usual next one. */
const ACTIONS = {
  requested: [["approve", "Approve", "main"], ["reject", "Reject", "danger"]],
  rejected: [["approve", "Approve after all"]],
  approved: [["book-pickup", "Book Shiprocket Pickup", "main"], ["pickup", "Pickup Arranged by Hand"], ["received", "Mark Received"], ["reject", "Reject", "danger"]],
  pickup_scheduled: [["sync-shiprocket", "Update Tracking"], ["picked-up", "Mark Picked Up"], ["received", "Mark Received", "main"]],
  picked_up: [["sync-shiprocket", "Update Tracking"], ["received", "Mark Received", "main"]],
  in_transit_to_warehouse: [["sync-shiprocket", "Update Tracking"], ["received", "Mark Received", "main"]],
  received_at_warehouse: [["inspection-passed", "Quality Check Passed", "main"], ["inspection-failed", "Quality Check Failed", "danger"]],
  inspection_failed: [["inspection-passed", "Accept after all"]],
};
const actionsFor = (r) => {
  if (r.status !== "inspection_passed") return (ACTIONS[r.status] || []).filter(([id]) => id !== "sync-shiprocket" || r.shiprocketReverse?.awbCode);
  const failBack = r.refund?.status === "none" && !r.restocked ? [["inspection-failed", "Quality Check Failed", "danger"]] : [];
  return r.requestType === "replace"
    ? [["replacement", "Send Replacement", "main"], ["refund", "Refund Instead"], ...failBack]
    : [["refund", "Send Refund", "main"], ...failBack];
};
const NEEDS_FORM = ["reject", "pickup", "inspection-passed", "inspection-failed", "refund", "replacement"];
const TITLES = {
  reject: "Reject this request?", pickup: "Pickup arranged by hand", "inspection-passed": "Quality check passed",
  "inspection-failed": "Quality check failed", refund: "Send refund", replacement: "Send the replacement?",
};

const Account = ({ account, phone }) =>
  account?.method === "upi" ? <>UPI: <strong className="select-all">{account.upiId}</strong></>
    : account?.method === "bank" ? <>{account.accountName} · A/C <strong className="select-all">{account.accountNumber}</strong> · IFSC <strong className="select-all">{account.ifsc}</strong></>
    : <>No refund account was given. Ask the customer{phone ? ` on ${phone}` : ""}.</>;

/* The small window for steps that need an answer first. */
const ActionForm = ({ action, request, walletLeft, busy, onSubmit, onClose }) => {
  const [form, setForm] = useState({ restock: !["damaged", "defective"].includes(request.damageType), amount: request.refund?.amount || request.refund?.expectedAmount || "" });
  // What was paid from the wallet goes back there first; the rest of a COD order is paid out by hand.
  const cash = request.order?.paymentMethod === COD ? Math.max(0, Math.round((Number(form.amount) - walletLeft) * 100) / 100) : 0;
  const toWallet = request.order?.paymentMethod === "Wallet" || (request.order?.paymentMethod === COD && walletLeft > 0);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const submit = (e) => {
    e.preventDefault();
    onSubmit(action === "refund" ? { ...form, amount: Number(form.amount) } : form);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={TITLES[action]} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={() => !busy && onClose()}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-bold">{TITLES[action]}</h2>
        {(action === "reject" || action === "inspection-failed") && <textarea required rows={3} aria-label="Reason" placeholder="Reason (the customer will see this)" value={form.note || ""} onChange={set("note")} className={FIELD} />}
        {action === "pickup" && (
          <>
            <input aria-label="Courier name" placeholder="Courier name (optional)" value={form.courierName || ""} onChange={set("courierName")} className={FIELD} />
            <input aria-label="Tracking number" placeholder="Tracking number (optional)" value={form.awbCode || ""} onChange={set("awbCode")} className={FIELD} />
          </>
        )}
        {action === "inspection-passed" && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.restock} onChange={set("restock")} className="h-4 w-4 accent-sky-500" /> Item can be sold again: add it back to stock</label>
        )}
        {action === "replacement" && <p className="text-sm text-gray-600">This makes a new free order and takes the item from stock. Ship it from Orders like any other order.</p>}
        {action === "refund" && (
          <>
            <label className="block text-xs font-semibold text-gray-600">Amount (₹)
              <input type="number" required min="1" step="0.01" value={form.amount} onChange={set("amount")} className={cx(FIELD, "mt-1")} />
            </label>
            <p className="text-xs text-gray-500">The customer expects {rupees(request.refund?.expectedAmount)}. You can lower it, for example for return delivery charges, but then write why.</p>
            <textarea rows={2} aria-label="Note" required={Number(form.amount) < Number(request.refund?.expectedAmount || 0)} placeholder="Note for the customer" value={form.note || ""} onChange={set("note")} className={FIELD} />
          </>
        )}
        {action === "refund" && cash > 0 && (
          <>
            <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">Send <strong>{rupees(cash)}</strong> yourself first, because it was paid in cash.{walletLeft > 0 && ` The other ${rupees(walletLeft)} goes back to the customer's wallet by itself.`}<br /><Account account={request.refundAccount} phone={request.order?.shippingAddress?.phone} /></p>
            <input required aria-label="Reference number" placeholder="UPI / bank reference number" value={form.reference || ""} onChange={set("reference")} className={FIELD} />
          </>
        )}
        {action === "refund" && !cash && <p className="rounded-lg bg-sky-50 p-2.5 text-xs text-sky-900">{toWallet ? "This money goes back to the customer's wallet right away." : "Razorpay sends this money back to the customer right away. It can't be undone."}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" disabled={busy} onClick={onClose} className="h-9 rounded-lg border border-gray-300 px-4 text-sm font-semibold">Close</button>
          <button type="submit" disabled={busy} className="h-9 rounded-lg bg-sky-500 px-4 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60">{busy ? "Working…" : action === "refund" ? "Refund" : "Confirm"}</button>
        </div>
      </form>
    </div>
  );
};

const Box = ({ title, children }) => (
  <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-xs text-gray-600"><p className="mb-1 font-semibold text-gray-800">{title}</p>{children}</div>
);

const RequestCard = ({ request: r, canRefund, busy, onAction }) => {
  const ship = r.shiprocketReverse || {};
  const refund = r.refund || {};
  const exchange = r.requestType === "replace";
  return (
    <article className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold">#{r.order?.orderId} · {exchange ? "Exchange" : "Return"}</h2>
          <p className="text-xs text-gray-500">{[r.user?.name, r.order?.shippingAddress?.phone, r.user?.email].filter(Boolean).join(" · ")}</p>
          <p className="text-xs text-gray-500">Asked on {shortDate(r.createdAt, "numeric")}{r.order?.deliveredAt && ` · Delivered on ${shortDate(r.order.deliveredAt, "numeric")}`}</p>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">{returnLabel(r.status)}</span>
      </header>
      <div className="grid gap-2 md:grid-cols-3">
        <Box title="Items">
          {r.items.map((it, i) => (
            <p key={i}>{it.name} × {it.quantity}{it.size && ` · ${it.size}`}{it.color && ` / ${it.color}`}{exchange && it.exchangeSize && <strong> → {it.exchangeSize} / {it.exchangeColor}</strong>}</p>
          ))}
        </Box>
        <Box title="Reason">
          <p>{r.reason}</p>
          {r.damageDescription && <p className="mt-0.5 break-words text-gray-500">{r.damageDescription}</p>}
          {r.lateReport && <p className="mt-0.5 font-semibold text-red-600">Reported after 48 hours</p>}
        </Box>
        <Box title={r.status === "refund_completed" ? "Refund" : "Pickup and money"}>
          {ship.awbCode && <p>{ship.courierName} {ship.awbCode}{ship.trackingStatus && ` · ${ship.trackingStatus}`}</p>}
          {ship.syncError && <p className="text-red-600">Shiprocket: {ship.syncError}</p>}
          {r.status === "refund_completed" ? <p>{rupees(refund.amount)} · Ref: {refund.reference || "wallet"}</p> : !exchange && <p>Expected refund: {rupees(refund.expectedAmount)} ({r.order?.paymentMethod === COD ? "paid in cash" : "paid online"})</p>}
          {refund.error && refund.status === "failed" && <p className="text-red-600">Refund failed: {refund.error}</p>}
          {r.restocked && <p>Added back to stock</p>}
          {r.replacementOrder?.orderId && <p>New order #{r.replacementOrder.orderId} ({r.replacementOrder.status})</p>}
        </Box>
      </div>
      {r.evidenceImages?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {r.evidenceImages.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Photo from the customer" className="h-14 w-14 rounded-lg border border-gray-200 object-cover" /></a>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {actionsFor(r).map(([id, label, kind]) => {
          const blocked = id === "refund" && !canRefund;
          return (
            <button key={id} type="button" disabled={Boolean(busy) || blocked} title={blocked ? "Only an admin can send refunds" : undefined} onClick={() => onAction(r, id)}
              className={cx("rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50", kind === "main" ? "border-sky-500 bg-sky-500 text-white hover:bg-sky-600" : kind === "danger" ? "border-red-200 text-red-600 hover:bg-red-50" : "border-gray-300 hover:bg-gray-50")}>
              {busy === `${r._id}:${id}` ? "Working…" : label}
            </button>
          );
        })}
      </div>
      <details className="text-xs text-gray-600">
        <summary className="cursor-pointer font-semibold">History</summary>
        <ul className="mt-1 space-y-0.5">{r.timeline.map((t, i) => <li key={i}>{shortDate(t.at)} · {returnLabel(t.status)}{t.note && ` · ${t.note}`}</li>)}</ul>
      </details>
    </article>
  );
};

/* Admin: return and exchange requests, and refunds of cancelled orders. */
const AdminReturnsManagement = () => {
  const { user } = useSelector((s) => s.auth);
  const canRefund = user?.role === "admin";
  const [requests, setRequests] = useState([]);
  const [cancelled, setCancelled] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("new");
  const [status, setStatus] = useState("all");
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState(null); // { action, request } or { action: "refund", order }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, b] = await Promise.all([axios.get(API, auth()), axios.get(`${API}/cancelled-orders`, auth())]);
      setRequests(a.data);
      setCancelled(b.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not load the returns");
    }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (request, action, body = {}) => {
    setBusy(`${request._id}:${action}`);
    try {
      const { data } = await axios.post(`${API}/${request._id}/${action}`, body, auth());
      setRequests((list) => list.map((r) => (r._id === data._id ? data : r)));
      setOpen(null);
      const problem = ["approve", "book-pickup"].includes(action) && data.shiprocketReverse?.syncError;
      if (problem) toast.error(`Approved, but Shiprocket could not book the pickup: ${problem}`);
      else toast.success(returnLabel(data.status));
    } catch (err) {
      toast.error(err.response?.data?.message || "That did not work. Please try again.");
      if (action === "refund") load();
    }
    setBusy("");
  };

  const refundCancelled = async (order, reference) => {
    setBusy(order._id);
    try {
      const { data } = await axios.post(`${API}/cancelled-orders/${order._id}/refund`, { reference }, auth());
      setCancelled((list) => list.filter((o) => o._id !== order._id));
      setOpen(null);
      toast.success(data.refundTimeline?.note || "Refunded");
    } catch (err) {
      toast.error(err.response?.data?.message || "The refund did not work");
    }
    setBusy("");
  };

  // Wallet money of this order that other returns did not send back yet
  const walletLeft = ({ _id, order }) =>
    Math.max(0, Number(order?.walletApplied || 0) - requests.filter((r) => r._id !== _id && r.order?._id === order?._id).reduce((n, r) => n + Number(r.refund?.walletAmount || 0), 0));

  const groups = {
    new: requests.filter((r) => r.status === "requested"),
    open: requests.filter((r) => r.status !== "requested" && !isDoneReturn(r.status)),
    done: requests.filter((r) => isDoneReturn(r.status)),
  };
  const tabs = [["new", "New", groups.new.length], ["open", "In Progress", groups.open.length], ["done", "Finished", groups.done.length], ["cancelled", "Cancelled Orders to Refund", cancelled.length]];
  const list = (groups[tab] || []).filter((r) => status === "all" || r.status === status);

  return (
    <div className="space-y-4 text-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Returns</h1>
          <p className="text-xs text-gray-500">Check requests, book pickups, check the items and send refunds or replacements.</p>
        </div>
        <div className="flex gap-2">
          {tab !== "cancelled" && tab !== "new" && (
            <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-lg border border-gray-300 px-2 text-sm">
              <option value="all">All statuses</option>
              {Object.entries(RETURN_LABELS).filter(([id]) => groups[tab].some((r) => r.status === id)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          )}
          <button type="button" onClick={load} disabled={loading} className="h-9 rounded-lg border border-gray-300 px-3 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50">{loading ? "Loading…" : "Refresh"}</button>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-gray-200">
        {tabs.map(([id, label, count]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setStatus("all"); }} className={cx("shrink-0 border-b-2 px-3 pb-2 text-sm", tab === id ? "border-sky-500 font-bold text-sky-600" : "border-transparent text-gray-600")}>{label} ({count})</button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {tab === "cancelled" ? (
        <ul className="space-y-2">
          {!cancelled.length && !loading && <li className="py-10 text-center text-sm text-gray-500">No cancelled orders are waiting for a refund.</li>}
          {cancelled.map((o) => (
            <li key={o._id} className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 text-xs">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">#{o.orderId} · {rupees((o.isPaid ? o.totalPrice : 0) + (o.walletApplied || 0))}</p>
                <p className="text-gray-500">{[o.user?.name, o.user?.email].filter(Boolean).join(" · ")}{o.cancellation?.cancelledAt && ` · Cancelled on ${shortDate(o.cancellation.cancelledAt, "numeric")}`}</p>
              </div>
              <button type="button" disabled={!canRefund || Boolean(busy)} title={canRefund ? undefined : "Only an admin can send refunds"} onClick={() => setOpen({ order: o })} className="rounded-lg bg-sky-500 px-3 py-1.5 font-semibold text-white hover:bg-sky-600 disabled:opacity-50">Send Refund</button>
            </li>
          ))}
        </ul>
      ) : list.length ? (
        <div className="space-y-3">{list.map((r) => <RequestCard key={r._id} request={r} canRefund={canRefund} busy={busy} onAction={(request, action) => (NEEDS_FORM.includes(action) ? setOpen({ request, action }) : run(request, action))} />)}</div>
      ) : !error && <p className="py-10 text-center text-sm text-gray-500">{loading ? "Loading…" : "Nothing here."}</p>}

      {open?.request && <ActionForm action={open.action} request={open.request} walletLeft={walletLeft(open.request)} busy={Boolean(busy)} onClose={() => setOpen(null)} onSubmit={(body) => run(open.request, open.action, body)} />}
      {open?.order && <CancelledForm order={open.order} busy={Boolean(busy)} onClose={() => setOpen(null)} onSubmit={(reference) => refundCancelled(open.order, reference)} />}
    </div>
  );
};

const CancelledForm = ({ order, busy, onSubmit, onClose }) => {
  const [reference, setReference] = useState("");
  const cash = order.paymentMethod === COD && order.isPaid;
  return (
    <div role="dialog" aria-modal="true" aria-label="Refund cancelled order" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={() => !busy && onClose()}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(reference); }} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-bold">Refund order #{order.orderId}?</h2>
        <p className="text-sm text-gray-600">{cash ? `Send ${rupees(order.totalPrice)} yourself first, then enter its reference number.` : "The full amount goes back the way it was paid. Anything you already refunded in Razorpay is left out. This can't be undone."}</p>
        {cash && <input required aria-label="Reference number" placeholder="UPI / bank reference number" value={reference} onChange={(e) => setReference(e.target.value)} className={FIELD} />}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={busy} onClick={onClose} className="h-9 rounded-lg border border-gray-300 px-4 text-sm font-semibold">Close</button>
          <button type="submit" disabled={busy} className="h-9 rounded-lg bg-sky-500 px-4 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60">{busy ? "Working…" : "Refund"}</button>
        </div>
      </form>
    </div>
  );
};

export default AdminReturnsManagement;
