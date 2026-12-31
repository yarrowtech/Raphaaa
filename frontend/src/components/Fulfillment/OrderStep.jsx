import React, { useEffect, useState } from "react";
import { rupees } from "../../utils/orderStatus";
import { HANDOVER_CHECKS, PACK_CHECKS, QC_CHECKS, dayFromNow, dayText, errorText, load, printPackingSlip } from "../../utils/fulfillment";
import { toast } from "sonner";
import { Dialog, FIELD, Labelled, MAIN, PLAIN, Problem, Tick, cx } from "./ui";

const all = (list, checks) => list.every(([k]) => checks[k]);
const allOf = (list, value) => Object.fromEntries(list.map(([k]) => [k, value]));

const Checks = ({ list, value, onChange }) => (
  <div className="grid gap-2 sm:grid-cols-2">{list.map(([k, text]) => <Tick key={k} checked={value[k]} onChange={(on) => onChange({ ...value, [k]: on })}>{text}</Tick>)}</div>
);
const Item = ({ item, children }) => (
  <div className="flex gap-3 rounded-lg border border-gray-200 p-3">
    <img src={item.image} alt={item.name} className="h-16 w-16 shrink-0 rounded-lg bg-gray-100 object-cover" />
    <div className="min-w-0 flex-1 space-y-2">
      <div className="text-xs text-gray-600"><p className="text-sm font-semibold text-gray-900">{item.name}</p><p>SKU <strong>{item.sku || "—"}</strong> · Size <strong>{item.size || "—"}</strong> · Colour <strong>{item.color || "—"}</strong> · Qty <strong>{item.quantity}</strong></p></div>
      {children}
    </div>
  </div>
);
const Photo = ({ onChange, required }) => (
  <Labelled label={`Photo${required ? "" : " (optional)"}`}><input type="file" accept="image/*" required={required} onChange={(e) => onChange(e.target.files[0] || null)} className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-2 file:font-semibold file:text-sky-700" /></Labelled>
);

const Confirm = ({ order, busy, run }) => {
  const [checks, setChecks] = useState({});
  const pay = order.paymentCheck;
  const list = [["customer", "Customer name and phone are complete"], ["address", "Delivery address is complete"], ["payment", "Payment is checked"]];
  const missing = order.items.some((it) => !it.inStock);
  return (
    <div className="space-y-3">
      <p className={cx("rounded-lg p-2.5 text-xs", pay.verified ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{pay.note}</p>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-gray-50 text-gray-500"><tr>{["SKU", "Size", "Colour", "Ordered", "Set aside (all orders)", "Free in stock"].map((h) => <th key={h} className="whitespace-nowrap px-2.5 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{order.items.map((it, i) => <tr key={i} className="border-t border-gray-100"><td className="px-2.5 py-2">{it.sku || "—"}</td><td className="px-2.5">{it.size || "—"}</td><td className="px-2.5">{it.color || "—"}</td><td className="px-2.5 font-bold">{it.quantity}</td>{it.inStock ? <><td className="px-2.5">{it.reserved}</td><td className="px-2.5">{it.free}</td></> : <td colSpan={2} className="px-2.5 font-semibold text-red-600">Not in the stock list</td>}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">Stock was taken when the order was placed, so these units are already set aside. If you can't find them on the shelf, report an issue.</p>
      <Checks list={list} value={checks} onChange={setChecks} />
      <button type="button" disabled={busy || !all(list, checks) || !pay.verified || missing} onClick={() => run("confirm", { checks })} className={MAIN}>Confirm Order</button>
    </div>
  );
};

const Picking = ({ order, busy, run }) => {
  const [picked, setPicked] = useState({});
  return (
    <div className="space-y-2">
      {order.items.map((it, i) => <Item key={i} item={it}><Tick checked={picked[i]} onChange={(on) => setPicked({ ...picked, [i]: on })}>Picked</Tick></Item>)}
      <button type="button" disabled={busy || order.items.some((_, i) => !picked[i])} onClick={() => run("complete-picking", { items: order.items.map((_, i) => Boolean(picked[i])) })} className={MAIN}>Complete Picking</button>
    </div>
  );
};

const Quality = ({ order, busy, run }) => {
  const [checks, setChecks] = useState(() => order.items.map(() => ({})));
  const set = (i, value) => setChecks((c) => c.map((x, k) => (k === i ? value : x)));
  return (
    <div className="space-y-2">
      {order.items.map((it, i) => (
        <Item key={i} item={it}>
          <Checks list={QC_CHECKS} value={checks[i]} onChange={(v) => set(i, v)} />
          <button type="button" onClick={() => set(i, allOf(QC_CHECKS, !all(QC_CHECKS, checks[i])))} className="text-xs font-semibold text-sky-600">{all(QC_CHECKS, checks[i]) ? "Clear" : "Everything is fine"}</button>
        </Item>
      ))}
      <button type="button" disabled={busy || checks.some((c) => !all(QC_CHECKS, c))} onClick={() => run("pass-qc", { items: checks })} className={MAIN}>Pass Quality Check</button>
    </div>
  );
};

const Packaging = ({ order, busy, run }) => {
  const [checks, setChecks] = useState({});
  const [form, setForm] = useState({ weight: "", length: "", breadth: "", height: "", remarks: "" });
  const [photo, setPhoto] = useState(null);
  const input = (k, label, min) => <Labelled key={k} label={label}><input type="number" required min={min} step="0.01" inputMode="decimal" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className={FIELD} /></Labelled>;
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run("pack", { ...form, checks, packages: 1 }, photo); }}>
      <button type="button" onClick={() => printPackingSlip(order) || toast.error("Allow pop-ups to print the slip")} className={PLAIN}>Print Packing Slip</button>
      <Checks list={PACK_CHECKS} value={checks} onChange={setChecks} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{input("weight", "Weight (kg)", 0.01)}{input("length", "Length (cm)", 0.5)}{input("breadth", "Breadth (cm)", 0.5)}{input("height", "Height (cm)", 0.5)}</div>
      <p className="text-xs text-gray-500">One order goes in one package.</p>
      <Labelled label="Remarks (optional)"><input value={form.remarks} maxLength={500} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className={FIELD} /></Labelled>
      <Photo onChange={setPhoto} />
      <button type="submit" disabled={busy || !all(PACK_CHECKS, checks)} className={MAIN}>Complete Packaging</button>
    </form>
  );
};

const Ask = ({ label, title, text, busy, onYes }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={busy} onClick={() => setOpen(true)} className={MAIN}>{label}</button>
      {open && <Dialog title={title} busy={busy} submit={label} onClose={() => setOpen(false)} onSubmit={() => onYes().finally(() => setOpen(false))}><p className="text-sm text-gray-600">{text}</p></Dialog>}
    </>
  );
};

const Courier = ({ order, busy, run }) => {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [turn, setTurn] = useState(0);
  const [chosen, setChosen] = useState(null);
  useEffect(() => {
    let live = true;
    setError("");
    load(`/orders/${order._id}/couriers`).then((d) => live && setList(d)).catch((err) => live && setError(errorText(err)));
    return () => { live = false; };
  }, [order._id, turn]);
  if (error) return <Problem text={error} onRetry={() => setTurn(turn + 1)} />;
  if (!list) return <p className="animate-pulse text-sm text-gray-500">Asking Shiprocket for couriers…</p>;
  if (!list.length) return <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-800">No courier delivers to {order.pin} for this parcel. Report the issue “PIN code not serviceable”.</p>;
  const pick = list.find((c) => c.id === chosen);
  return (
    <div className="space-y-3">
      <ul className="max-h-80 space-y-2 overflow-y-auto">
        {list.map((c) => (
          <li key={c.id}>
            <label className={cx("flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm", chosen === c.id ? "border-sky-500 bg-sky-50" : "border-gray-200")}>
              <input type="radio" name="courier" checked={chosen === c.id} onChange={() => setChosen(c.id)} className="h-4 w-4 accent-sky-500" />
              <span className="min-w-0 flex-1"><strong>{c.name}</strong>{c.recommended && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Recommended</span>}<span className="block text-xs text-gray-500">{[c.date && `By ${c.date}`, c.days && `${c.days} days`, c.cod ? "COD available" : "No COD"].filter(Boolean).join(" · ")}</span></span>
              <strong>{rupees(c.charge)}</strong>
            </label>
          </li>
        ))}
      </ul>
      {pick ? <Ask label="Assign Courier" title={`Book ${pick.name}?`} text={`${rupees(pick.charge)} is taken from the Shiprocket wallet and an AWB number is made.`} busy={busy} onYes={() => run("assign-courier", { courierId: pick.id })} /> : <button type="button" disabled className={MAIN}>Choose a courier</button>}
    </div>
  );
};

export const PickupDate = ({ value, onChange }) => (
  <Labelled label="Pickup date"><input type="date" required min={dayFromNow()} max={dayFromNow(7)} value={value} onChange={(e) => onChange(e.target.value)} className={FIELD} /></Labelled>
);

const Pickup = ({ busy, run, action }) => {
  const [date, setDate] = useState(dayFromNow(1));
  const label = action === "reschedule" ? "Reschedule Pickup" : "Schedule Pickup";
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-44"><PickupDate value={date} onChange={setDate} /></div>
      {date && <Ask label={label} title={`${label}?`} text={`The courier is asked to come on ${dayText(date)}. On a Sunday or holiday it becomes the next working day. The courier decides the hour.`} busy={busy} onYes={() => run(action, { date })} />}
    </div>
  );
};

const Handover = ({ busy, run, order }) => {
  const [checks, setChecks] = useState({});
  const [form, setForm] = useState({ receivedBy: "", remarks: "" });
  const [photo, setPhoto] = useState(null);
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run("handover", { ...form, checks }, photo); }}>
      <p className="text-sm">AWB on the parcel must be <strong className="select-all">{order.awb}</strong> ({order.courier}).</p>
      <Checks list={HANDOVER_CHECKS} value={checks} onChange={setChecks} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Labelled label="Taken by (name of the courier person)"><input required maxLength={100} value={form.receivedBy} onChange={(e) => setForm({ ...form, receivedBy: e.target.value })} className={FIELD} /></Labelled>
        <Labelled label="Remarks (optional)"><input maxLength={500} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className={FIELD} /></Labelled>
      </div>
      <Photo onChange={setPhoto} />
      <button type="submit" disabled={busy || !all(HANDOVER_CHECKS, checks)} className={MAIN}>Confirm Handover</button>
      <p className="text-xs text-gray-500">The order becomes “Shipped” when the courier scans the parcel, not now.</p>
    </form>
  );
};

const Resume = ({ busy, run }) => {
  const [remarks, setRemarks] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run("resume", { remarks }); }}>
      <Labelled label="How was it solved?"><textarea required rows={2} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} className={FIELD} /></Labelled>
      <button type="submit" disabled={busy} className={MAIN}>Resume Order</button>
    </form>
  );
};

/* The form or button for the next step of an order. */
const OrderStep = ({ order, action, busy, run }) => {
  const props = { order, busy, run };
  const button = (label, text) => (
    <div className="space-y-3">{text && <p className="text-sm text-gray-600">{text}</p>}<button type="button" disabled={busy} onClick={() => run(action)} className={MAIN}>{busy ? "Working…" : label}</button></div>
  );
  switch (action) {
    case "claim": return button("Claim Order", "Only you can work on it after this.");
    case "confirm": return <Confirm {...props} />;
    case "start-picking": return button("Start Picking", "Take the products from the shelf.");
    case "complete-picking": return <Picking {...props} />;
    case "pass-qc": return <Quality {...props} />;
    case "pack": return <Packaging {...props} />;
    case "ship": return <Ask label="Send to Shiprocket" title="Send this parcel to Shiprocket?" text="A shipment is made with the weight and size you entered. Those can't be changed here afterwards." busy={busy} onYes={() => run("ship")} />;
    case "assign-courier": return <Courier {...props} />;
    case "label": return button("Generate Label");
    case "attach-label": return (
      <div className="space-y-3">
        {order.labelUrl ? <a href={order.labelUrl} target="_blank" rel="noreferrer" className={PLAIN}>View / Print Label</a> : <p className="text-sm text-gray-600">Print the label from the Shiprocket website.</p>}
        <p className="text-sm text-gray-600">Check that the AWB is {order.awb}, then stick the label on the parcel.</p>
        <button type="button" disabled={busy} onClick={() => run("attach-label")} className={MAIN}>Label is Attached</button>
      </div>
    );
    case "schedule-pickup": case "reschedule": return <Pickup key={action} {...props} action={action} />;
    case "manifest": return button("Generate Manifest", "The courier person signs this list when taking the parcel.");
    case "handover": return <Handover {...props} />;
    case "sync": return button("Sync Tracking", "Tracking updates come by themselves. Use this to check right now.");
    case "resume": return <Resume {...props} />;
    default: return null;
  }
};

/* ── Windows for the other actions ─────────────────────── */

export const ReportDialog = ({ order, issues, busy, run, onClose }) => {
  const [form, setForm] = useState({ type: "", reason: "" });
  const [photo, setPhoto] = useState(null);
  const needsPhoto = issues.find(([id]) => id === form.type)?.[2];
  return (
    <Dialog title={`Report an issue: #${order.orderId}`} busy={busy} submit="Report" onClose={onClose} onSubmit={() => run("report", form, photo).then((ok) => ok && onClose())}>
      <Labelled label="What is wrong?"><select required value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={FIELD}><option value="">Choose</option>{issues.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></Labelled>
      <Labelled label="Remarks"><textarea required minLength={5} maxLength={500} rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={FIELD} /></Labelled>
      <Photo onChange={setPhoto} required={Boolean(needsPhoto)} />
      <p className="text-xs text-gray-500">The admin is told. Before the pickup is booked, the order is also put on hold.</p>
    </Dialog>
  );
};

/* Used when Shiprocket's connection does not work: the step is done on their website and noted here. */
export const ManualDialog = ({ order, busy, run, onClose }) => {
  const [form, setForm] = useState({ courierName: "", awbCode: "", shipmentId: "", shiprocketOrderId: "", date: dayFromNow(1), token: "", remarks: "" });
  const input = (k, label, extra) => <Labelled label={label}><input value={form[k]} maxLength={100} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className={FIELD} {...extra} /></Labelled>;
  const step = ["packed", "shipment_created", "pickup_failed"].includes(order.stage) ? "shipment" : { awb_assigned: "label", label_generated: "pickup" }[order.stage] || "manifest";
  const text = { shipment: "Create the shipment and book the courier on the Shiprocket website, then copy its numbers here.", label: "Print the label on the Shiprocket website first.", pickup: "Book the pickup on the Shiprocket website first.", manifest: "Print the manifest on the Shiprocket website first." }[step];
  return (
    <Dialog title="Done on the Shiprocket website" busy={busy} submit="Save" onClose={onClose} onSubmit={() => run("manual", form).then((ok) => ok && onClose())}>
      <p className="text-sm text-gray-600">{text} Use this only when the normal button does not work.</p>
      {step === "shipment" && <>{input("courierName", "Courier", { required: true })}{input("awbCode", "AWB number", { required: true })}<div className="grid grid-cols-2 gap-3">{input("shipmentId", "Shipment ID (optional)", { inputMode: "numeric" })}{input("shiprocketOrderId", "Shiprocket order ID (optional)", { inputMode: "numeric" })}</div></>}
      {step === "pickup" && <><PickupDate value={form.date} onChange={(date) => setForm({ ...form, date })} />{input("token", "Pickup ID (optional)")}</>}
      {input("remarks", "Why by hand?", { required: true, minLength: 5 })}
    </Dialog>
  );
};

export default OrderStep;
