import React, { useEffect, useState } from "react";
import { errorText, load } from "../../utils/fulfillment";
import { CARD, Empty, FIELD, Pager, Problem, Skeleton, Tick, cx } from "./ui";
import ActivityList from "./ActivityList";

/* The activity history. Admins see everyone and can choose one executive. */
const ActivityPage = ({ base, executives }) => {
  const [filters, setFilters] = useState({ q: "", executive: "", issues: "", page: 1 });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => load("/activity", filters).then((d) => { if (live) { setData(d); setError(""); } }).catch((err) => live && setError(errorText(err))), filters.q ? 350 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [filters]);
  const set = (change) => setFilters((f) => ({ ...f, page: 1, ...change }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" aria-label="Search by order number" placeholder="Order number" value={filters.q} onChange={(e) => set({ q: e.target.value })} className={cx(FIELD, "h-9 !w-44 py-0")} />
        {executives && <select aria-label="Executive" value={filters.executive} onChange={(e) => set({ executive: e.target.value })} className={cx(FIELD, "h-9 !w-auto py-0")}><option value="">Everyone</option>{executives.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>}
        <Tick checked={filters.issues} onChange={(on) => set({ issues: on ? "1" : "" })}>Only problems</Tick>
      </div>
      {error && <Problem text={error} />}
      {!data ? !error && <Skeleton /> : data.entries.length ? <div className={cx(CARD, "py-1")}><ActivityList entries={data.entries} base={base} /></div> : <Empty>No activity found.</Empty>}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={(page) => setFilters((f) => ({ ...f, page }))} />}
    </div>
  );
};

export default ActivityPage;
