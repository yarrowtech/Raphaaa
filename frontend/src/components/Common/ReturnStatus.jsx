import React, { useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { FiCheck, FiRefreshCw } from "react-icons/fi";
import { fetchMyReturnRequests } from "../../redux/slices/orderSlice";
import { rupees, shortDate } from "../../utils/orderStatus";
import { canCancelReturn, isStoppedReturn, returnLabel, returnSteps } from "../../utils/returns";

/* One return or exchange request on the order page: steps, details and cancel. */
const ReturnStatus = ({ request }) => {
  const dispatch = useDispatch();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const exchange = request.requestType === "replace";
  const stopped = isStoppedReturn(request.status);
  const { steps, done } = returnSteps(request);
  const ship = request.shiprocketReverse || {};
  const refund = request.refund || {};
  const last = request.timeline?.at(-1);

  const cancel = async () => {
    setBusy(true);
    try {
      await axios.post(`${import.meta.env.VITE_BACKEND_URL}/api/returns/${request._id}/cancel`, {}, { headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } });
      toast.success("Request cancelled");
      dispatch(fetchMyReturnRequests());
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not cancel the request");
    }
    setBusy(false);
    setAsking(false);
  };

  return (
    <section aria-label={exchange ? "Exchange request" : "Return request"} className="rounded-lg border border-gray-200 bg-white px-4 text-[#17181A]">
      <h2 className="flex items-center gap-2 border-b border-gray-100 py-2.5 text-[13px] font-bold">
        <FiRefreshCw className="text-base text-sky-600" /> <span className="flex-1">{exchange ? "Exchange" : "Return"} Request</span>
        <span className={`rounded-md px-2 py-0.5 text-[11px] ${stopped ? "bg-red-50 text-red-600" : done === steps.length ? "bg-green-100 text-green-700" : "bg-sky-50 text-sky-700"}`}>{returnLabel(request.status)}</span>
      </h2>

      {stopped ? (
        <p className="py-2.5 text-xs text-gray-700">{(last?.note || "This request is closed").replace(/[.\s]*$/, ".")}{request.status !== "cancelled" && <> Need help? <Link to="/profile?tab=complaint" className="font-bold text-sky-600">Contact support</Link></>}</p>
      ) : (
        <ol className="flex py-3">
          {steps.map((label, i) => (
            <li key={label} aria-current={i === done - 1 ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1 text-center">
              {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-[9px] h-0.5 w-full ${i < done ? "bg-green-600" : "bg-gray-200"}`} />}
              <span className={`relative z-[1] flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${i < done ? "bg-green-600 text-white" : "border border-gray-300 bg-white text-gray-400"}`}>{i < done ? <FiCheck /> : i + 1}</span>
              <span className={`text-[10px] leading-tight ${i < done ? "font-semibold" : "text-gray-500"}`}>{label}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="space-y-1 border-t border-gray-100 py-2.5 text-xs text-gray-600">
        {request.items.map((it, i) => (
          <p key={i}><strong className="text-[#17181A]">{it.name}</strong> × {it.quantity}{it.size ? ` · ${it.size}` : ""}{exchange && it.exchangeSize ? ` → ${it.exchangeSize}` : ""}</p>
        ))}
        <p>Reason: {request.reason} · {shortDate(request.createdAt, "numeric")}</p>
        {ship.awbCode && <p>Pickup: {ship.courierName || "Courier"} · {ship.awbCode}</p>}
        {request.status === "refund_completed"
          ? <p className="font-semibold text-green-700">{rupees(refund.amount)} refunded{refund.walletAmount > 0 ? `, ${rupees(refund.walletAmount)} of it to your wallet` : ""}{refund.reference ? ` · Ref: ${refund.reference}` : ""}{refund.note ? `. ${refund.note}` : ""}</p>
          : !exchange && !stopped && refund.expectedAmount > 0 && <p>Expected refund: <strong className="text-[#17181A]">{rupees(refund.expectedAmount)}</strong></p>}
        {request.replacementOrder?.orderId && <p>New order: <Link to={`/order/${request.replacementOrder._id}`} className="font-bold text-sky-600">#{request.replacementOrder.orderId}</Link></p>}
        {canCancelReturn(request) && (asking ? (
          <p className="flex flex-wrap items-center gap-3 pt-1">Cancel this request?
            <button type="button" disabled={busy} onClick={cancel} className="font-bold text-red-600">{busy ? "Cancelling…" : "Yes, cancel"}</button>
            <button type="button" onClick={() => setAsking(false)} className="font-bold">No</button>
          </p>
        ) : <button type="button" onClick={() => setAsking(true)} className="pt-1 font-bold text-sky-600 hover:underline">Cancel request</button>)}
      </div>
    </section>
  );
};

export default ReturnStatus;
