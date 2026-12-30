import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { createReturnRequest, fetchMyReturnRequests } from "../../redux/slices/orderSlice";

const FIELD = "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-sky-500";
const DAMAGE = [["damaged", "Damaged"], ["defective", "Defective"], ["wrong_item", "Wrong item"], ["size_issue", "Size issue"], ["quality_issue", "Quality issue"], ["other", "Other"]];

/* Ask for a return or an exchange of a delivered order. */
const ReturnRequestModal = ({ order, onClose }) => {
  const dispatch = useDispatch();
  const [requestType, setRequestType] = useState("return");
  const [reason, setReason] = useState("");
  const [damageType, setDamageType] = useState("");
  const [damageDescription, setDamageDescription] = useState("");
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const close = () => !busy && onClose();

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) { toast.error("Please enter a reason"); return; }
    setBusy(true);
    const res = await dispatch(createReturnRequest({
      orderId: order._id,
      requestType,
      reason: reason.trim(),
      damageType,
      damageDescription: damageDescription.trim(),
      evidenceFiles,
      itemProductIds: order.orderItems.map((it) => String(it.productId?._id || it.productId || "")).filter(Boolean),
    }));
    setBusy(false);
    if (res.meta.requestStatus !== "fulfilled") { toast.error(res.payload?.message || "Failed to submit request"); return; }
    toast.success(`${requestType === "replace" ? "Exchange" : "Return"} request submitted`);
    dispatch(fetchMyReturnRequests());
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Return or exchange" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl">
        <div>
          <h3 className="text-base font-bold">Return / Exchange</h3>
          <p className="text-xs text-gray-500">Order #{order.orderId}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[["return", "Return"], ["replace", "Exchange"]].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={requestType === id} onClick={() => setRequestType(id)} className={`h-9 rounded-lg border text-[13px] font-bold ${requestType === id ? "border-sky-500 bg-sky-50 text-sky-700" : "border-gray-200"}`}>{label}</button>
          ))}
        </div>
        <textarea aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Why do you want to return or exchange it?" className={FIELD} />
        <select aria-label="Problem type" value={damageType} onChange={(e) => setDamageType(e.target.value)} className={FIELD}>
          <option value="">Problem type (optional)</option>
          {DAMAGE.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <textarea aria-label="More details" value={damageDescription} onChange={(e) => setDamageDescription(e.target.value)} rows={2} placeholder="More details (optional)" className={FIELD} />
        <input aria-label="Photos" type="file" multiple accept="image/*" onChange={(e) => setEvidenceFiles(Array.from(e.target.files || []).slice(0, 5))} className={FIELD} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="h-9 rounded-lg border border-gray-200 px-4 text-[13px] font-bold">Close</button>
          <button type="submit" disabled={busy} className="h-9 rounded-lg bg-sky-500 px-4 text-[13px] font-bold text-white hover:bg-sky-600 disabled:opacity-60">{busy ? "Submitting…" : "Submit Request"}</button>
        </div>
      </form>
    </div>
  );
};

export default ReturnRequestModal;
