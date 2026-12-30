import React, { useState } from "react";
import { FaStar } from "react-icons/fa6";
import { FiCamera, FiChevronDown, FiThumbsUp } from "react-icons/fi";
import { BsPatchCheck } from "react-icons/bs";
import ReviewBody from "./ReviewBody";

const cx = (...c) => c.filter(Boolean).join(" ");
const CARD = "rounded-lg border border-gray-200 bg-white";
const PAGE = 3;
const GRID_PHOTOS = 6;

const BAR = { 5: "bg-green-600", 4: "bg-lime-500", 3: "bg-yellow-400", 2: "bg-orange-500", 1: "bg-red-600" };

const Photo = ({ url, onOpen, className, children }) => (
  <button type="button" onClick={onOpen} aria-label={children ? "Show all customer photos" : "Open customer photo"} className={cx("relative overflow-hidden rounded-md bg-gray-100", className)}>
    <img src={url} alt="" loading="lazy" className="w-full h-full object-cover object-top" />
    {children}
  </button>
);

const ReviewCard = ({ review, onImage, onHelpful }) => (
  <article className={cx(CARD, "p-3")}>
    <ReviewBody review={review}>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(review.image || []).map((url, i) => <Photo key={url + i} url={url} onOpen={() => onImage(url, review)} className="w-14 h-12" />)}
        </div>
        <button
          type="button"
          onClick={() => onHelpful(review)}
          aria-pressed={Boolean(review.helpfulByMe)}
          className={cx("flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition", review.helpfulByMe ? "border-sky-500 bg-sky-50 text-sky-700" : "border-gray-200 hover:border-sky-400")}
        >
          <FiThumbsUp /> Helpful ({review.helpfulCount || 0})
        </button>
      </div>
    </ReviewBody>
  </article>
);

/* Desktop ratings summary, customer photos and review list. */
const ProductReviews = ({ reviews, ratingCounts, onImage, onHelpful }) => {
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [shown, setShown] = useState(PAGE);
  const [allPhotos, setAllPhotos] = useState(false);

  const total = reviews.length;
  const average = reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / total;
  const photos = reviews.flatMap((review) => (review.image || []).map((url) => ({ url, review })));
  const visiblePhotos = allPhotos ? photos : photos.slice(0, GRID_PHOTOS);
  const hiddenPhotos = photos.length - visiblePhotos.length;

  const groups = {
    all: reviews,
    photos: reviews.filter((r) => r.image?.length > 0),
    verified: reviews.filter((r) => r.isVerifiedPurchase),
  };
  const tabs = [["all", "All"], ["photos", "With Photos", FiCamera], ["verified", "Verified Purchase", BsPatchCheck]];
  const list = [...groups[filter]].sort((a, b) =>
    (sort === "highest" && b.rating - a.rating) || (sort === "lowest" && a.rating - b.rating) || new Date(b.createdAt) - new Date(a.createdAt)
  );

  return (
    <div className="mt-3 grid grid-cols-12 items-start gap-5">
      <aside className={cx(CARD, "col-span-4 p-3.5")}>
        <div className="flex items-center gap-4">
          <div className="shrink-0">
            <p className="flex items-center gap-1.5 text-3xl font-extrabold leading-none">{average.toFixed(1)} <FaStar className="text-2xl text-amber-400" /></p>
            <p className="mt-1.5 text-[11px] text-gray-600">Based on {total} review{total > 1 ? "s" : ""}</p>
          </div>
          <div className="flex-1 space-y-1.5 border-l border-gray-200 pl-4">
            {ratingCounts.map(({ star, percentage }) => (
              <div key={star} className="flex items-center gap-2 text-[11px]">
                <span className="flex w-6 items-center gap-1">{star}<FaStar className="text-amber-400" /></span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200"><span className={cx("block h-full rounded-full", BAR[star])} style={{ width: `${percentage}%` }} /></span>
                <span className="w-8 text-right">{percentage}%</span>
              </div>
            ))}
          </div>
        </div>

        {photos.length > 0 && (
          <>
            <div className="mb-2 mt-3.5 flex items-center justify-between">
              <h3 className="text-[13px] font-bold">Customer Photos ({photos.length})</h3>
              {photos.length > GRID_PHOTOS && (
                <button type="button" onClick={() => setAllPhotos((v) => !v)} className="text-[11px] font-semibold text-sky-600 hover:underline">{allPhotos ? "Show Less" : "View All Photos →"}</button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {visiblePhotos.map(({ url, review }, i) => {
                const more = hiddenPhotos > 0 && i === visiblePhotos.length - 1;
                return (
                  <Photo key={url + i} url={url} onOpen={() => (more ? setAllPhotos(true) : onImage(url, review))} className="aspect-square">
                    {more && <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-[11px] font-semibold leading-tight text-white"><strong className="text-base">+{hiddenPhotos + 1}</strong>More</span>}
                  </Photo>
                );
              })}
            </div>
          </>
        )}
      </aside>

      <div className="col-span-8 min-w-0 space-y-2.5">
        <div className="flex items-center gap-2">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => { setFilter(id); setShown(PAGE); }}
              className={cx("flex h-7 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition", filter === id ? "border-sky-500 bg-sky-500 text-white" : "border-gray-200 bg-white hover:border-sky-400")}
            >
              {Icon && <Icon className="text-[13px]" />}{label} ({groups[id].length})
            </button>
          ))}
          <select aria-label="Sort reviews" value={sort} onChange={(e) => setSort(e.target.value)} className="ml-auto h-7 rounded-md border border-gray-200 bg-white px-2 text-[11px] outline-none focus:border-sky-500">
            <option value="newest">Newest First</option>
            <option value="highest">Highest Rating</option>
            <option value="lowest">Lowest Rating</option>
          </select>
        </div>
        {list.length === 0 && <p className={cx(CARD, "py-6 text-center text-xs text-gray-500")}>No reviews here yet.</p>}
        {list.slice(0, shown).map((r) => <ReviewCard key={r._id} review={r} onImage={onImage} onHelpful={onHelpful} />)}
        {list.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mx-auto flex h-8 items-center gap-1.5 rounded-md border border-sky-500 px-4 text-xs font-bold text-sky-600 hover:bg-sky-50">
            Load More Reviews <FiChevronDown />
          </button>
        )}
      </div>
    </div>
  );
};

export default ProductReviews;
