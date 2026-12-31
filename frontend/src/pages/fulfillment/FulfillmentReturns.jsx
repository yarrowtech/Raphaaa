import React, { useEffect, useState } from "react";
import { errorText, load } from "../../utils/fulfillment";
import { returnLabel } from "../../utils/returns";
import { shortDate } from "../../utils/orderStatus";
import { CARD, Heading, Problem, Skeleton } from "../../components/Fulfillment/ui";
import OrderList from "../../components/Fulfillment/OrderList";

/* Parcels that come back by themselves (RTO), and what customers send back. Refunds stay with the admin. */
const FulfillmentReturns = () => {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { load("/returns").then(setList).catch((err) => setError(errorText(err))); }, []);
  return (
    <div className="space-y-6 text-gray-800">
      <div className="space-y-4">
        <Heading title="Returns & RTO" text="Parcels that could not be delivered and come back to us." />
        <OrderList tab="returns" base="/executive/orders" shipping sort="newest" empty="No parcels are coming back." />
      </div>
      <section className={CARD}>
        <h2 className="text-sm font-bold">Customer returns</h2>
        <p className="mb-2 text-xs text-gray-500">For your information: the admin checks these and sends the refunds.</p>
        {error && <Problem text={error} />}
        {!list ? !error && <Skeleton rows={3} /> : !list.length ? <p className="py-6 text-center text-xs text-gray-500">No returns are on the way.</p> : (
          <ul className="divide-y divide-gray-100 text-xs">
            {list.map((r) => (
              <li key={r._id} className="flex flex-wrap items-center gap-3 py-2.5">
                <img src={r.items[0]?.image} alt="" className="h-10 w-10 rounded-lg bg-gray-100 object-cover" />
                <div className="min-w-0 flex-1"><p className="font-semibold">#{r.order?.orderId} · {r.requestType === "replace" ? "Exchange" : "Return"}</p><p className="text-gray-500">{r.items.map((it) => `${it.name} × ${it.quantity}`).join(", ")} · {r.reason}</p></div>
                <div className="text-right"><p className="font-semibold">{returnLabel(r.status)}</p><p className="text-gray-500">{[r.shiprocketReverse?.courierName, r.shiprocketReverse?.awbCode].filter(Boolean).join(" ") || shortDate(r.createdAt)}</p></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default FulfillmentReturns;
