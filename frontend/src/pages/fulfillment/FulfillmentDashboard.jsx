import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { dayText, errorText, load } from "../../utils/fulfillment";
import { Badge, CARD, Heading, PLAIN, Problem, Skeleton, cx } from "../../components/Fulfillment/ui";
import ActivityList from "../../components/Fulfillment/ActivityList";

const CARDS = [
  ["new", "New Orders", "new"], ["processing", "Processing", "processing"], ["packaging", "Pending Packaging", "packaging"], ["packed", "Packed", "packed"],
  ["transfer", "Pending Shiprocket Transfer", "packed"], ["pickup", "Pickup Scheduled", "pickups?tab=pickup_scheduled"], ["handover", "Ready for Handover", "pickups?tab=handover"],
  ["dispatchedToday", "Dispatched Today", "dispatched"], ["delivered", "Delivered", "delivered"], ["on_hold", "On Hold", "on-hold"],
];

const Orders = ({ title, list, empty, more, note }) => (
  <section className={CARD}>
    <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-sm font-bold">{title}</h2>{more && <Link to={more} className="text-xs font-semibold text-sky-600 hover:underline">See all</Link>}</div>
    {list.length ? (
      <ul className="divide-y divide-gray-100 text-xs">
        {list.map((o) => (
          <li key={o._id}><Link to={`/executive/orders/${o._id}`} className="flex items-center gap-3 py-2 hover:bg-gray-50">
            <img src={o.items[0]?.image} alt="" className="h-9 w-9 shrink-0 rounded-lg bg-gray-100 object-cover" />
            <span className="min-w-0 flex-1"><strong className="block text-gray-900">#{o.orderId}</strong><span className="block truncate text-gray-500">{note(o)}</span></span>
            <Badge stage={o.stage}>{o.stageLabel}</Badge>
          </Link></li>
        ))}
      </ul>
    ) : <p className="py-6 text-center text-xs text-gray-500">{empty}</p>}
  </section>
);

const about = (o) => `${o.customer} · ${o.quantity} pcs · ${dayText(o.createdAt)}`;
const pickupNote = (o) => [dayText(o.pickup?.date), o.courier, o.pickup?.reason].filter(Boolean).join(" · ");

const FulfillmentDashboard = () => {
  const { user } = useSelector((s) => s.auth);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => load("/dashboard").then((d) => { setData(d); setError(""); }).catch((err) => setError(errorText(err))), []);
  useEffect(() => { reload(); }, [reload]);

  return (
    <div className="space-y-4 text-gray-800">
      <Heading title="Dashboard" text={`Hello ${user?.name?.split(" ")[0] || ""}, this is the work for today.`}><button type="button" onClick={reload} className={PLAIN}>Refresh</button></Heading>
      {error && <Problem text={error} onRetry={reload} />}
      {!data ? !error && <Skeleton /> : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {CARDS.map(([key, name, to]) => <Link key={key} to={`/executive/${to}`} className={cx(CARD, "!p-3 hover:border-sky-300")}><p className="text-2xl font-bold">{data.cards[key]}</p><p className="text-xs text-gray-500">{name}</p></Link>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Orders title="Today's queue" list={data.queue} empty="All done. No orders wait for you." more="/executive/new" note={about} />
            <Orders title={`Waiting for more than 24 hours (${data.lateCount})`} list={data.waiting} empty="No order is late." note={about} />
            <Orders title="Upcoming pickups" list={data.pickups} empty="No pickup is booked." more="/executive/pickups?tab=pickup_scheduled" note={pickupNote} />
            <Orders title="Failed pickups" list={data.failed} empty="No pickup failed." more="/executive/pickups?tab=pickup_failed" note={pickupNote} />
            <section className={CARD}>
              <h2 className="mb-2 text-sm font-bold">{user?.role === "admin" ? "Last 7 days" : "Your last 7 days"}</h2>
              <table className="w-full text-xs">
                <thead className="text-gray-500"><tr>{["Day", "Packed", "Handed over", "Delivered"].map((h, i) => <th key={h} className={cx("py-1.5 font-semibold", i ? "text-right" : "text-left")}>{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-gray-100">{[...data.performance].reverse().map((d, i) => <tr key={d.day}><td className="py-1.5">{i ? dayText(d.day) : "Today"}</td><td className="text-right font-semibold">{d.packed}</td><td className="text-right font-semibold">{d.handedOver}</td><td className="text-right font-semibold">{d.delivered}</td></tr>)}</tbody>
              </table>
            </section>
            <section className={CARD}>
              <div className="mb-1 flex justify-between"><h2 className="text-sm font-bold">Recent activity</h2><Link to="/executive/activity" className="text-xs font-semibold text-sky-600 hover:underline">See all</Link></div>
              {data.activity.length ? <ActivityList entries={data.activity} base="/executive/orders" /> : <p className="py-6 text-center text-xs text-gray-500">Nothing yet.</p>}
            </section>
          </div>
        </>
      )}
    </div>
  );
};

export default FulfillmentDashboard;
