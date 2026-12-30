const SIZES = {
  md: "py-1 pl-2.5 pr-5 text-[11px] tracking-wide",
  sm: "py-[3px] pl-2 pr-3 text-[8px] tracking-wide rounded-none!",
  xs: "py-0.5 pl-1.5 pr-2 text-[7px] rounded-none!",
};

/* Gold ribbon with a notched end and a light sweep (still for reduced motion). */
const BestsellerTag = ({ size = "md", className = "relative" }) => (
  <span
    className={`bestseller-tag pointer-events-none inline-flex items-center overflow-hidden whitespace-nowrap bg-linear-to-r from-amber-300 via-yellow-400 to-orange-400 font-extrabold uppercase leading-tight text-amber-950 ${SIZES[size]} ${className}`}
  >
    Bestseller
  </span>
);

export default BestsellerTag;
