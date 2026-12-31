import React from "react";
import { Link } from "react-router-dom";
import { shortDate } from "../../utils/orderStatus";
import { cx } from "./ui";

/* Who did what, newest first. "base" links each entry to its order. */
const ActivityList = ({ entries, base }) => (
  <ol className="divide-y divide-gray-100 text-xs">
    {entries.map((e) => (
      <li key={e._id} className="flex gap-3 py-2.5">
        <span className={cx("mt-1 h-2 w-2 shrink-0 rounded-full", e.issue ? "bg-orange-400" : "bg-sky-400")} />
        <div className="min-w-0 flex-1">
          <p className="text-gray-800">
            <strong>{e.action}</strong>
            {base && <> · <Link to={`${base}/${e.order}`} className="font-semibold text-sky-600 hover:underline">#{e.orderNo}</Link></>}
            {e.from !== e.to && e.to && <span className="text-gray-500"> · {e.from} → {e.to}</span>}
          </p>
          {e.remarks && <p className="break-words text-gray-600">{e.remarks}</p>}
          <p className="text-gray-400">{e.actorName} · {shortDate(e.createdAt, "numeric")}{e.shipmentRef && ` · ${e.shipmentRef}`}</p>
        </div>
        {e.photo && <a href={e.photo} target="_blank" rel="noreferrer"><img src={e.photo} alt="Added photo" className="h-10 w-10 rounded-lg border border-gray-200 object-cover" /></a>}
      </li>
    ))}
  </ol>
);

export default ActivityList;
