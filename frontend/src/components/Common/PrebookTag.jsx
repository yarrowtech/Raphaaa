/* Violet ribbon for the right edge of a product card; mirrors the Bestseller ribbon. */
const PrebookTag = ({ className = "" }) => (
  <span
    className={`pointer-events-none absolute right-0 z-10 whitespace-nowrap bg-linear-to-l from-violet-700 to-fuchsia-500 py-[3px] pl-3 pr-2 text-[8px] font-extrabold uppercase leading-tight tracking-wide text-white ${className}`}
    style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 0 100%, .8em 50%)" }}
  >
    Prebook
  </span>
);

export default PrebookTag;
