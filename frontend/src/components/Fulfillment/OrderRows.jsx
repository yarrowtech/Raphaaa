import React from "react";
import { Link } from "react-router-dom";
import { rupees, shortDate } from "../../utils/orderStatus";
import { NEXT, dayText } from "../../utils/fulfillment";
import { Badge, cx } from "./ui";

const Items = ({ items }) => (
  <div className="flex min-w-0 items-center gap-2">
    <div className="flex shrink-0 -space-x-3">
      {items.slice(0, 3).map((it, i) => <img key={i} src={it.image} alt="" className="h-10 w-10 rounded-lg border-2 border-white bg-gray-100 object-cover" />)}
    </div>
    <div className="min-w-0">
      <p className="max-w-52 truncate font-medium text-gray-800">{items[0]?.name}</p>
      <p className="truncate text-gray-500">{[items[0]?.size, items[0]?.color].filter(Boolean).join(" / ")}{items.length > 1 && ` +${items.length - 1} more`}</p>
    </div>
  </div>
);

const Stock = ({ items }) => {
  const missing = items.filter((it) => it.inStock === false).length;
  return missing ? <span className="font-semibold text-orange-600">Check stock</span> : <span className="text-emerald-700">Set aside</span>;
};

const Note = ({ order: o }) =>
  o.hold ? <p className="mt-0.5 max-w-44 truncate text-orange-700" title={o.hold.reason}>{o.hold.label}</p>
    : o.error ? <p className="mt-0.5 max-w-44 truncate text-red-600" title={o.error.message}>{o.error.step} failed</p>
    : o.pickup?.reason ? <p className="mt-0.5 max-w-44 truncate text-red-600" title={o.pickup.reason}>{o.pickup.reason}</p> : null;

const Action = ({ order: o, base, busy, onClaim }) => {
  const next = o.actions[0];
  if (next === "claim" && onClaim) return <button type="button" disabled={Boolean(busy)} onClick={() => onClaim(o)} className="whitespace-nowrap rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-60">{busy === o._id ? "Claiming…" : "Claim Order"}</button>;
  return <Link to={`${base}/${o._id}`} className={cx("inline-block whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold", next && next !== "sync" ? "bg-sky-500 text-white hover:bg-sky-600" : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50")}>{next === "claim" ? "Assign" : (next && NEXT[next]) || "View"}</Link>;
};

/* Orders as a table, and as cards on phones. "selected" (a Set) adds check boxes. */
const OrderRows = ({ orders, base, busy, onClaim, shipping, selected, onSelect }) => {
  const pick = (o) => selected && <input type="checkbox" aria-label={`Select order ${o.orderId}`} checked={selected.has(o._id)} onChange={() => onSelect(o._id)} className="h-4 w-4 accent-sky-500" />;
  const ship = (o) => (
    <>
      <p className="font-medium text-gray-800">{o.courier || "—"}</p>
      <p className="text-gray-500">{o.trackingUrl ? <a href={o.trackingUrl} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline">{o.awb}</a> : o.awb}</p>
    </>
  );
  const pickup = (o) => (
    <>
      <p>{dayText(o.pickup?.date) || "—"}{o.pickup?.location && ` · ${o.pickup.location}`}</p>
      {o.pickup?.id && <p className="max-w-36 truncate text-gray-500" title={o.pickup.id}>{o.pickup.id}</p>}
    </>
  );
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white md:block">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>{[selected && "", "Order", "Customer", "Products", "Qty", ...(shipping ? ["Courier / AWB", "Pickup"] : ["Amount", "Stock"]), "Executive", "Status", ""].filter((h) => h !== undefined && h !== false).map((h, i) => <th key={i} className="whitespace-nowrap px-3 py-2.5 font-semibold">{h || <span className="sr-only">{i ? "Action" : "Select"}</span>}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {orders.map((o) => (
              <tr key={o._id} className="align-middle hover:bg-gray-50/60">
                {selected && <td className="px-3">{pick(o)}</td>}
                <td className="whitespace-nowrap px-3 py-2.5"><Link to={`${base}/${o._id}`} className="font-bold text-gray-900 hover:text-sky-600">#{o.orderId}</Link><p className="text-gray-500">{shortDate(o.createdAt)}</p></td>
                <td className="px-3"><p className="max-w-32 truncate font-medium text-gray-800">{o.customer}</p><p className="max-w-32 truncate text-gray-500">{o.city} {o.pin}</p></td>
                <td className="px-3"><Items items={o.items} /></td>
                <td className="px-3">{o.quantity}</td>
                {shipping ? <><td className="px-3">{ship(o)}</td><td className="px-3">{pickup(o)}</td></> : (
                  <>
                    <td className="whitespace-nowrap px-3"><p className="font-semibold">{rupees(o.amount)}</p><p className="text-gray-500">{o.payment}{o.isPaid && !o.payment.startsWith("Paid") && " · Paid"}</p></td>
                    <td className="whitespace-nowrap px-3"><Stock items={o.items} /></td>
                  </>
                )}
                <td className="px-3">{o.mine ? <strong>You</strong> : o.assignedName || "—"}</td>
                <td className="px-3"><Badge stage={o.stage}>{o.stageLabel}</Badge><Note order={o} /></td>
                <td className="px-3 text-right"><Action order={o} base={base} busy={busy} onClaim={onClaim} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-2 md:hidden">
        {orders.map((o) => (
          <li key={o._id} className="space-y-2 rounded-xl border border-gray-200 bg-white p-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <span className="flex items-center gap-2">{pick(o)}<span><Link to={`${base}/${o._id}`} className="text-sm font-bold">#{o.orderId}</Link><span className="block text-gray-500">{shortDate(o.createdAt)}</span></span></span>
              <span className="text-right"><Badge stage={o.stage}>{o.stageLabel}</Badge><Note order={o} /></span>
            </div>
            <Items items={o.items} />
            {shipping && <div className="flex justify-between gap-2"><div>{ship(o)}</div><div className="text-right">{pickup(o)}</div></div>}
            <div className="flex items-end justify-between gap-2">
              <p className="min-w-0 text-gray-600">{o.customer}, {o.city}<br />{rupees(o.amount)} · {o.payment} · {o.quantity} pcs{o.assignedName && <> · {o.mine ? "You" : o.assignedName}</>}</p>
              <Action order={o} base={base} busy={busy} onClaim={onClaim} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};

export default OrderRows;
