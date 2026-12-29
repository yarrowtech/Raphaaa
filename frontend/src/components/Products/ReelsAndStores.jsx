import { useEffect, useState } from "react";
import axios from "axios";
import ReelViewer from "./ReelViewer";
import { cachedGet } from "../../utils/httpCache";

const API = import.meta.env.VITE_BACKEND_URL;
const heading = "text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl";

// `map` is what Google Maps searches for.
const STORES = [
  { name: "Citi Mart – Esplanade (Lighthouse)", city: "Kolkata", map: "Citimart, 3A, Bertram St, Esplanade, Kolkata, West Bengal 700087" },
  { name: "Citi Mart – Chowringhee", city: "Kolkata", map: "19B, Jawaharlal Nehru Rd, Esplanade, Dharmatala, Kolkata, West Bengal 700087" },
  { name: "Citi Mart – Hatibagan", city: "Kolkata", map: "Citi Mart, Hatibagan, Kolkata" },
];

const REEL_ICON = <><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M3 8.5h18M8.5 3l3 5.5M14.5 3l3 5.5" /><path d="M10 12v5.5l4.8-2.75z" fill="currentColor" /></>;

const Reels = () => {
  const [reels, setReels] = useState(null); // null while loading
  const [instagram, setInstagram] = useState("");
  const [open, setOpen] = useState(null); // index of the reel being watched

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/api/instagram/reels`)
      .then(({ data }) => { if (alive) setReels(Array.isArray(data) ? data.slice(0, 4) : []); })
      .catch(() => { if (alive) setReels([]); });
    cachedGet("contact-settings", () => axios.get(`${API}/api/settings/contact`), 5 * 60_000)
      .then((data) => { if (alive && data?.showInstagram && /^https:\/\//.test(data.instagramUrl || "")) setInstagram(data.instagramUrl); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h2 className={`${heading} shrink-0`}>Shop the Reels</h2>
          <p className="truncate text-[12px] text-gray-600 sm:text-[13px]">Watch • Like • Shop</p>
        </div>
        {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" aria-label="View all reels on Instagram" className="shrink-0 text-xs font-bold text-sky-600 hover:text-sky-700 sm:text-sm">View All →</a>}
      </div>
      {reels?.length === 0 ? (
        <div className="flex h-[180px] flex-col items-center justify-center rounded-xl bg-linear-to-br from-sky-50 via-sky-100 to-indigo-100 px-5 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#111111] shadow-sm">
            <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">{REEL_ICON}</svg>
          </span>
          <p className="mt-2.5 text-[17px] font-extrabold text-[#111111]">Coming soon</p>
          <p className="mt-0.5 text-[12px] text-gray-600">Our reels will be here shortly.</p>
        </div>
      ) : (
      <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-3 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {reels === null
          ? STORES.concat(0).map((_, i) => <div key={i} className="h-[180px] w-[132px] shrink-0 animate-pulse rounded-xl bg-gray-100 sm:w-auto" />)
          : reels.map((r, i) => (
            <button key={r.id} type="button" onClick={() => setOpen(i)} aria-label={`Watch ${r.caption || "Instagram reel"}`} className="group relative h-[180px] w-[132px] shrink-0 overflow-hidden rounded-xl bg-gray-200 sm:w-auto">
              <img src={r.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105" />
              <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-[#111111]">
                <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">{REEL_ICON}</svg>
              </span>
              <span className="absolute bottom-2.5 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white bg-black/35 text-white">
                <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l14 8-14 8z" /></svg>
              </span>
            </button>
          ))}
      </div>
      )}
      {open !== null && <ReelViewer reels={reels} start={open} onClose={() => setOpen(null)} />}
    </div>
  );
};

const Stores = () => {
  const [store, setStore] = useState(STORES[0]);
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 sm:gap-4">
      <div className="flex min-w-0 flex-col">
        <div className="mb-3 flex items-center gap-2.5">
          <svg aria-hidden width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.6" strokeLinejoin="round" className="shrink-0"><path d="M4 3h16l1.5 5a2.4 2.4 0 0 1-4.75.6 2.4 2.4 0 0 1-4.75 0 2.4 2.4 0 0 1-4.75 0A2.4 2.4 0 0 1 2.5 8zM4 11v10h16V11M14 21v-6h3.5v6M6.500 15h4.500v3.500H6.500z" /></svg>
          <div className="min-w-0">
            <h2 className={`${heading} !leading-tight`}>Find Us Offline</h2>
            <p className="text-[12px] text-gray-600">Also available at our partner stores</p>
          </div>
        </div>
        <div role="group" aria-label="Choose a store to see it on the map" className="flex flex-1 flex-col justify-center gap-1 rounded-xl bg-gray-50 p-2">
          {STORES.map((s) => (
            <button key={s.name} type="button" aria-pressed={s === store} onClick={() => setStore(s)} className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${s === store ? "bg-sky-100" : "hover:bg-gray-100"}`}>
              <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" className="mt-0.5 shrink-0"><path d="M12 1.500c-4.400 0-8 3.500-8 7.900 0 5.700 8 13.100 8 13.100s8-7.400 8-13.100c0-4.400-3.600-7.900-8-7.900z" fill="#C8102E" /><circle cx="12" cy="9.500" r="3" fill="#fff" /></svg>
              <span className="min-w-0">
                <span className="block text-[12.5px] font-bold leading-tight text-[#111111]">{s.name}</span>
                <span className="text-[11px] text-gray-600">{s.city}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <iframe
        key={store.name}
        title={`Map: ${store.name}`}
        src={`https://www.google.com/maps?q=${encodeURIComponent(store.map)}&z=16&output=embed`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="h-[220px] w-full rounded-xl border border-gray-200 bg-gray-100 sm:h-full sm:min-h-[220px]"
      />
    </div>
  );
};

/* "Shop the Reels" beside the partner stores, below Shop the Look / reviews. */
const ReelsAndStores = () => (
  <section className="w-full bg-white pb-8 sm:pb-10" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
    <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:gap-10 lg:px-10">
      <Reels />
      <Stores />
    </div>
  </section>
);

export default ReelsAndStores;
