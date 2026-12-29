import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import lookModel from "../../assets/look-model.webp";

const API = import.meta.env.VITE_BACKEND_URL;
const heading = "text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl";
const button = "flex h-10 w-full items-center justify-center whitespace-nowrap rounded-lg px-3 text-[12px] font-bold transition-colors sm:h-11 sm:text-[14px]";

const toPhoto = (url, size) =>
  /res\.cloudinary\.com\/.+\/upload\//.test(url || "") ? url.replace("/upload/", `/upload/f_auto,q_auto,c_fill,g_auto,${size}/`) : url;

const Avatar = ({ name, photo }) => {
  const [broken, setBroken] = useState(false);
  return photo && !broken ? (
    <img src={toPhoto(photo, "w_80,h_80")} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="h-9 w-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[14px] font-bold text-sky-800">{name.charAt(0)}</span>
  );
};

const ReviewCard = ({ review }) => (
  <article className="w-[250px] shrink-0 snap-start rounded-xl border border-gray-200 bg-white p-3.5 shadow-sm sm:w-[calc((100%-12px)/2)]">
    <div className="flex items-center gap-2.5">
      <Avatar name={review.name} photo={review.photo} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[13px] font-bold text-[#111111]">{review.name}</h3>
        <p className="flex items-center gap-1 text-[11px] font-medium text-green-700">
          <svg aria-hidden width="12" height="12" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Verified Buyer
        </p>
      </div>
      <span className="shrink-0 self-start text-[13px] font-bold text-[#111111]" aria-label={`Rated ${review.rating} out of 5`}>
        <span aria-hidden className="text-amber-500">★</span> {Number(review.rating).toFixed(1)}
      </span>
    </div>
    <p className="mt-2.5 line-clamp-4 break-words text-[12.5px] leading-[1.55] text-gray-700">{review.comment}</p>
  </article>
);

const Reviews = () => {
  const [reviews, setReviews] = useState(null); // null while loading
  const listRef = useRef(null);
  const [more, setMore] = useState({ before: false, after: false }); // cards hidden on either side
  const updateMore = () => {
    const el = listRef.current;
    if (el) setMore({ before: el.scrollLeft > 4, after: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/api/reviews/latest`)
      .then(({ data }) => { if (alive) setReviews(Array.isArray(data) ? data : []); })
      .catch(() => { if (alive) setReviews([]); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    updateMore();
    window.addEventListener("resize", updateMore);
    return () => window.removeEventListener("resize", updateMore);
  }, [reviews]);
  const slide = (dir) => listRef.current?.scrollBy({ left: dir * listRef.current.clientWidth, behavior: "smooth" });

  return (
    <div className="flex min-w-0 flex-col">
      <h2 className={heading}>Real People, Real Style</h2>
      <p className="mb-3 text-[12px] text-gray-600 sm:text-[13px]">Verified customer reviews</p>
      {reviews === null ? (
        <div className="h-[150px] animate-pulse rounded-xl bg-gray-100" />
      ) : reviews.length === 0 ? (
        <div className="flex min-h-[150px] flex-1 flex-col items-center justify-center rounded-xl border border-gray-200 bg-gray-50 px-5 py-6 text-center">
          <span aria-hidden className="text-[20px] tracking-[3px] text-amber-500">★★★★★</span>
          <p className="mt-1.5 text-[14px] font-bold text-[#111111]">Bought something from us?</p>
          <p className="mt-0.5 text-[12px] text-gray-600">Be the first to share your review.</p>
          <Link to="/my-orders" className="mt-3 rounded-lg border border-gray-300 bg-white px-4 py-2 text-[12px] font-bold text-[#111111] hover:border-gray-900">Write a review</Link>
        </div>
      ) : (
        <div className="relative">
          <div ref={listRef} onScroll={updateMore} className="-mx-4 flex snap-x scroll-px-4 items-stretch gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {reviews.map((r) => <ReviewCard key={r._id} review={r} />)}
          </div>
          {[[-1, "Previous reviews", "-left-4", "M15 5l-7 7 7 7", more.before], [1, "Next reviews", "-right-4", "M9 5l7 7-7 7", more.after]].map(([dir, label, side, d, show]) => show && (
            <button key={label} type="button" aria-label={label} onClick={() => slide(dir)} className={`absolute ${side} top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-gray-100 bg-white text-[#111111] shadow-md hover:bg-gray-50 sm:flex`}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* "Shop the Look" beside customer reviews, below Shop by Budget / Occasion. */
const LookAndReviews = ({ onFindFit }) => (
  <section className="w-full bg-white pb-8 sm:pb-10" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
    <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:gap-10 lg:px-10">
      <div className="min-w-0">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className={heading}>Shop the Look</h2>
            <p className="text-[12px] text-gray-600 sm:text-[13px]">Fresh styles, ready to wear</p>
          </div>
          <Link to="/collections/all" className="shrink-0 text-xs font-bold text-sky-600 hover:text-sky-700 sm:text-sm">View All →</Link>
        </div>
        <div className="relative flex h-[240px] justify-end overflow-hidden rounded-xl bg-linear-to-br from-[#F6E7D3] via-[#EBD3B8] to-[#DDBB9A] sm:h-[300px]">
          {/* Cut-out model (transparent) standing in front of the coloured background. */}
          <div aria-hidden className="absolute -bottom-10 left-[25%] aspect-square h-[240px] -translate-x-1/2 rounded-full bg-white/45 sm:h-[300px]" />
          <img src={lookModel} alt="" loading="lazy" className="absolute left-[25%] top-[4%] h-[128%] w-auto max-w-none -translate-x-1/2 drop-shadow-[0_8px_14px_rgba(80,50,20,0.25)]" />
          <div className="relative flex w-1/2 flex-col items-center justify-center gap-2.5 px-3 sm:px-8">
            <Link to="/collections/all" className={`${button} max-w-[220px] bg-[#38B6F1] text-[#111111] hover:bg-[#25a8e6]`}>Shop all styles</Link>
            <button type="button" onClick={onFindFit} className={`${button} max-w-[220px] border border-gray-300 bg-white text-[#111111] hover:border-gray-900`}>Find My Fit</button>
          </div>
        </div>
      </div>
      <Reviews />
    </div>
  </section>
);

export default LookAndReviews;
