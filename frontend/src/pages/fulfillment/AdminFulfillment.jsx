import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { errorText, load } from "../../utils/fulfillment";
import { shortDate } from "../../utils/orderStatus";
import { Badge, CARD, Empty, FIELD, Heading, PLAIN, Problem, Skeleton, cx } from "../../components/Fulfillment/ui";
import OrderList from "../../components/Fulfillment/OrderList";
import OrderRows from "../../components/Fulfillment/OrderRows";
import ActivityPage from "../../components/Fulfillment/ActivityPage";
import { LISTS } from "./FulfillmentOrders";

const BASE = "/admin/fulfillment/orders";
const TABS = [["overview", "Overview"], ["issues", "Problems"], ["orders", "Orders"], ["activity", "Activity"]];
const time = (m) => (m == null ? "—" : m < 60 ? `${m} min` : `${Math.round(m / 6) / 10} h`);

const Overview = ({ data }) => (
  <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[["Orders not sent yet", data.pending], ["On hold", data.tabs.on_hold], ["Average packing time", time(data.packMinutes)], ["Pickup success", data.pickupRate == null ? "—" : `${data.pickupRate}%`]].map(([name, value]) => <div key={name} className={cx(CARD, "!p-3")}><p className="text-2xl font-bold">{value}</p><p className="text-xs text-gray-500">{name}</p></div>)}
    </div>
    <section className={CARD}>
      <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-sm font-bold">Executives</h2><Link to="/admin/users" className="text-xs font-semibold text-sky-600 hover:underline">Manage accounts</Link></div>
      {data.executives.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-gray-500"><tr>{["Name", "Open orders", "Packed", "Dispatched", "Average packing time", "Account"].map((h) => <th key={h} className="whitespace-nowrap py-2 pr-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">{data.executives.map((p) => (
              <tr key={p._id}><td className="py-2.5 pr-3"><strong>{p.name}</strong><p className="text-gray-500">{p.email || p.mobile}</p></td><td className="pr-3 font-semibold">{p.open}</td><td className="pr-3 font-semibold">{p.packed}</td><td className="pr-3 font-semibold">{p.dispatched}</td><td className="pr-3">{time(p.packMinutes)}</td><td><span className={p.isActive ? "text-emerald-700" : "font-semibold text-orange-700"}>{p.isActive ? "Active" : p.open ? "Switched off: reassign the open orders" : "Switched off"}</span></td></tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p className="py-6 text-center text-xs text-gray-500">No Fulfillment Executive yet. Add one under <Link to="/admin/users" className="font-semibold text-sky-600">Manage Users</Link>.</p>}
    </section>
    <section className={CARD}>
      <h2 className="mb-2 text-sm font-bold">Orders right now</h2>
      <ul className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        {[["new", "New"], ["processing", "Processing"], ["packaging", "Packaging"], ["packed", "Packed"], ["shipping", "Shipping"], ["pickup", "Pickup"], ["dispatched", "Dispatched"], ["delivered", "Delivered"], ["on_hold", "On hold"], ["returns", "RTO"]].map(([k, name]) => <li key={k} className="flex justify-between rounded-lg bg-gray-50 px-3 py-2"><span className="text-gray-600">{name}</span><strong>{data.tabs[k]}</strong></li>)}
      </ul>
    </section>
  </div>
);

/* What Merchandise sees of a problem: the products and what is wrong, not the customer. */
const StockIssue = ({ order: o }) => (
  <li className={cx(CARD, "space-y-2 text-xs")}>
    <div className="flex justify-between gap-2"><p className="text-sm font-bold">#{o.orderId}</p><Badge stage="on_hold">{o.hold.label}</Badge></div>
    <p className="break-words">{o.hold.reason}</p>
    {o.items.map((it, i) => <p key={i} className="flex items-center gap-2 text-gray-600"><img src={it.image} alt="" className="h-9 w-9 rounded-lg object-cover" />{it.name} · SKU {it.sku || "—"} · {it.size} / {it.color} · Qty {it.quantity} · {it.free} in stock</p>)}
    <p className="text-gray-400">{shortDate(o.hold.at, "numeric")} · {o.assignedName}</p>
  </li>
);

const Issues = ({ admin }) => {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => load("/issues").then((d) => { setList(d); setError(""); }).catch((err) => setError(errorText(err))), []);
  useEffect(() => { reload(); }, [reload]);
  if (error) return <Problem text={error} onRetry={reload} />;
  if (!list) return <Skeleton />;
  if (!list.length) return <Empty>No open problems.</Empty>;
  return admin ? <OrderRows orders={list} base={BASE} /> : <ul className="grid gap-3 lg:grid-cols-2">{list.map((o) => <StockIssue key={o._id} order={o} />)}</ul>;
};

/* Admin: how fulfillment is going. Merchandise sees only the stock and product problems. */
const AdminFulfillment = () => {
  const admin = useSelector((s) => s.auth.user?.role) === "admin";
  const [params, setParams] = useSearchParams();
  const wanted = params.get("tab");
  const tab = !admin ? "issues" : TABS.some(([id]) => id === wanted) ? wanted : "overview";
  const [list, setList] = useState("new");
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => admin && load("/overview", { days }).then((d) => { setData(d); setError(""); }).catch((err) => setError(errorText(err))), [admin, days]);
  useEffect(() => { reload(); }, [reload]);

  return (
    <div className="space-y-4 text-gray-800">
      <Heading title="Fulfillment" text={admin ? "Packing and shipping by the Fulfillment Executives." : "Stock and product problems found while packing."}>
        {tab === "overview" && <><select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))} className={cx(FIELD, "h-9 !w-auto py-0")}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select><button type="button" onClick={reload} className={PLAIN}>Refresh</button></>}
      </Heading>
      {admin && <div className="flex gap-1 overflow-x-auto border-b border-gray-200">{TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setParams({ tab: id }, { replace: true })} className={cx("shrink-0 border-b-2 px-3 pb-2 text-sm", tab === id ? "border-sky-500 font-bold text-sky-600" : "border-transparent text-gray-600")}>{name}</button>)}</div>}
      {error && <Problem text={error} onRetry={reload} />}
      {tab === "overview" && (data ? <Overview data={data} /> : !error && <Skeleton />)}
      {tab === "issues" && <Issues admin={admin} />}
      {tab === "orders" && (
        <>
          <div className="flex flex-wrap gap-2">{Object.entries(LISTS).map(([id, { title }]) => <button key={id} type="button" aria-pressed={list === id} onClick={() => setList(id)} className={cx("rounded-full border px-3 py-1 text-xs font-semibold", list === id ? "border-sky-500 bg-sky-50 text-sky-700" : "border-gray-300 bg-white text-gray-600")}>{title}</button>)}</div>
          <OrderList key={list} tab={list} base={BASE} sort={LISTS[list].sort} shipping={LISTS[list].shipping} empty={LISTS[list].empty} executives={data?.executives || []} />
        </>
      )}
      {tab === "activity" && <ActivityPage base={BASE} executives={data?.executives || []} />}
    </div>
  );
};

export default AdminFulfillment;
