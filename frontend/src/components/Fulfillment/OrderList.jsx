import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { doStep, errorText, load } from "../../utils/fulfillment";
import { Empty, FIELD, PLAIN, Pager, Problem, Skeleton, cx } from "./ui";
import OrderRows from "./OrderRows";

const SELECT = cx(FIELD, "h-9 !w-auto py-0");

/* One list of orders with search, filters, sorting and pages.
   "actions" (selected orders, reload) adds check boxes and buttons for several orders. */
const OrderList = ({ tab, base, empty = "No orders here.", sort: firstSort = "oldest", shipping, actions, executives }) => {
  const [filters, setFilters] = useState({ q: "", payment: "", assigned: "", days: "", sort: firstSort, page: 1 });
  const [typed, setTyped] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [selected, setSelected] = useState(new Set());

  const set = (change) => setFilters((f) => ({ ...f, page: 1, ...change }));
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === typed.trim() ? f : { ...f, q: typed.trim(), page: 1 })), 350);
    return () => clearTimeout(t);
  }, [typed]);

  const asked = useRef(0);
  const reload = useCallback(async () => {
    const turn = ++asked.current;
    try {
      const found = await load("/orders", { tab, ...filters });
      if (turn !== asked.current) return; // a newer search is on its way
      setData(found);
      setError("");
      setSelected(new Set());
    } catch (err) {
      setError(errorText(err));
    }
  }, [tab, filters]);
  useEffect(() => { reload(); }, [reload]);

  const claim = async (order) => {
    setBusy(order._id);
    try {
      await doStep(order._id, "claim");
      toast.success(`Order #${order.orderId} is yours`);
    } catch (err) {
      toast.error(errorText(err));
    }
    await reload();
    setBusy("");
  };
  const toggle = (id) => setSelected((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; });
  const picked = data?.orders.filter((o) => selected.has(o._id)) || [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input type="search" aria-label="Search orders" placeholder="Search order, customer, SKU or AWB" value={typed} onChange={(e) => setTyped(e.target.value)} className={cx(FIELD, "h-9 min-w-52 flex-1 py-0")} />
        <select aria-label="Payment" value={filters.payment} onChange={(e) => set({ payment: e.target.value })} className={SELECT}><option value="">All payments</option><option value="cod">Cash on Delivery</option><option value="prepaid">Prepaid</option></select>
        {tab !== "new" && (
          <select aria-label="Executive" value={filters.assigned} onChange={(e) => set({ assigned: e.target.value })} className={SELECT}>
            <option value="">All executives</option>{!executives && <option value="me">My orders</option>}<option value="none">Not claimed</option>
            {executives?.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        )}
        <select aria-label="Order date" value={filters.days} onChange={(e) => set({ days: e.target.value })} className={SELECT}><option value="">Any date</option><option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="late">Older than 24 hours</option></select>
        <select aria-label="Sort by" value={filters.sort} onChange={(e) => set({ sort: e.target.value })} className={SELECT}><option value="oldest">Oldest first</option><option value="newest">Newest first</option><option value="amount">Highest amount</option>{shipping && <option value="pickup">Pickup date</option>}</select>
        <button type="button" onClick={reload} className={PLAIN}>Refresh</button>
      </div>
      {actions && data?.orders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" onClick={() => setSelected(picked.length === data.orders.length ? new Set() : new Set(data.orders.map((o) => o._id)))} className={PLAIN}>{picked.length === data.orders.length ? "Select none" : "Select all"}</button>
          {actions(picked, reload)}
        </div>
      )}
      {error && <Problem text={error} onRetry={reload} />}
      {!data ? !error && <Skeleton /> : data.orders.length
        ? <OrderRows orders={data.orders} base={base} busy={busy} onClaim={executives ? undefined : claim} shipping={shipping} selected={actions ? selected : undefined} onSelect={toggle} />
        : <Empty>{filters.q || filters.payment || filters.assigned || filters.days ? "No order matches these filters." : empty}</Empty>}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(page) => setFilters((f) => ({ ...f, page }))} />}
    </div>
  );
};

export default OrderList;
