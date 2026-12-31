import React, { useEffect, useState } from "react";
import axios from "axios";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { FiCamera, FiX } from "react-icons/fi";
import { createReturnRequest, fetchMyReturnRequests } from "../../redux/slices/orderSlice";
import { rupees } from "../../utils/orderStatus";
import { NEEDS_PHOTO, RETURN_REASONS } from "../../utils/returns";
import { displayColorName } from "../../utils/colorCatalog";

const FIELD = "h-9 w-full rounded-lg border border-gray-300 bg-white px-3 text-[13px] outline-none focus:border-sky-500";
const day = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const unique = (list) => [...new Set(list)];

const Choice = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`h-9 flex-1 rounded-lg border text-[13px] font-bold ${on ? "border-sky-500 bg-sky-50 text-sky-700" : "border-gray-300"}`}>{children}</button>
);

/* Colour and size the customer wants instead. */
const ExchangePicker = ({ item, value, onChange }) => {
  if (!item.options.length) return <p className="mt-1.5 text-[11px] text-gray-500">You will get the same item again.</p>;
  const colours = unique(item.options.map((o) => o.color));
  const sizes = item.options.filter((o) => o.color === value.exchangeColor);
  const nameOf = (c) => displayColorName(item.options.find((o) => o.color === c)?.colorName || c);
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <select aria-label={`New colour for ${item.name}`} value={value.exchangeColor || ""} onChange={(e) => onChange({ exchangeColor: e.target.value, exchangeSize: "" })} className={FIELD}>
        <option value="">New colour</option>
        {colours.map((c) => <option key={c} value={c}>{nameOf(c)}</option>)}
      </select>
      <select aria-label={`New size for ${item.name}`} value={value.exchangeSize || ""} disabled={!value.exchangeColor} onChange={(e) => onChange({ exchangeSize: e.target.value })} className={FIELD}>
        <option value="">New size</option>
        {sizes.map((o) => <option key={o.size} value={o.size} disabled={o.stock < value.quantity}>{o.size}{o.stock < value.quantity ? " (not enough stock)" : ""}</option>)}
      </select>
    </div>
  );
};

/* Ask for a return or an exchange of a delivered order. */
const ReturnRequestModal = ({ order, initialType = "return", onClose }) => {
  const dispatch = useDispatch();
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [requestType, setRequestType] = useState(initialType);
  const [picked, setPicked] = useState({}); // item number → { quantity, exchangeColor, exchangeSize }
  const [damageType, setDamageType] = useState("");
  const [details, setDetails] = useState("");
  const [photos, setPhotos] = useState([]);
  const [account, setAccount] = useState({ method: "upi", upiId: "", accountName: "", accountNumber: "", ifsc: "" });
  const [busy, setBusy] = useState(false);
  const close = () => !busy && onClose();

  useEffect(() => {
    let alive = true;
    axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/returns/eligibility/${order._id}`, { headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } })
      .then(({ data }) => {
        if (!alive) return;
        setInfo(data);
        if (data.onlyExchange) setRequestType("replace");
        const open = data.items.map((it, i) => [it, i]).filter(([it]) => it.returnable > 0);
        if (open.length === 1) setPicked({ [open[0][1]]: { quantity: open[0][0].returnable } });
      })
      .catch((err) => { if (alive) setLoadError(err.response?.data?.message || "Could not load this order. Please try again."); });
    return () => { alive = false; };
  }, [order._id]);

  const exchange = requestType === "replace";
  const items = info?.items || [];
  const chosen = items.map((it, i) => [it, picked[i]]).filter(([, p]) => p);
  const refund = chosen.reduce((n, [it, p]) => n + it.refundEach * p.quantity, 0);
  const needsPhoto = NEEDS_PHOTO.includes(damageType);
  const change = (i, part) => setPicked((all) => ({ ...all, [i]: { ...all[i], ...part } }));
  const toggle = (i) => setPicked(({ [i]: was, ...rest }) => (was ? rest : { ...rest, [i]: { quantity: items[i].returnable } }));

  const problem = () => {
    if (!chosen.length) return "Please choose at least one item";
    if (exchange && chosen.some(([it, p]) => it.options.length && !(p.exchangeColor && p.exchangeSize))) return "Please choose the new colour and size";
    if (!damageType) return "Please choose a reason";
    if (damageType === "other" && !details.trim()) return "Please tell us the reason";
    if (needsPhoto && !photos.length) return "Please add at least one photo of the problem";
    if (!exchange && info.needsRefundAccount) {
      if (account.method === "upi" && !account.upiId.trim()) return "Please enter your UPI ID";
      if (account.method === "bank" && !(account.accountName.trim() && account.accountNumber.trim() && account.ifsc.trim())) return "Please fill in your bank details";
    }
    return "";
  };

  const submit = async (e) => {
    e.preventDefault();
    const wrong = problem();
    if (wrong) { toast.error(wrong); return; }
    setBusy(true);
    const res = await dispatch(createReturnRequest({
      orderId: order._id, requestType, damageType, damageDescription: details.trim(), evidenceFiles: photos,
      items: chosen.map(([it, p]) => ({ key: it.key, ...p })),
      refundAccount: !exchange && info.needsRefundAccount ? account : undefined,
    }));
    setBusy(false);
    if (res.meta.requestStatus !== "fulfilled") { toast.error(res.payload?.message || "Could not send your request"); return; }
    toast.success(`${exchange ? "Exchange" : "Return"} request sent`);
    dispatch(fetchMyReturnRequests());
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Return or exchange" className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={close}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white text-[#17181A] shadow-xl sm:rounded-xl">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-3">
          <div>
            <h3 className="text-base font-bold">Return / Exchange</h3>
            <p className="text-xs text-gray-500">Order #{order.orderId}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="rounded-full p-1.5 text-lg hover:bg-gray-100"><FiX /></button>
        </div>

        {!info?.canReturn ? (
          <div className="px-5 py-8 text-center text-[13px] text-gray-600">
            {loadError || (info ? <>Nothing in this order can be returned.{unique(items.map((it) => it.problem)).map((p) => <span key={p} className="mt-1 block text-xs text-gray-500">{p}.</span>)}</> : "Loading…")}
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {!info.onlyExchange && (
                <div className="flex gap-2">
                  <Choice on={!exchange} onClick={() => setRequestType("return")}>Return & Refund</Choice>
                  <Choice on={exchange} onClick={() => setRequestType("replace")}>Exchange</Choice>
                </div>
              )}

              <fieldset>
                <legend className="mb-1.5 text-xs font-bold">Choose items</legend>
                <ul className="space-y-2">
                  {items.map((it, i) => {
                    const p = picked[i];
                    return (
                      <li key={i} className={`rounded-lg border p-2.5 ${p ? "border-sky-500" : "border-gray-200"} ${it.returnable ? "" : "bg-gray-50"}`}>
                        <label className="flex items-center gap-3">
                          <input type="checkbox" checked={Boolean(p)} disabled={!it.returnable} onChange={() => toggle(i)} className="h-4 w-4 shrink-0 accent-sky-500" />
                          <img src={it.image || "/no-image.png"} alt="" className="h-12 w-10 shrink-0 rounded object-cover object-top" />
                          <span className="min-w-0 flex-1 text-[11px] text-gray-500">
                            <span className="block truncate text-[13px] font-semibold text-[#17181A]">{it.name}</span>
                            {[it.size && `Size: ${it.size}`, it.color && `Colour: ${displayColorName(it.color)}`, `Qty: ${it.quantity}`].filter(Boolean).join(" · ")}
                            <span className={`block ${it.returnable ? "text-green-700" : "text-red-600"}`}>{it.problem || `Until ${day(it.deadline)}`}</span>
                          </span>
                          {p && it.returnable > 1 && (
                            <select aria-label={`How many ${it.name}`} value={p.quantity} onChange={(e) => change(i, { quantity: Number(e.target.value) })} className="h-8 rounded-md border border-gray-300 px-2 text-xs">
                              {Array.from({ length: it.returnable }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
                            </select>
                          )}
                        </label>
                        {p && exchange && <ExchangePicker item={it} value={p} onChange={(part) => change(i, part)} />}
                      </li>
                    );
                  })}
                </ul>
              </fieldset>

              <div className="space-y-2">
                <label htmlFor="return-reason" className="block text-xs font-bold">Reason</label>
                <select id="return-reason" value={damageType} onChange={(e) => setDamageType(e.target.value)} className={FIELD}>
                  <option value="">Select a reason</option>
                  {RETURN_REASONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
                {needsPhoto && new Date() > new Date(info.damageReportUntil) && <p className="text-[11px] text-amber-700">These problems should be reported within 48 hours of delivery. You can still ask, and our team will check it.</p>}
                <textarea aria-label="More details" value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} rows={2} placeholder={damageType === "other" ? "Tell us the reason" : "More details (optional)"} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-[13px] outline-none focus:border-sky-500" />
                <label className="flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-gray-300 text-xs font-semibold text-gray-600 hover:border-sky-500 focus-within:border-sky-500">
                  <FiCamera /> {photos.length ? `${photos.length} photo${photos.length > 1 ? "s" : ""} added` : `Add photos ${needsPhoto ? "(needed)" : "(optional)"} · up to 5`}
                  <input type="file" multiple accept="image/*" onChange={(e) => setPhotos(Array.from(e.target.files || []).slice(0, 5))} className="sr-only" />
                </label>
              </div>

              {!exchange && info.needsRefundAccount && (
                <div className="space-y-2">
                  <p className="text-xs font-bold">Where should we send your refund?</p>
                  <div className="flex gap-2">
                    <Choice on={account.method === "upi"} onClick={() => setAccount({ ...account, method: "upi" })}>UPI</Choice>
                    <Choice on={account.method === "bank"} onClick={() => setAccount({ ...account, method: "bank" })}>Bank Account</Choice>
                  </div>
                  {(account.method === "upi" ? [["upiId", "UPI ID (name@bank)"]] : [["accountName", "Account holder's name"], ["accountNumber", "Account number"], ["ifsc", "IFSC code"]]).map(([id, label]) => (
                    <input key={id} aria-label={label} placeholder={label} value={account[id]} inputMode={id === "accountNumber" ? "numeric" : undefined} autoComplete="off" onChange={(e) => setAccount({ ...account, [id]: e.target.value })} className={FIELD} />
                  ))}
                </div>
              )}
              <p className="text-[11px] text-gray-500">Keep the item unused, with its tags and packaging. We check it when it reaches us, then {exchange ? "send the new one for free" : "send your refund"}.</p>
            </div>
            <div className="flex items-center gap-3 border-t border-gray-100 px-5 py-3">
              <p className="flex-1 text-xs text-gray-600">{exchange ? "Free exchange" : <>Expected refund <strong className="block text-base text-[#17181A]">{rupees(refund)}</strong></>}</p>
              <button type="submit" disabled={busy} className="h-10 rounded-lg bg-sky-500 px-5 text-[13px] font-bold text-white hover:bg-sky-600 disabled:opacity-60">{busy ? "Sending…" : "Send Request"}</button>
            </div>
          </>
        )}
      </form>
    </div>
  );
};

export default ReturnRequestModal;
