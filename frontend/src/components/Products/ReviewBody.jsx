import React, { useState } from "react";
import { FaStar } from "react-icons/fa6";
import { BsPatchCheckFill } from "react-icons/bs";

// "Arindam Sen" -> "Arindam S.": the page is public, so no full names.
const shortName = (name) => {
  const words = String(name || "").trim().split(/\s+/);
  const last = words.at(-1);
  if (!words[0]) return "Customer";
  return words.length > 1 && /^\p{L}/u.test(last) ? `${words[0]} ${last[0].toUpperCase()}.` : words.join(" ");
};

const Avatar = ({ name, photo }) => {
  const [broken, setBroken] = useState(false);
  return photo && !broken ? (
    <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="w-9 h-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden className="w-9 h-9 shrink-0 rounded-full bg-sky-100 text-sky-800 text-sm font-bold flex items-center justify-center">{name[0].toUpperCase()}</span>
  );
};

/* Who wrote the review, their stars and comment. Used by the review cards and the photo viewer. */
const ReviewBody = ({ review, children }) => {
  const name = shortName(review.user?.name);
  return (
    <div className="flex gap-3">
      <Avatar name={name} photo={review.user?.photo} />
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-bold">{name}</span>
          {review.isVerifiedPurchase && (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-green-700"><BsPatchCheckFill /> Verified Purchase</span>
          )}
          <span role="img" aria-label={`Rated ${review.rating} out of 5`} className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((s) => <FaStar key={s} className={s <= Math.round(review.rating) ? "text-amber-400" : "text-gray-200"} />)}
          </span>
          <time dateTime={review.createdAt} className="ml-auto text-[11px] text-gray-500">
            {new Date(review.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          </time>
        </div>
        <p className="mt-1 max-w-[90%] text-[13px] leading-snug text-gray-700 break-words">{review.comment}</p>
        {children}
      </div>
    </div>
  );
};

export default ReviewBody;
