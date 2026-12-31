import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "sonner";
import { rupees, shortDate } from "../../utils/orderStatus";
import { ISSUES, NEXT, dayText, doStep, errorText, load } from "../../utils/fulfillment";
import { Badge, CARD, FIELD, Heading, PLAIN, Problem, Skeleton, cx } from "../../components/Fulfillment/ui";
import OrderStep, { ManualDialog, ReportDialog } from "../../components/Fulfillment/OrderStep";
import ActivityList from "../../components/Fulfillment/ActivityList";

const LINE = [
  ["Claimed", ["claimed", "confirmed"]], ["Picking", ["picking"]], ["Quality", ["quality_check"]], ["Packaging", ["packaging"]],
  ["Shipment", ["packed", "shipment_created", "awb_assigned", "label_generated"]], ["Pickup", ["pickup_scheduled", "pickup_failed", "ready_for_handover"]],
  ["Handed Over", ["handed_over"]], ["On the Way", ["picked_up", "shipped", "in_transit", "reached_destination", "out_for_delivery", "undelivered", "lost_or_damaged", "rto_initiated", "rto_in_transit"]],
  ["Finished", ["delivered", "rto_delivered"]],
];
const placeOf = (order) => {
  // On hold: show where it stopped
  const stage = order.stage === "on_hold" ? { quality_check_failed: "quality_check", packed: "packed" }[order.fulfillmentStatus] || order.fulfillmentStatus : order.stage;
  return LINE.findIndex(([, stages]) => stages.includes(stage));
};

const Steps = ({ order }) => {
  const at = placeOf(order);
  return (
    <ol className="flex gap-1 overflow-x-auto pb-1 text-[11px]">
      {LINE.map(([name], i) => (
        <li key={name} aria-current={i === at ? "step" : undefined} className="min-w-20 flex-1">
          <span className={cx("block h-1.5 rounded-full", i < at ? "bg-sky-500" : i === at ? (order.stage === "on_hold" ? "bg-orange-400" : "bg-sky-300") : "bg-gray-200")} />
          <span className={cx("mt-1 block", i === at ? "font-bold text-gray-900" : "text-gray-500")}>{name}</span>
        </li>
      ))}
    </ol>
  );
};

const Row = ({ name, children }) => (children || children === 0 ? <div className="flex justify-between gap-4 py-1"><dt className="shrink-0 text-gray-500">{name}</dt><dd className="min-w-0 break-words text-right font-medium text-gray-800">{children}</dd></div> : null);
const Box = ({ title, children }) => <section className={CARD}><h2 className="mb-2 text-sm font-bold">{title}</h2>{children}</section>;
const Pic = ({ url, alt }) => url && <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={alt} className="mt-2 h-20 w-20 rounded-lg border border-gray-200 object-cover" /></a>;

/* Everything about one order, with the next step on top. "executives" is given on the admin page. */
const FulfillmentOrder = ({ back, executives }) => {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState("");
  const [person, setPerson] = useState("");

  const reload = useCallback(() => load(`/orders/${id}`).then((o) => { setOrder(o); setError(""); }).catch((err) => setError(errorText(err))), [id]);
  useEffect(() => { setOrder(null); reload(); }, [reload]);

  const run = async (action, answers, photo) => {
    setBusy(true);
    try {
      const next = await doStep(id, action, answers, photo);
      setOrder(next);
      toast.success(action === "report" ? "Reported" : action === "assign" ? `Assigned to ${next.assignedName}` : next.stageLabel);
      return true;
    } catch (err) {
      toast.error(errorText(err), { duration: 6000 });
      await reload(); // someone else may have changed it
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (error && !order) return <Problem text={error} onRetry={reload} />;
  if (!order) return <Skeleton rows={6} />;
  const { actions, packing, handover, shipment, contact, pickup } = order;
  const main = actions.filter((a) => !["report", "manual"].includes(a));
  const [first, ...others] = main;
  const active = others.includes(open) ? open : first;
  const locked = !actions.length && !["delivered", "cancelled", "new"].includes(order.stage) && order.assignedName && !order.mine;

  return (
    <div className="space-y-4 text-gray-800">
      <Heading title={`Order #${order.orderId}`} text={`Placed on ${shortDate(order.createdAt, "numeric")}`}>
        <Link to={back} className={PLAIN}>Back</Link>
        <button type="button" onClick={reload} className={PLAIN}>Refresh</button>
      </Heading>
      <div className={cx(CARD, "space-y-3")}>
        <div className="flex flex-wrap items-center gap-2 text-xs"><Badge stage={order.stage}>{order.stageLabel}</Badge><span className="text-gray-500">{order.assignedName ? <>Executive: <strong className="text-gray-800">{order.mine ? `${order.assignedName} (you)` : order.assignedName}</strong></> : "Not claimed yet"}</span></div>
        <Steps order={order} />
      </div>

      {order.stage === "cancelled" && <Problem text={`This order is cancelled${order.cancelReason ? `: ${order.cancelReason}` : ""}. Don't pack or hand it over.${shipment.id || order.awb ? " Ask the admin to cancel its shipment in Shiprocket." : " Put the products back."}`} />}
      {order.hold && <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900"><p className="font-bold">On hold: {order.hold.label}</p><p className="break-words">{order.hold.reason}</p><p className="text-xs">{shortDate(order.hold.at, "numeric")}</p><Pic url={order.holdPhoto} alt="Photo of the problem" /></div>}
      {order.error && <Problem text={`${order.error.step} failed: ${order.error.message}`} />}
      {order.stage === "pickup_failed" && <Problem text={`The pickup failed${pickup?.reason ? `: ${pickup.reason}` : ""}. Book a new date${actions.includes("assign-courier") ? " or choose another courier" : ""}.`} />}
      {locked && <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">{order.assignedName} is working on this order.</p>}

      {executives && !["delivered", "cancelled"].includes(order.stage) && (
        <form className={cx(CARD, "flex flex-wrap items-end gap-2")} onSubmit={(e) => { e.preventDefault(); run("assign", { executiveId: person }).then((ok) => ok && setPerson("")); }}>
          <label className="min-w-48 flex-1 text-xs font-semibold text-gray-600">{order.assignedName ? "Give to another executive" : "Assign to"}
            <select required value={person} onChange={(e) => setPerson(e.target.value)} className={cx(FIELD, "mt-1")}><option value="">Choose</option>{executives.filter((p) => p.isActive && p._id !== order.assignedTo).map((p) => <option key={p._id} value={p._id}>{p.name} ({p.open} open)</option>)}</select>
          </label>
          <button type="submit" disabled={busy} className={PLAIN}>Assign</button>
        </form>
      )}

      {active && !(executives && active === "claim") && (
        <section className={cx(CARD, "space-y-3 border-sky-200")}>
          {others.length > 0 ? (
            <div className="flex gap-1 overflow-x-auto border-b border-gray-200">{main.map((a) => <button key={a} type="button" aria-pressed={active === a} onClick={() => setOpen(a)} className={cx("shrink-0 border-b-2 px-3 pb-2 text-sm", active === a ? "border-sky-500 font-bold text-sky-600" : "border-transparent text-gray-600")}>{NEXT[a]}</button>)}</div>
          ) : <h2 className="text-sm font-bold">{active === "sync" ? "Tracking" : `Next: ${NEXT[active]}`}</h2>}
          <OrderStep key={`${order.stage}-${active}`} order={order} action={active} busy={busy} run={run} />
        </section>
      )}
      {(actions.includes("report") || actions.includes("manual")) && (
        <div className="flex flex-wrap gap-2">
          {actions.includes("report") && <button type="button" onClick={() => setOpen("report")} className="h-9 rounded-lg border border-orange-300 bg-white px-3 text-sm font-semibold text-orange-700 hover:bg-orange-50">Report Issue</button>}
          {actions.includes("manual") && <button type="button" onClick={() => setOpen("manual")} className={PLAIN}>Do by Hand</button>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Box title={`Products (${order.quantity})`}>
          <ul className="space-y-2">{order.items.map((it, i) => (
            <li key={i} className="flex gap-3 text-xs"><img src={it.image} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-gray-100 object-cover" /><div><p className="text-sm font-semibold">{it.name}</p><p className="text-gray-600">SKU {it.sku || "—"} · {it.size || "—"} / {it.color || "—"} · Qty {it.quantity}</p><p className="text-gray-500">{it.inStock ? `${it.free} more in stock` : "Not in the stock list"}</p></div></li>
          ))}</ul>
          {order.note && <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">Customer's note: {order.note}</p>}
        </Box>
        <Box title="Customer and payment">
          <dl className="text-xs">
            <Row name="Name">{order.customer}</Row><Row name="Phone">{contact.phone}</Row><Row name="Shipping address">{contact.address}</Row>
            <Row name="Billing address">Same as shipping</Row><Row name="Payment">{order.payment}</Row><Row name="Order amount">{rupees(order.amount)}</Row>
            <Row name="Payment status">{order.isPaid ? "Paid" : "Not paid yet"}</Row>{order.toCollect > 0 && <Row name="To collect on delivery">{rupees(order.toCollect)}</Row>}
          </dl>
          {contact.hidden && <p className="mt-1 text-xs text-gray-500">The full address and phone are shown to the executive of this order.</p>}
        </Box>
        {(packing || handover) && (
          <Box title="Parcel">
            <dl className="text-xs">
              {packing && <><Row name="Weight">{packing.weight} kg</Row><Row name="Size">{packing.length} × {packing.breadth} × {packing.height} cm</Row><Row name="Packed by">{packing.packedByName}, {shortDate(packing.packedAt)}</Row><Row name="Remarks">{packing.remarks}</Row></>}
              {handover && <><Row name="Handed to">{handover.receivedBy}, {shortDate(handover.at)}</Row><Row name="Handed by">{handover.byName}</Row><Row name="Handover remarks">{handover.remarks}</Row></>}
            </dl>
            <div className="flex gap-2"><Pic url={packing?.photo} alt="Packed parcel" /><Pic url={handover?.photo} alt="Handover" /></div>
          </Box>
        )}
        {(shipment.id || order.awb) && (
          <Box title="Shipment">
            <dl className="text-xs">
              <Row name="Shiprocket order ID">{shipment.orderId}</Row><Row name="Shipment ID">{shipment.id}</Row><Row name="Created">{shipment.createdAt && `${shortDate(shipment.createdAt)} by ${shipment.createdBy}`}</Row>
              <Row name="Courier">{order.courier}</Row><Row name="AWB">{order.awb}</Row><Row name="Charge">{shipment.charge ? rupees(shipment.charge) : ""}</Row><Row name="Expected delivery">{shipment.expected}</Row>
              <Row name="Pickup">{pickup && [dayText(pickup.date), pickup.location, pickup.id].filter(Boolean).join(" · ")}</Row>{shipment.manual && <Row name="Note">Some steps were done on the Shiprocket website</Row>}
            </dl>
            <div className="mt-2 flex flex-wrap gap-2">
              {[[order.labelUrl, "Label"], [order.manifestUrl, "Manifest"], [order.trackingUrl, "Track"]].filter(([url]) => url).map(([url, text]) => <a key={text} href={url} target="_blank" rel="noreferrer" className={PLAIN}>{text}</a>)}
            </div>
          </Box>
        )}
        {order.history.length > 0 && <Box title="Courier updates"><ol className="max-h-72 space-y-2 overflow-y-auto text-xs">{order.history.map((h) => <li key={h.key}><p className="font-semibold">{h.label || h.status}</p><p className="text-gray-500">{shortDate(h.at)}{h.location && ` · ${h.location}`}</p></li>)}</ol></Box>}
        <Box title="Activity"><div className="max-h-96 overflow-y-auto">{order.activity.length ? <ActivityList entries={order.activity} /> : <p className="text-xs text-gray-500">Nothing was done yet.</p>}</div></Box>
      </div>

      {open === "report" && <ReportDialog order={order} issues={ISSUES} busy={busy} run={run} onClose={() => setOpen("")} />}
      {open === "manual" && <ManualDialog order={order} busy={busy} run={run} onClose={() => setOpen("")} />}
    </div>
  );
};

export default FulfillmentOrder;
