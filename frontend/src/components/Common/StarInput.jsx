import React, { useState } from "react";
import { FaStar } from "react-icons/fa";

/* Five stars to click. */
const StarInput = ({ value, onChange, className = "text-xl" }) => {
  const [hover, setHover] = useState(0);
  return (
    <div className={`flex ${className}`} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={value === n} onMouseEnter={() => setHover(n)} onClick={() => onChange(n)} className="px-0.5">
          <FaStar className={`transition ${n <= (hover || value) ? "text-amber-400" : "text-gray-300"}`} />
        </button>
      ))}
    </div>
  );
};

export default StarInput;
