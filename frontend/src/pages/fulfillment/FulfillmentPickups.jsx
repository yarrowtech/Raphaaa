import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { dayFromNow, doMany, errorText } from "../../utils/fulfillment";
import { Dialog, Heading, MAIN, cx } from "../../components/Fulfillment/ui";
import OrderList from "../../components/Fulfillment/OrderList";
import { PickupDate } from "../../components/Fulfillment/OrderStep";

const TABS = [
  ["pickup_ready", "Ready to Book", "Parcels with a label that wait for a pickup.", "schedule-pickup", "Schedule Pickup"],
  ["pickup_scheduled", "Scheduled", "Make the manifest before the courier comes.", "manifest", "Generate Manifest"],
  ["handover", "Ready for Handover", "Open an order to give its parcel to the courier."],
  ["handed_over", "Handed Over", "Given to the courier, waiting for the courier's first scan."],
  ["pickup_failed", "Failed", "Book a new date, or open the order to change the courier.", "reschedule", "Reschedule Pickup"],
];

/* The button for the selected orders. */
const Bulk = ({ action, label, orders, reload }) => {
  const mine = orders.filter((o) => o.actions.includes(action));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(dayFromNow(1));
  const go = async () => {
    setBusy(true);
    try {
      const { results, url } = await doMany(action, { ids: mine.map((o) => o._id), date });
      const bad = results.filter((r) => !r.ok);
      const good = results.length - bad.length;
      if (good) toast.success(`${label}: ${good} done`);
      bad.forEach((r) => toast.error(`#${mine.find((o) => o._id === r.id)?.orderId}: ${r.message}`, { duration: 8000 }));
      if (url) toast("The manifest is ready", { action: { label: "Open", onClick: () => window.open(url, "_blank", "noopener") }, duration: 20000 });
      setOpen(false);
    } catch (err) {
      toast.error(errorText(err));
    }
    setBusy(false);
    reload();
  };
  return (
    <>
      <button type="button" disabled={!mine.length} onClick={() => setOpen(true)} className={MAIN}>{label}{mine.length > 0 && ` (${mine.length})`}</button>
      {orders.length > mine.length && <span className="text-xs text-gray-500">{orders.length - mine.length} selected belong to someone else</span>}
      {open && (
        <Dialog title={`${label} for ${mine.length} ${mine.length === 1 ? "order" : "orders"}?`} busy={busy} submit={label} onClose={() => setOpen(false)} onSubmit={go}>
          <p className="text-sm text-gray-600">{mine.map((o) => `#${o.orderId}`).join(", ")}</p>
          {action === "manifest" ? <p className="text-sm text-gray-600">All of them come on one list.</p> : <PickupDate value={date} onChange={setDate} />}
        </Dialog>
      )}
    </>
  );
};

const FulfillmentPickups = () => {
  const [params, setParams] = useSearchParams();
  const [tab, , text, action, label] = TABS.find(([id]) => id === params.get("tab")) || TABS[0];
  return (
    <div className="space-y-4 text-gray-800">
      <Heading title="Pickup Management" text={text} />
      <div className="flex gap-1 overflow-x-auto border-b border-gray-200">
        {TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setParams({ tab: id }, { replace: true })} className={cx("shrink-0 border-b-2 px-3 pb-2 text-sm", tab === id ? "border-sky-500 font-bold text-sky-600" : "border-transparent text-gray-600")}>{name}</button>)}
      </div>
      <OrderList key={tab} tab={tab} base="/executive/orders" shipping sort={tab === "pickup_ready" ? "oldest" : "pickup"} empty="No parcels here." actions={action && ((orders, reload) => <Bulk action={action} label={label} orders={orders} reload={reload} />)} />
    </div>
  );
};

export default FulfillmentPickups;
